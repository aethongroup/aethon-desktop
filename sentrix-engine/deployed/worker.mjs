var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// dist/worker.mjs
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var __create = Object.create;
var __defProp22 = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = /* @__PURE__ */ __name2((cb, mod) => /* @__PURE__ */ __name2(/* @__PURE__ */ __name(function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
}, "__require"), "__require"), "__commonJS");
var __copyProps = /* @__PURE__ */ __name2((to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp22(to, key, { get: /* @__PURE__ */ __name(() => from[key], "get"), enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
}, "__copyProps");
var __toESM = /* @__PURE__ */ __name2((mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp22(target, "default", { value: mod, enumerable: true }) : target,
  mod
)), "__toESM");
var require_buffer = __commonJS({
  "worker/shims/buffer.js"(exports, module) {
    "use strict";
    if (typeof globalThis.Buffer === "undefined") {
      let wrap = /* @__PURE__ */ __name2(function(bytes2) {
        bytes2.toString = function(encoding) {
          if (encoding === "base64") {
            let s = "";
            for (let i = 0; i < bytes2.length; i++)
              s += String.fromCharCode(bytes2[i]);
            return btoa(s);
          }
          return dec.decode(bytes2);
        };
        return bytes2;
      }, "wrap"), from = /* @__PURE__ */ __name2(function(value, encoding) {
        if (typeof value === "string") {
          if (encoding === "base64") {
            const bin = atob(value);
            const out = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++)
              out[i] = bin.charCodeAt(i);
            return wrap(out);
          }
          return wrap(enc3.encode(value));
        }
        if (value instanceof Uint8Array)
          return wrap(value);
        if (Array.isArray(value))
          return wrap(new Uint8Array(value));
        return wrap(new Uint8Array(0));
      }, "from");
      const enc3 = new TextEncoder(), dec = new TextDecoder();
      globalThis.Buffer = {
        from,
        concat(list) {
          let n = 0;
          for (const c of list)
            n += c.length;
          const out = new Uint8Array(n);
          let p = 0;
          for (const c of list) {
            out.set(c, p);
            p += c.length;
          }
          return wrap(out);
        },
        byteLength(s) {
          return enc3.encode(String(s)).length;
        },
        isBuffer: /* @__PURE__ */ __name((b) => b instanceof Uint8Array, "isBuffer")
      };
    }
    module.exports = globalThis.Buffer;
  }
});
var require_diff = __commonJS({
  "src/diff.js"(exports, module) {
    "use strict";
    var flat = /* @__PURE__ */ __name2((v, path = "", out = {}) => {
      if (v !== null && typeof v === "object") {
        const keys = Array.isArray(v) ? v.map((_, i) => i) : Object.keys(v);
        if (!keys.length)
          out[path] = Array.isArray(v) ? [] : {};
        for (const k of keys)
          flat(v[k], path ? `${path}.${k}` : String(k), out);
      } else
        out[path] = v;
      return out;
    }, "flat");
    var same2 = /* @__PURE__ */ __name2((a, b) => JSON.stringify(a) === JSON.stringify(b), "same2");
    var edgeKey = /* @__PURE__ */ __name2((e) => `${e.from} > ${e.to}${e.port ? " [" + e.port + "]" : ""}`, "edgeKey");
    function diffGraphs(a, b) {
      const A = new Map((a.nodes || []).map((n) => [n.id, n])), B = new Map((b.nodes || []).map((n) => [n.id, n]));
      const added = [], removed = [], changed = [], moved = [];
      for (const [id, n] of B)
        if (!A.has(id))
          added.push({ id, type: n.type });
      for (const [id, n] of A)
        if (!B.has(id))
          removed.push({ id, type: n.type });
      for (const [id, nb] of B) {
        const na = A.get(id);
        if (!na)
          continue;
        const changes = [];
        if (na.type !== nb.type)
          changes.push({ path: "type", from: na.type, to: nb.type });
        const fa = flat(na.params || {}), fb = flat(nb.params || {});
        for (const k of /* @__PURE__ */ new Set([...Object.keys(fa), ...Object.keys(fb)]))
          if (!same2(fa[k], fb[k]))
            changes.push({ path: "params." + k, from: k in fa ? fa[k] : void 0, to: k in fb ? fb[k] : void 0 });
        for (const k of ["retry", "timeoutMs", "continueOnFail"])
          if (!same2(na[k], nb[k]))
            changes.push({ path: k, from: na[k], to: nb[k] });
        if (changes.length)
          changed.push({ id, type: nb.type, changes });
        else if (!same2(na.ui, nb.ui))
          moved.push(id);
      }
      const EA = new Set((a.edges || []).map(edgeKey)), EB = new Set((b.edges || []).map(edgeKey));
      const edgesAdded = [...EB].filter((k) => !EA.has(k)), edgesRemoved = [...EA].filter((k) => !EB.has(k));
      return { nodes: { added, removed, changed, moved }, edges: { added: edgesAdded, removed: edgesRemoved }, identical: !(added.length || removed.length || changed.length || edgesAdded.length || edgesRemoved.length) };
    }
    __name(diffGraphs, "diffGraphs");
    __name2(diffGraphs, "diffGraphs");
    module.exports = { diffGraphs };
  }
});
var require_crypto = __commonJS({
  "worker/shims/crypto.js"(exports, module) {
    "use strict";
    function randomBytes(n) {
      const a = new Uint8Array(n);
      crypto.getRandomValues(a);
      let hex2 = "";
      for (let i = 0; i < a.length; i++)
        hex2 += a[i].toString(16).padStart(2, "0");
      return { length: n, toString: /* @__PURE__ */ __name(() => hex2, "toString") };
    }
    __name(randomBytes, "randomBytes");
    __name2(randomBytes, "randomBytes");
    function randomUUID() {
      return crypto.randomUUID();
    }
    __name(randomUUID, "randomUUID");
    __name2(randomUUID, "randomUUID");
    module.exports = { randomBytes, randomUUID };
  }
});
var require_graph = __commonJS({
  "src/graph.js"(exports, module) {
    "use strict";
    var ID = /^[A-Za-z0-9_-]{1,64}$/;
    function validateGraph(graph, registry) {
      const errors = [];
      if (!graph || typeof graph !== "object")
        return ["graph must be an object"];
      const nodes = Array.isArray(graph.nodes) ? graph.nodes : null;
      const edges = Array.isArray(graph.edges) ? graph.edges : [];
      if (!nodes || nodes.length === 0)
        return ["graph.nodes must be a non-empty array"];
      if (nodes.length > 200)
        errors.push("too many nodes (max 200)");
      const ids = /* @__PURE__ */ new Set();
      let triggers = 0;
      for (const n of nodes) {
        if (!n || typeof n.id !== "string" || !ID.test(n.id)) {
          errors.push(`bad node id ${JSON.stringify(n && n.id)}`);
          continue;
        }
        if (ids.has(n.id))
          errors.push(`duplicate node id "${n.id}"`);
        ids.add(n.id);
        const c = registry.get(n.type);
        if (!c) {
          errors.push(`node "${n.id}": unknown type "${n.type}"`);
          continue;
        }
        if (n.type.startsWith("trigger."))
          triggers++;
        if (n.params !== void 0 && (typeof n.params !== "object" || n.params === null || Array.isArray(n.params)))
          errors.push(`node "${n.id}": params must be an object`);
        if (c.validate)
          for (const e of c.validate(n.params || {}, registry))
            errors.push(`node "${n.id}": ${e}`);
        if (n.retry) {
          const r = n.retry;
          if (!Number.isInteger(r.max) || r.max < 0 || r.max > 10)
            errors.push(`node "${n.id}": retry.max must be 0-10`);
        }
        if (n.timeoutMs !== void 0 && !(n.timeoutMs > 0 && n.timeoutMs <= 6e5))
          errors.push(`node "${n.id}": timeoutMs must be 1-600000`);
        if (n.type.startsWith("trigger.") && edges.some((e) => e.to === n.id))
          errors.push(`trigger "${n.id}" cannot have incoming edges`);
      }
      if (triggers === 0)
        errors.push("workflow needs at least one trigger node");
      for (const e of edges) {
        if (!ids.has(e.from))
          errors.push(`edge from unknown node "${e.from}"`);
        if (!ids.has(e.to))
          errors.push(`edge to unknown node "${e.to}"`);
        if (e.from === e.to)
          errors.push(`edge loops on "${e.from}"`);
      }
      if (!errors.length) {
        const indeg = new Map([...ids].map((i) => [i, 0]));
        for (const e of edges)
          indeg.set(e.to, indeg.get(e.to) + 1);
        const q = [...ids].filter((i) => indeg.get(i) === 0);
        let seen = 0;
        while (q.length) {
          const x = q.pop();
          seen++;
          for (const e of edges)
            if (e.from === x) {
              indeg.set(e.to, indeg.get(e.to) - 1);
              if (indeg.get(e.to) === 0)
                q.push(e.to);
            }
        }
        if (seen !== ids.size)
          errors.push("graph has a cycle (use a logic.foreach node to repeat work)");
      }
      return errors;
    }
    __name(validateGraph, "validateGraph");
    __name2(validateGraph, "validateGraph");
    function reachable(graph, startId) {
      const seen = /* @__PURE__ */ new Set([startId]);
      const q = [startId];
      while (q.length) {
        const x = q.shift();
        for (const e of graph.edges || [])
          if (e.from === x && !seen.has(e.to)) {
            seen.add(e.to);
            q.push(e.to);
          }
      }
      return seen;
    }
    __name(reachable, "reachable");
    __name2(reachable, "reachable");
    module.exports = { validateGraph, reachable };
  }
});
var require_template = __commonJS({
  "src/template.js"(exports, module) {
    "use strict";
    var BLOCKED = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
    var ONE = /^\{\{\s*([^{}]+?)\s*\}\}$/;
    var ANY = /\{\{\s*([^{}]+?)\s*\}\}/g;
    function parsePath(p) {
      const out = [];
      for (const part of String(p).trim().split(".")) {
        const m = part.match(/^([^\[\]]*)((?:\[\d+\])*)$/);
        if (!m)
          return null;
        if (m[1])
          out.push(m[1]);
        for (const idx of m[2].matchAll(/\[(\d+)\]/g))
          out.push(Number(idx[1]));
      }
      return out;
    }
    __name(parsePath, "parsePath");
    __name2(parsePath, "parsePath");
    function get(obj, path) {
      const parts = parsePath(path);
      if (!parts)
        return void 0;
      let cur = obj;
      for (const k of parts) {
        if (cur === null || cur === void 0)
          return void 0;
        if (typeof k === "string" && BLOCKED.has(k))
          return void 0;
        if (typeof cur !== "object")
          return void 0;
        if (!Object.prototype.hasOwnProperty.call(cur, k))
          return void 0;
        cur = cur[k];
      }
      return cur;
    }
    __name(get, "get");
    __name2(get, "get");
    function stringify(v) {
      if (v === void 0 || v === null)
        return "";
      if (typeof v === "object")
        return JSON.stringify(v);
      return String(v);
    }
    __name(stringify, "stringify");
    __name2(stringify, "stringify");
    function render2(value, ctx) {
      if (typeof value === "string") {
        const one = value.match(ONE);
        if (one)
          return get(ctx, one[1]);
        return value.replace(ANY, (_, p) => stringify(get(ctx, p)));
      }
      if (Array.isArray(value))
        return value.map((v) => render2(v, ctx));
      if (value && typeof value === "object") {
        const out = {};
        for (const [k, v] of Object.entries(value)) {
          if (BLOCKED.has(k))
            continue;
          out[k] = render2(v, ctx);
        }
        return out;
      }
      return value;
    }
    __name(render2, "render2");
    __name2(render2, "render2");
    module.exports = { render: render2, get, stringify };
  }
});
var require_executor = __commonJS({
  "src/executor.js"(exports, module) {
    "use strict";
    var crypto2 = require_crypto();
    var { render: render2 } = require_template();
    var { reachable } = require_graph();
    var realSleep = /* @__PURE__ */ __name2((ms) => new Promise((r) => setTimeout(r, ms)), "realSleep");
    function redactDeep(v, secrets) {
      if (!secrets.length)
        return v;
      if (typeof v === "string") {
        let s = v;
        for (const x of secrets)
          s = s.split(x).join("***");
        return s;
      }
      if (Array.isArray(v))
        return v.map((i) => redactDeep(i, secrets));
      if (v && typeof v === "object") {
        const o = {};
        for (const [k, i] of Object.entries(v))
          o[k] = redactDeep(i, secrets);
        return o;
      }
      return v;
    }
    __name(redactDeep, "redactDeep");
    __name2(redactDeep, "redactDeep");
    function clip(v, max = 2e4) {
      const s = JSON.stringify(v);
      if (s === void 0 || s.length <= max)
        return v;
      return { truncated: true, preview: s.slice(0, max) };
    }
    __name(clip, "clip");
    __name2(clip, "clip");
    async function withTimeout(fn, ms) {
      const ac = new AbortController();
      let t;
      const timeout = new Promise((_, rej) => {
        t = setTimeout(() => {
          const e = new Error(`timed out after ${ms} ms`);
          e.retryable = true;
          ac.abort(e);
          rej(e);
        }, ms);
      });
      try {
        return await Promise.race([fn(ac.signal), timeout]);
      } finally {
        clearTimeout(t);
      }
    }
    __name(withTimeout, "withTimeout");
    __name2(withTimeout, "withTimeout");
    function renderNode(conn, params, ctx) {
      const raw = conn && conn.raw || [];
      if (!raw.length)
        return render2(params, ctx);
      const rest = { ...params };
      for (const k of raw)
        delete rest[k];
      const out = render2(rest, ctx);
      for (const k of raw)
        if (params[k] !== void 0)
          out[k] = params[k];
      return out;
    }
    __name(renderNode, "renderNode");
    __name2(renderNode, "renderNode");
    var LOCAL = /^(trigger|logic|data|review|flow|wait)\./;
    function dryWrap(registry) {
      return {
        ...registry,
        get(type) {
          const c = registry.get(type);
          if (!c || LOCAL.test(type) || type === "rss.read")
            return c;
          return { ...c, async run(p) {
            if (type === "http.request" && /^(GET|HEAD)$/i.test(p.method || "GET"))
              return c.run.apply(c, arguments);
            return { output: { dryRun: true, skipped: type, wouldSend: p } };
          } };
        }
      };
    }
    __name(dryWrap, "dryWrap");
    __name2(dryWrap, "dryWrap");
    async function execute({ run, graph, startNodeId, registry, dryRun = false, engine = null, depth = 0, secrets = {}, smtp, sleep = realSleep, allowPrivate = false, onUpdate = /* @__PURE__ */ __name2(() => {
    }, "onUpdate"), prior = null, agentResume = null, now = /* @__PURE__ */ __name2(() => Date.now(), "now") }) {
      const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
      const reach = reachable(graph, startNodeId);
      const edges = graph.edges.filter((e) => reach.has(e.from) && reach.has(e.to));
      const incoming = new Map([...reach].map((id) => [id, []]));
      for (const e of edges)
        incoming.get(e.to).push(e);
      const decided = new Map([...reach].map((id) => [id, 0]));
      const live = new Map([...reach].map((id) => [id, 0]));
      const lastOut = /* @__PURE__ */ new Map();
      const secretValues = Object.values(secrets).filter((s) => typeof s === "string" && s.length >= 4);
      const ctx = { trigger: run.trigger.payload, nodes: {}, last: void 0, secrets, run: { id: run.id, workflowId: run.workflowId }, smtp };
      const queue = [startNodeId];
      run.status = "running";
      const decide = /* @__PURE__ */ __name2((e, isLive, out) => {
        decided.set(e.to, decided.get(e.to) + 1);
        if (isLive) {
          live.set(e.to, live.get(e.to) + 1);
          lastOut.set(e.to, out);
        }
        if (decided.get(e.to) === incoming.get(e.to).length)
          queue.push(e.to);
      }, "decide");
      const route = /* @__PURE__ */ __name2((id, port, out, anyLive) => {
        for (const e of edges.filter((x) => x.from === id))
          decide(e, anyLive && (e.port || "main") === (port || "main"), out);
      }, "route");
      if (dryRun) {
        registry = dryWrap(registry);
        run.dryRun = true;
      }
      let failed = false;
      while (queue.length && !failed) {
        const id = queue.shift();
        const node = nodes.get(id);
        const step = { nodeId: id, type: node.type, status: "running", startedAt: new Date(now()).toISOString(), attempts: [] };
        if (id !== startNodeId && live.get(id) === 0) {
          step.status = "skipped";
          step.finishedAt = step.startedAt;
          run.steps.push(step);
          route(id, null, void 0, false);
          continue;
        }
        if (prior && prior.has(id) && id !== startNodeId) {
          const pr = prior.get(id);
          ctx.nodes[id] = { output: pr.output };
          Object.assign(step, { status: "ok", reused: true, output: pr.output, port: pr.port || "main", finishedAt: step.startedAt });
          run.steps.push(step);
          route(id, pr.port, pr.output, true);
          continue;
        }
        run.steps.push(step);
        if (lastOut.has(id))
          ctx.last = lastOut.get(id);
        const conn = registry.get(node.type), conn0 = conn;
        let params;
        try {
          params = renderNode(conn0, node.params || {}, ctx);
        } catch (e) {
          params = null;
          step.error = `template error: ${e.message}`;
        }
        step.input = clip(redactDeep(params, secretValues));
        onUpdate(run);
        const retry = node.retry || {};
        const max = retry.max || 0, backoff = retry.backoffMs ?? 500, factor = retry.factor ?? 2, cap = retry.maxBackoffMs ?? 3e4;
        let result, lastErr;
        if (params) {
          for (let attempt = 1; attempt <= max + 1; attempt++) {
            const rec = { n: attempt, startedAt: new Date(now()).toISOString() };
            const t0 = now();
            step.attempts.push(rec);
            try {
              result = await withTimeout((signal) => conn.run(params, ctx, { signal, allowPrivate, sleep, registry, engine, depth, dryRun, resume: agentResume && agentResume.nodeId === id ? agentResume : null, redact: /* @__PURE__ */ __name((v) => redactDeep(v, secretValues), "redact") }), node.timeoutMs || conn.defaultTimeoutMs || 3e4);
              rec.durationMs = now() - t0;
              lastErr = null;
              break;
            } catch (e) {
              rec.durationMs = now() - t0;
              rec.error = redactDeep(String(e && e.message || e), secretValues);
              lastErr = e;
              if (e && e.output)
                step.output = clip(redactDeep(e.output, secretValues));
              if (attempt > max || e && e.retryable === false)
                break;
              rec.retryInMs = Math.min(cap, Math.round(backoff * Math.pow(factor, attempt - 1)));
              onUpdate(run);
              await sleep(rec.retryInMs);
            }
          }
        } else
          lastErr = new Error(step.error);
        step.finishedAt = new Date(now()).toISOString();
        if (!lastErr && result && result.pause) {
          step.status = "waiting";
          step.waiting = result.pause;
          delete step.finishedAt;
          run.status = "waiting";
          run.waiting = { nodeId: id, ...result.pause, requestedAt: step.startedAt };
          onUpdate(run);
          return run;
        }
        if (!lastErr) {
          const out = result.output === void 0 ? null : result.output;
          ctx.nodes[id] = { output: out };
          step.status = "ok";
          step.output = clip(redactDeep(out, secretValues));
          step.port = result.port || "main";
          route(id, result.port, out, true);
        } else if (node.continueOnFail) {
          const out = { error: { message: redactDeep(String(lastErr.message), secretValues) }, ...lastErr.output ? { response: lastErr.output } : {} };
          ctx.nodes[id] = { output: out };
          step.status = "failed-continued";
          step.error = out.error.message;
          step.port = "error";
          route(id, "error", out, true);
        } else {
          step.status = "failed";
          step.error = redactDeep(String(lastErr.message), secretValues);
          failed = true;
        }
        onUpdate(run);
      }
      run.status = failed ? "failed" : "succeeded";
      if (failed)
        run.error = run.steps[run.steps.length - 1].error;
      run.finishedAt = new Date(now()).toISOString();
      run.durationMs = Date.parse(run.finishedAt) - Date.parse(run.startedAt);
      run.output = run.steps.filter((s) => s.status === "ok").pop()?.output ?? null;
      onUpdate(run);
      return run;
    }
    __name(execute, "execute");
    __name2(execute, "execute");
    module.exports = { execute, redactDeep };
  }
});
var require_cron = __commonJS({
  "src/cron.js"(exports, module) {
    "use strict";
    var RANGES = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
    function parseField(src, [lo, hi]) {
      const set2 = /* @__PURE__ */ new Set();
      for (const part of src.split(",")) {
        const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/);
        if (!m)
          throw new Error(`bad cron field "${src}"`);
        const step = m[2] ? Number(m[2]) : 1;
        if (step < 1)
          throw new Error(`bad cron step in "${src}"`);
        let a, b;
        if (m[1] === "*") {
          a = lo;
          b = hi;
        } else if (m[1].includes("-")) {
          [a, b] = m[1].split("-").map(Number);
        } else {
          a = Number(m[1]);
          b = m[2] ? hi : a;
        }
        if (a < lo || b > hi || a > b)
          throw new Error(`cron value out of range in "${src}"`);
        for (let v = a; v <= b; v += step)
          set2.add(v);
      }
      return set2;
    }
    __name(parseField, "parseField");
    __name2(parseField, "parseField");
    function parse(expr) {
      const f = String(expr).trim().split(/\s+/);
      if (f.length !== 5)
        throw new Error("cron needs 5 fields: minute hour day-of-month month day-of-week");
      const [minute, hour, dom, month, dow] = f.map((x, i) => parseField(x, RANGES[i]));
      if (dow.has(7))
        dow.add(0);
      return { minute, hour, dom, month, dow, domStar: f[2].startsWith("*"), dowStar: f[4].startsWith("*") };
    }
    __name(parse, "parse");
    __name2(parse, "parse");
    var WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    function parts(date, tz) {
      if (!tz || tz === "UTC") {
        return { minute: date.getUTCMinutes(), hour: date.getUTCHours(), dom: date.getUTCDate(), month: date.getUTCMonth() + 1, dow: date.getUTCDay() };
      }
      const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", minute: "numeric", hour: "numeric", day: "numeric", month: "numeric", weekday: "short" });
      const o = {};
      for (const p of f.formatToParts(date))
        o[p.type] = p.value;
      return { minute: +o.minute, hour: +o.hour, dom: +o.day, month: +o.month, dow: WD[o.weekday] };
    }
    __name(parts, "parts");
    __name2(parts, "parts");
    function matches(parsed, date, tz) {
      const p = parts(date, tz);
      if (!parsed.minute.has(p.minute) || !parsed.hour.has(p.hour) || !parsed.month.has(p.month))
        return false;
      const d = parsed.dom.has(p.dom), w = parsed.dow.has(p.dow);
      if (parsed.domStar || parsed.dowStar)
        return d && w;
      return d || w;
    }
    __name(matches, "matches");
    __name2(matches, "matches");
    module.exports = { parse, matches };
  }
});
var require_core = __commonJS({
  "src/connectors/core.js"(exports, module) {
    "use strict";
    var { get } = require_template();
    var trig = /* @__PURE__ */ __name2((type, validate2) => ({ type, validate: validate2 || (() => []), async run(p, ctx) {
      return { output: ctx.trigger };
    } }), "trig");
    function compare(left, op, right) {
      switch (op) {
        case "eq":
          return left == right;
        case "neq":
          return left != right;
        case "contains":
          return Array.isArray(left) ? left.includes(right) : String(left ?? "").toLowerCase().includes(String(right ?? "").toLowerCase());
        case "startsWith":
          return String(left ?? "").startsWith(String(right ?? ""));
        case "gt":
          return Number(left) > Number(right);
        case "gte":
          return Number(left) >= Number(right);
        case "lt":
          return Number(left) < Number(right);
        case "lte":
          return Number(left) <= Number(right);
        case "exists":
          return left !== void 0 && left !== null && left !== "";
        case "truthy":
          return !!left;
        default:
          throw Object.assign(new Error(`unknown operator "${op}"`), { retryable: false });
      }
    }
    __name(compare, "compare");
    __name2(compare, "compare");
    var OPS = ["eq", "neq", "contains", "startsWith", "gt", "gte", "lt", "lte", "exists", "truthy"];
    var sleepDefault = /* @__PURE__ */ __name2((ms) => new Promise((r) => setTimeout(r, ms)), "sleepDefault");
    var MAX_ITEMS = 1e3;
    var foreach = {
      type: "logic.foreach",
      raw: ["do"],
      validate(p, registry) {
        const e = [];
        if (p.items !== void 0 && !Array.isArray(p.items) && typeof p.items !== "string")
          e.push("params.items must be an array or a {{template}}");
        const d = p.do;
        if (!d || typeof d !== "object" || typeof d.type !== "string")
          return [...e, "params.do must be { type, params }"];
        if (d.type.startsWith("trigger.") || d.type === "logic.foreach")
          e.push("params.do.type cannot be a trigger or another foreach");
        else if (registry && !registry.get(d.type))
          e.push(`params.do.type "${d.type}" is unknown`);
        if (p.onError !== void 0 && !["stop", "continue"].includes(p.onError))
          e.push("params.onError must be stop or continue");
        if (p.maxItems !== void 0 && !(p.maxItems >= 1 && p.maxItems <= MAX_ITEMS))
          e.push(`params.maxItems must be 1-${MAX_ITEMS}`);
        return e;
      },
      async run(p, ctx, { registry, signal, allowPrivate, sleep = sleepDefault, redact = /* @__PURE__ */ __name2((v) => v, "redact") }) {
        const { render: render2 } = require_template();
        const items = p.items === void 0 || p.items === null ? [] : p.items;
        if (!Array.isArray(items))
          throw Object.assign(new Error("items did not resolve to an array"), { retryable: false });
        const limit = Math.min(p.maxItems || MAX_ITEMS, MAX_ITEMS);
        if (items.length > limit)
          throw Object.assign(new Error(`${items.length} items is over the limit of ${limit}`), { retryable: false });
        const conn = registry.get(p.do.type);
        const r = p.do.retry || {};
        const max = Math.min(r.max || 0, 10), backoff = r.backoffMs ?? 500, factor = r.factor ?? 2, cap = r.maxBackoffMs ?? 3e4;
        const results = [];
        let errors = 0;
        for (let index = 0; index < items.length; index++) {
          if (signal && signal.aborted)
            throw signal.reason || new Error("aborted");
          const ictx = { ...ctx, item: items[index], index, count: items.length };
          const params = render2(p.do.params || {}, ictx);
          let attempts = 0, out, err2;
          for (let a = 1; a <= max + 1; a++) {
            attempts = a;
            try {
              out = (await conn.run(params, ictx, { signal, allowPrivate, sleep, registry })).output;
              err2 = null;
              break;
            } catch (e) {
              err2 = e;
              if (a > max || e.retryable === false)
                break;
              await sleep(Math.min(cap, Math.round(backoff * Math.pow(factor, a - 1))));
            }
          }
          if (err2) {
            errors++;
            results.push({ index, ok: false, attempts, error: redact(String(err2.message || err2)) });
            if (p.onError !== "continue")
              throw Object.assign(new Error(`item ${index} failed: ${redact(String(err2.message || err2))}`), { output: { count: items.length, done: index, errors, results }, retryable: false });
          } else
            results.push({ index, ok: true, attempts, output: out === void 0 ? null : out });
        }
        return { output: { count: items.length, errors, results, outputs: results.map((x) => x.ok ? x.output : null) } };
      }
    };
    var approval = {
      type: "review.approval",
      validate: /* @__PURE__ */ __name((p) => typeof p.title === "string" && p.title ? [] : ["params.title is required"], "validate"),
      async run(p) {
        return { pause: { kind: "approval", title: String(p.title), message: p.message === void 0 ? "" : String(p.message), assignee: p.assignee === void 0 ? "" : String(p.assignee) } };
      }
    };
    var flowCall = {
      type: "flow.call",
      validate: /* @__PURE__ */ __name((p) => typeof p.workflow === "string" && p.workflow ? p.payload !== void 0 && (typeof p.payload !== "object" || p.payload === null) ? ["params.payload must be an object"] : [] : ["params.workflow (id or name) is required"], "validate"),
      async run(p, ctx, { engine, depth = 0, dryRun = false }) {
        if (!engine)
          throw Object.assign(new Error("sub-workflows are not available here"), { retryable: false });
        if (depth >= 5)
          throw Object.assign(new Error("sub-workflows are nested too deep (max 5), is there a loop?"), { retryable: false });
        const all = engine.listWorkflows();
        const target = all.find((w) => w.id === p.workflow) || all.find((w) => w.name === p.workflow);
        if (!target)
          throw Object.assign(new Error(`workflow "${p.workflow}" not found`), { retryable: false });
        const { run, done } = engine.startRun(target.id, { payload: p.payload || {}, source: "subflow", dryRun, depth: depth + 1, noSlot: true });
        await done;
        if (run.status === "waiting")
          throw Object.assign(new Error(`sub-workflow "${target.name}" is waiting for approval or an event; sub-workflows must finish on their own`), { retryable: false });
        if (run.status !== "succeeded")
          throw Object.assign(new Error(`sub-workflow "${target.name}" ${run.status}: ${run.error || "no details"}`), { retryable: false });
        return { output: { runId: run.id, status: run.status, output: run.output } };
      }
    };
    var waitWebhook = {
      type: "wait.webhook",
      validate: /* @__PURE__ */ __name((p) => p.timeoutMinutes !== void 0 && !(Number(p.timeoutMinutes) > 0 && Number(p.timeoutMinutes) <= 43200) ? ["params.timeoutMinutes must be 1 to 43200"] : [], "validate"),
      async run(p) {
        const token2 = require_crypto().randomBytes(24).toString("hex");
        return { pause: { kind: "webhook", title: p.title ? String(p.title) : "Waiting for an event", message: p.message === void 0 ? "" : String(p.message), token: token2, ...p.timeoutMinutes ? { expiresAt: new Date(Date.now() + Number(p.timeoutMinutes) * 6e4).toISOString() } : {} } };
      }
    };
    module.exports = [
      foreach,
      approval,
      flowCall,
      waitWebhook,
      trig("trigger.manual"),
      trig("trigger.webhook", (p) => p.path && /^\/[A-Za-z0-9/_-]*$/.test(p.path) ? [] : ["params.path is required and must look like /my-hook"]),
      trig("trigger.cron", (p) => {
        try {
          require_cron().parse(p.cron);
          return [];
        } catch (e) {
          return [`params.cron: ${e.message}`];
        }
      }),
      {
        type: "logic.if",
        validate: /* @__PURE__ */ __name((p) => OPS.includes(p.op) ? [] : [`params.op must be one of ${OPS.join(", ")}`], "validate"),
        async run(p) {
          const r = compare(p.left, p.op, p.right);
          return { output: { result: r }, port: r ? "true" : "false" };
        }
      },
      {
        type: "logic.set",
        validate: /* @__PURE__ */ __name((p) => p.values && typeof p.values === "object" ? [] : ["params.values must be an object"], "validate"),
        async run(p) {
          return { output: { ...p.values } };
        }
      },
      {
        type: "logic.delay",
        validate: /* @__PURE__ */ __name((p) => Number(p.ms) >= 0 && Number(p.ms) <= 6e4 ? [] : ["params.ms must be 0-60000"], "validate"),
        async run(p, ctx, { sleep }) {
          await sleep(Number(p.ms));
          return { output: { waitedMs: Number(p.ms) } };
        }
      }
    ];
    module.exports.compare = compare;
  }
});
var require_data = __commonJS({
  "src/connectors/data.js"(exports, module) {
    "use strict";
    var { render: render2, get } = require_template();
    var { compare } = require_core();
    var bad2 = /* @__PURE__ */ __name2((msg) => Object.assign(new Error(msg), { retryable: false }), "bad2");
    var arr = /* @__PURE__ */ __name2((v, name = "items") => {
      if (!Array.isArray(v))
        throw bad2(`${name} must be an array`);
      return v;
    }, "arr");
    var num = /* @__PURE__ */ __name2((v) => {
      const n = Number(v);
      if (Number.isNaN(n))
        throw bad2(`not a number: ${JSON.stringify(v)}`);
      return n;
    }, "num");
    var must = /* @__PURE__ */ __name2((key, kind) => (p) => p[key] !== void 0 && (!kind || typeof p[key] === kind) ? [] : [`params.${key} is required`], "must");
    var node = /* @__PURE__ */ __name2((type, validate2, run, raw) => ({ type, validate: validate2, ...raw ? { raw } : {}, run: /* @__PURE__ */ __name(async (p, ctx, o) => ({ output: await run(p, ctx, o) }), "run") }), "node");
    var perItem = /* @__PURE__ */ __name2((tpl, item, index, ctx) => render2(tpl, { ...ctx, item, index }), "perItem");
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
    function fmtDate(d, f) {
      const p = /* @__PURE__ */ __name2((n, l = 2) => String(n).padStart(l, "0"), "p");
      const m = { YYYY: p(d.getUTCFullYear(), 4), MM: p(d.getUTCMonth() + 1), DD: p(d.getUTCDate()), HH: p(d.getUTCHours()), mm: p(d.getUTCMinutes()), ss: p(d.getUTCSeconds()) };
      return String(f).replace(/YYYY|MM|DD|HH|mm|ss/g, (t) => m[t]);
    }
    __name(fmtDate, "fmtDate");
    __name2(fmtDate, "fmtDate");
    function stats(values) {
      const n = values.map(num);
      const sum = n.reduce((a, b) => a + b, 0);
      return { count: n.length, sum, avg: n.length ? sum / n.length : null, min: n.length ? Math.min(...n) : null, max: n.length ? Math.max(...n) : null };
    }
    __name(stats, "stats");
    __name2(stats, "stats");
    module.exports = [
      {
        type: "logic.switch",
        validate: /* @__PURE__ */ __name((p) => Array.isArray(p.cases) && p.cases.length && p.cases.every((c) => c && typeof c.port === "string") ? [] : ["params.cases must be a list of { value, port }"], "validate"),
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
        const key = /* @__PURE__ */ __name2((x) => p.by ? get(x, p.by) : x, "key");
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
        const one = /* @__PURE__ */ __name2((o) => Object.fromEntries(keys.map((k) => [k, get(o, k)]).filter(([, v]) => v !== void 0)), "one");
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
        const r = { add: /* @__PURE__ */ __name(() => a + b, "add"), sub: /* @__PURE__ */ __name(() => a - b, "sub"), mul: /* @__PURE__ */ __name(() => a * b, "mul"), div: /* @__PURE__ */ __name(() => {
          if (b === 0)
            throw bad2("division by zero");
          return a / b;
        }, "div"), mod: /* @__PURE__ */ __name(() => a % b, "mod"), pow: /* @__PURE__ */ __name(() => a ** b, "pow"), round: /* @__PURE__ */ __name(() => Math.round(a * 10 ** (b || 0)) / 10 ** (b || 0), "round"), floor: /* @__PURE__ */ __name(() => Math.floor(a), "floor"), ceil: /* @__PURE__ */ __name(() => Math.ceil(a), "ceil"), abs: /* @__PURE__ */ __name(() => Math.abs(a), "abs"), min: /* @__PURE__ */ __name(() => Math.min(a, b), "min"), max: /* @__PURE__ */ __name(() => Math.max(a, b), "max") }[p.op];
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
        const b64 = /* @__PURE__ */ __name2((str) => typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(str, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(str))), "b64");
        const unb64 = /* @__PURE__ */ __name2((str) => typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(str, "base64").toString("utf8") : decodeURIComponent(escape(atob(str))), "unb64");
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
        const esc = /* @__PURE__ */ __name2((v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), "esc");
        const cell = /* @__PURE__ */ __name2((v) => v !== null && typeof v === "object" ? JSON.stringify(v) : v, "cell");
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
          const cell = /* @__PURE__ */ __name2((v) => {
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
var require_netguard = __commonJS({
  "src/netguard.js"(exports, module) {
    "use strict";
    function isPrivateHost(host) {
      const h = host.toLowerCase().replace(/^\[|\]$/g, "");
      if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local"))
        return true;
      const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
      if (m) {
        const [a, b] = [Number(m[1]), Number(m[2])];
        return a === 0 || a === 10 || a === 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a === 100 && b >= 64 && b <= 127;
      }
      if (h.includes(":"))
        return h === "::1" || h === "::" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80") || h.startsWith("::ffff:");
      return false;
    }
    __name(isPrivateHost, "isPrivateHost");
    __name2(isPrivateHost, "isPrivateHost");
    function checkUrl(urlStr, allowPrivate) {
      let u;
      try {
        u = new URL(urlStr);
      } catch {
        const e = new Error(`invalid URL`);
        e.retryable = false;
        throw e;
      }
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        const e = new Error("only http and https URLs are allowed");
        e.retryable = false;
        throw e;
      }
      if (!allowPrivate && isPrivateHost(u.hostname)) {
        const e = new Error(`blocked: ${u.hostname} is a private address (set SENTRIX_ALLOW_PRIVATE=1 to allow)`);
        e.retryable = false;
        throw e;
      }
      return u;
    }
    __name(checkUrl, "checkUrl");
    __name2(checkUrl, "checkUrl");
    module.exports = { isPrivateHost, checkUrl };
  }
});
var require_http = __commonJS({
  "src/connectors/http.js"(exports, module) {
    "use strict";
    var { checkUrl } = require_netguard();
    var MAX_BODY = 1024 * 1024;
    async function guardedFetch(url, init, { signal, allowPrivate }) {
      checkUrl(url, allowPrivate);
      const res = await fetch(url, { ...init, signal, redirect: "manual" });
      const reader = res.body && res.body.getReader ? res.body.getReader() : null;
      let size = 0;
      const chunks = [];
      if (reader) {
        for (; ; ) {
          const { done, value } = await reader.read();
          if (done)
            break;
          size += value.length;
          if (size > MAX_BODY) {
            try {
              await reader.cancel();
            } catch {
            }
            const e = new Error("response body larger than 1 MB");
            e.retryable = false;
            throw e;
          }
          chunks.push(value);
        }
      }
      const text = Buffer.concat(chunks).toString("utf8");
      return { res, text };
    }
    __name(guardedFetch, "guardedFetch");
    __name2(guardedFetch, "guardedFetch");
    function parseBody(res, text) {
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("json") && text) {
        try {
          return JSON.parse(text);
        } catch {
        }
      }
      return text;
    }
    __name(parseBody, "parseBody");
    __name2(parseBody, "parseBody");
    function statusError(status, body) {
      const e = new Error(`HTTP ${status}`);
      e.retryable = status >= 500 || status === 429 || status === 408;
      e.output = { status, body };
      return e;
    }
    __name(statusError, "statusError");
    __name2(statusError, "statusError");
    module.exports = {
      type: "http.request",
      validate(p) {
        const e = [];
        if (!p.url || typeof p.url !== "string")
          e.push("params.url is required");
        if (p.method && !/^(GET|POST|PUT|PATCH|DELETE|HEAD)$/i.test(p.method))
          e.push("params.method must be GET, POST, PUT, PATCH, DELETE or HEAD");
        return e;
      },
      async run(p, ctx, { signal, allowPrivate }) {
        const method = (p.method || "GET").toUpperCase();
        const headers = { ...p.headers || {} };
        let body;
        if (p.body !== void 0 && method !== "GET" && method !== "HEAD") {
          if (typeof p.body === "string")
            body = p.body;
          else {
            body = JSON.stringify(p.body);
            if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type"))
              headers["content-type"] = "application/json";
          }
        }
        const { res, text } = await guardedFetch(p.url, { method, headers, body }, { signal, allowPrivate });
        const out = { status: res.status, ok: res.ok, body: parseBody(res, text) };
        if (!res.ok && p.failOnError !== false)
          throw statusError(res.status, out.body);
        return { output: out };
      },
      guardedFetch,
      parseBody,
      statusError
    };
  }
});
var require_services = __commonJS({
  "src/connectors/services.js"(exports, module) {
    "use strict";
    var { guardedFetch, parseBody, statusError } = require_http();
    var bad2 = /* @__PURE__ */ __name2((msg) => Object.assign(new Error(msg), { retryable: false }), "bad2");
    var need = /* @__PURE__ */ __name2((...keys) => (p) => keys.filter((k) => p[k] === void 0 || p[k] === null || p[k] === "").map((k) => `params.${k} is required`), "need");
    var q = /* @__PURE__ */ __name2((o) => Object.entries(o).filter(([, v]) => v !== void 0 && v !== null && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&"), "q");
    var basic = /* @__PURE__ */ __name2((u, pw) => `Basic ${typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(`${u}:${pw}`).toString("base64") : btoa(`${u}:${pw}`)}`, "basic");
    function api(type, required, build, shape = (body, res) => ({ status: res.status, body })) {
      return {
        type,
        validate: need(...required),
        async run(p, ctx, { signal, allowPrivate }) {
          const r = build(p);
          const headers = { ...r.headers || {} };
          let body;
          if (r.form) {
            body = q(r.form);
            headers["content-type"] = "application/x-www-form-urlencoded";
          } else if (r.rawBody !== void 0)
            body = String(r.rawBody);
          else if (r.body !== void 0) {
            body = JSON.stringify(r.body);
            headers["content-type"] = "application/json";
          }
          const { res, text } = await guardedFetch(r.url, { method: r.method || "POST", headers, body }, { signal, allowPrivate });
          const parsed = parseBody(res, text);
          if (!res.ok)
            throw statusError(res.status, typeof parsed === "string" ? parsed.slice(0, 500) : parsed);
          return { output: shape(parsed, res) };
        }
      };
    }
    __name(api, "api");
    __name2(api, "api");
    var root = /* @__PURE__ */ __name2((p, dflt) => String(p.baseUrl || dflt).replace(/\/+$/, ""), "root");
    var gcache = /* @__PURE__ */ new Map();
    async function googleToken(p, { signal, allowPrivate }) {
      if (p.token)
        return p.token;
      const key = `${p.clientId}|${p.refreshToken}`, hit = gcache.get(key);
      if (hit && hit.exp > Date.now() + 6e4)
        return hit.token;
      const url = `${root({ baseUrl: p.tokenBaseUrl }, "https://oauth2.googleapis.com")}/token`;
      const { res, text } = await guardedFetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: q({ client_id: p.clientId, client_secret: p.clientSecret, refresh_token: p.refreshToken, grant_type: "refresh_token" }) }, { signal, allowPrivate });
      const b = parseBody(res, text);
      if (!res.ok || !b || !b.access_token) {
        const why = b && typeof b === "object" ? b.error_description || b.error : "";
        throw Object.assign(new Error(`Google token refresh failed (${res.status}${why ? ": " + String(why).slice(0, 120) : ""}). The refresh token may be revoked or expired.`), { retryable: res.status >= 500 || res.status === 429 });
      }
      gcache.set(key, { token: b.access_token, exp: Date.now() + (Number(b.expires_in) || 3600) * 1e3 });
      return b.access_token;
    }
    __name(googleToken, "googleToken");
    __name2(googleToken, "googleToken");
    var google = /* @__PURE__ */ __name2((type, required, build, shape) => {
      const base = api(type, required, build, shape);
      return {
        ...base,
        validate: /* @__PURE__ */ __name((p) => [...need(...required)(p), ...p.token || p.clientId && p.clientSecret && p.refreshToken ? [] : ["params.token, or params.clientId + clientSecret + refreshToken, is required"]], "validate"),
        run: /* @__PURE__ */ __name(async (p, ctx, o) => base.run({ ...p, token: await googleToken(p, o) }, ctx, o), "run")
      };
    }, "google");
    module.exports = [
      api("discord.webhook", ["url", "content"], (p) => ({ url: p.url, body: { content: String(p.content).slice(0, 2e3), ...p.username ? { username: p.username } : {} } }), (b, r) => ({ ok: true, status: r.status })),
      api("teams.webhook", ["url", "text"], (p) => ({ url: p.url, body: { text: String(p.text) } }), (b, r) => ({ ok: true, status: r.status })),
      api("telegram.send", ["token", "chatId", "text"], (p) => ({ url: `${root(p, "https://api.telegram.org")}/bot${p.token}/sendMessage`, body: { chat_id: p.chatId, text: String(p.text), ...p.parseMode ? { parse_mode: p.parseMode } : {} } }), (b) => ({ ok: !!(b && b.ok), messageId: b && b.result && b.result.message_id })),
      api("whatsapp.cloud", ["token", "phoneNumberId", "to"], (p) => {
        if (!p.text && !p.template)
          throw bad2("params.text or params.template is required");
        const msg = p.template ? { type: "template", template: { name: p.template, language: { code: p.language || "en_US" }, ...p.components ? { components: p.components } : {} } } : { type: "text", text: { body: String(p.text) } };
        return { url: `${root(p, "https://graph.facebook.com/v20.0")}/${encodeURIComponent(p.phoneNumberId)}/messages`, headers: { authorization: `Bearer ${p.token}` }, body: { messaging_product: "whatsapp", to: String(p.to), ...msg } };
      }, (b) => ({ messageId: b && b.messages && b.messages[0] && b.messages[0].id, response: b })),
      api("twilio.sms", ["accountSid", "authToken", "from", "to", "body"], (p) => ({ url: `${root(p, "https://api.twilio.com")}/2010-04-01/Accounts/${encodeURIComponent(p.accountSid)}/Messages.json`, headers: { authorization: basic(p.accountSid, p.authToken) }, form: { From: p.from, To: p.to, Body: p.body } }), (b) => ({ sid: b && b.sid, status: b && b.status })),
      api("sendgrid.email", ["apiKey", "from", "to", "subject"], (p) => ({ url: `${root(p, "https://api.sendgrid.com")}/v3/mail/send`, headers: { authorization: `Bearer ${p.apiKey}` }, body: { personalizations: [{ to: String(p.to).split(",").map((e) => ({ email: e.trim() })) }], from: { email: p.from }, subject: p.subject, content: [{ type: p.html ? "text/html" : "text/plain", value: String(p.html || p.text || "") }] } }), (b, r) => ({ accepted: r.status === 202 })),
      api("resend.email", ["apiKey", "from", "to", "subject"], (p) => ({ url: `${root(p, "https://api.resend.com")}/emails`, headers: { authorization: `Bearer ${p.apiKey}` }, body: { from: p.from, to: String(p.to).split(",").map((e) => e.trim()), subject: p.subject, ...p.html ? { html: p.html } : { text: String(p.text || "") } } }), (b) => ({ id: b && b.id })),
      api("ntfy.push", ["topic", "message"], (p) => ({ url: `${root(p, "https://ntfy.sh")}/${encodeURIComponent(p.topic)}`, headers: { ...p.title ? { title: String(p.title) } : {}, ...p.priority ? { priority: String(p.priority) } : {}, ...p.token ? { authorization: `Bearer ${p.token}` } : {} }, body: void 0, rawBody: p.message }), (b) => ({ ok: true, id: b && b.id })),
      api("airtable.create", ["token", "baseId", "table", "fields"], (p) => ({ url: `${root(p, "https://api.airtable.com")}/v0/${encodeURIComponent(p.baseId)}/${encodeURIComponent(p.table)}`, headers: { authorization: `Bearer ${p.token}` }, body: { fields: p.fields } }), (b) => ({ id: b && b.id, fields: b && b.fields })),
      api("notion.createPage", ["token", "databaseId", "properties"], (p) => ({ url: `${root(p, "https://api.notion.com")}/v1/pages`, headers: { authorization: `Bearer ${p.token}`, "notion-version": "2022-06-28" }, body: { parent: { database_id: p.databaseId }, properties: p.properties } }), (b) => ({ id: b && b.id, url: b && b.url })),
      api("github.createIssue", ["token", "repo", "title"], (p) => {
        if (!/^[\w.-]+\/[\w.-]+$/.test(p.repo))
          throw bad2("params.repo must look like owner/name");
        return { url: `${root(p, "https://api.github.com")}/repos/${p.repo}/issues`, headers: { authorization: `Bearer ${p.token}`, accept: "application/vnd.github+json", "user-agent": "sentrix" }, body: { title: p.title, ...p.body ? { body: p.body } : {}, ...p.labels ? { labels: p.labels } : {} } };
      }, (b) => ({ number: b && b.number, url: b && b.html_url })),
      api("openai.chat", ["apiKey", "prompt"], (p) => ({ url: `${root(p, "https://api.openai.com")}/v1/chat/completions`, headers: { authorization: `Bearer ${p.apiKey}` }, body: { model: p.model || "gpt-4o-mini", messages: [...p.system ? [{ role: "system", content: String(p.system) }] : [], { role: "user", content: String(p.prompt) }], ...p.maxTokens ? { max_tokens: Number(p.maxTokens) } : {} } }), (b) => ({ text: b && b.choices && b.choices[0] && b.choices[0].message && b.choices[0].message.content, usage: b && b.usage })),
      api("anthropic.chat", ["apiKey", "prompt"], (p) => ({ url: `${root(p, "https://api.anthropic.com")}/v1/messages`, headers: { "x-api-key": p.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: { model: p.model || "claude-sonnet-5-5", max_tokens: Number(p.maxTokens) || 1024, ...p.system ? { system: String(p.system) } : {}, messages: [{ role: "user", content: String(p.prompt) }] } }), (b) => ({ text: b && Array.isArray(b.content) ? b.content.filter((c) => c.type === "text").map((c) => c.text).join("") : void 0, usage: b && b.usage })),
      // Google. The token is an OAuth access token (short lived). Sentrix does not do the OAuth login or refresh yet.
      google("sheets.appendRow", ["spreadsheetId", "range", "values"], (p) => {
        const rows = Array.isArray(p.values) ? p.values.length && p.values.every(Array.isArray) ? p.values : [p.values] : null;
        if (!rows)
          throw bad2("params.values must be an array (one row) or an array of rows");
        return { url: `${root(p, "https://sheets.googleapis.com")}/v4/spreadsheets/${encodeURIComponent(p.spreadsheetId)}/values/${encodeURIComponent(p.range)}:append?valueInputOption=${p.raw ? "RAW" : "USER_ENTERED"}&insertDataOption=INSERT_ROWS`, headers: { authorization: `Bearer ${p.token}` }, body: { majorDimension: "ROWS", values: rows } };
      }, (b) => ({ updatedRange: b && b.updates && b.updates.updatedRange, updatedRows: b && b.updates && b.updates.updatedRows })),
      google("sheets.readRange", ["spreadsheetId", "range"], (p) => ({ method: "GET", url: `${root(p, "https://sheets.googleapis.com")}/v4/spreadsheets/${encodeURIComponent(p.spreadsheetId)}/values/${encodeURIComponent(p.range)}`, headers: { authorization: `Bearer ${p.token}` } }), (b) => {
        const values = b && b.values || [];
        const header = values[0] || [];
        return { range: b && b.range, values, rows: values.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] === void 0 ? "" : r[i]]))) };
      }),
      google("gmail.send", ["to", "subject"], (p) => {
        if (p.text === void 0 && !p.html)
          throw bad2("params.text or params.html is required");
        const b64 = /* @__PURE__ */ __name2((str) => typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(str, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(str))), "b64");
        const url64 = /* @__PURE__ */ __name2((str) => b64(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "url64");
        const clean = /* @__PURE__ */ __name2((v) => String(v).replace(/[\r\n]+/g, " "), "clean");
        const to = (Array.isArray(p.to) ? p.to : String(p.to).split(",")).map((x) => clean(x).trim()).filter(Boolean);
        if (!to.length)
          throw bad2("no recipients");
        const head = [`To: ${to.join(", ")}`, `Subject: =?UTF-8?B?${b64(clean(p.subject))}?=`, "MIME-Version: 1.0"];
        let body;
        if (p.html) {
          const bnd = "sx" + Math.random().toString(36).slice(2, 12);
          head.push(`Content-Type: multipart/alternative; boundary="${bnd}"`);
          const part = /* @__PURE__ */ __name2((t, c) => `--${bnd}\r
Content-Type: ${t}; charset=UTF-8\r
Content-Transfer-Encoding: base64\r
\r
${b64(c).replace(/.{76}/g, "<script>\r\n")}\r
`, "part");
          body = part("text/plain", p.text === void 0 ? "" : String(p.text)) + part("text/html", String(p.html)) + `--${bnd}--\r
`;
        } else {
          head.push("Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64");
          body = b64(String(p.text)).replace(/.{76}/g, "<script>\r\n");
        }
        return { url: `${root(p, "https://gmail.googleapis.com")}/gmail/v1/users/me/messages/send`, headers: { authorization: `Bearer ${p.token}` }, body: { raw: url64(head.join("\r\n") + "\r\n\r\n" + body) } };
      }, (b) => ({ id: b && b.id, threadId: b && b.threadId })),
      google("gmail.list", [], (p) => ({ method: "GET", url: `${root(p, "https://gmail.googleapis.com")}/gmail/v1/users/me/messages?${q({ q: p.query, maxResults: Math.min(Math.max(Number(p.max) || 10, 1), 100) })}`, headers: { authorization: `Bearer ${p.token}` } }), (b) => ({ messages: b && b.messages || [], count: (b && b.messages || []).length })),
      api("graphql.request", ["url", "query"], (p) => ({ url: p.url, headers: { ...p.headers || {} }, body: { query: p.query, ...p.variables ? { variables: p.variables } : {} } }), (b) => {
        if (b && b.errors)
          throw Object.assign(new Error(`GraphQL error: ${JSON.stringify(b.errors).slice(0, 300)}`), { retryable: false, output: b });
        return { data: b && b.data };
      }),
      {
        type: "rss.read",
        validate: need("url"),
        async run(p, ctx, { signal, allowPrivate }) {
          const { res, text } = await guardedFetch(p.url, { method: "GET", headers: { accept: "application/rss+xml, application/atom+xml, text/xml" } }, { signal, allowPrivate });
          if (!res.ok)
            throw statusError(res.status, text.slice(0, 300));
          const tag = /* @__PURE__ */ __name2((s, t) => {
            const m = s.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i"));
            return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "").trim() : "";
          }, "tag");
          const blocks = text.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || [];
          const items = blocks.slice(0, Number(p.max || 20)).map((b) => ({ title: tag(b, "title"), link: tag(b, "link") || ((b.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || ""), published: tag(b, "pubDate") || tag(b, "updated") || tag(b, "published"), summary: tag(b, "description") || tag(b, "summary") }));
          return { output: { items, count: items.length } };
        }
      }
    ];
  }
});
var require_slack = __commonJS({
  "src/connectors/slack.js"(exports, module) {
    "use strict";
    var { guardedFetch, statusError } = require_http();
    module.exports = {
      type: "slack.webhook",
      validate(p) {
        const e = [];
        if (!p.url || typeof p.url !== "string")
          e.push("params.url is required (use {{secrets.SLACK_WEBHOOK_URL}})");
        if (p.text === void 0 && !p.blocks)
          e.push("params.text or params.blocks is required");
        return e;
      },
      async run(p, ctx, { signal, allowPrivate }) {
        const payload = { text: p.text === void 0 ? "" : String(p.text) };
        if (p.blocks)
          payload.blocks = p.blocks;
        if (p.username)
          payload.username = String(p.username);
        if (p.channel)
          payload.channel = String(p.channel);
        const { res, text } = await guardedFetch(p.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }, { signal, allowPrivate });
        if (!res.ok)
          throw statusError(res.status, text.slice(0, 300));
        return { output: { ok: true, status: res.status, response: text.slice(0, 300) } };
      }
    };
  }
});
var require_empty = __commonJS({
  "worker/shims/empty.js"(exports, module) {
    "use strict";
    module.exports = {};
  }
});
var require_smtp = __commonJS({
  "src/connectors/smtp.js"(exports, module) {
    "use strict";
    var net = require_empty();
    var tls = require_empty();
    var crypto2 = require_crypto();
    var bad2 = /* @__PURE__ */ __name2((s) => /[\r\n]/.test(String(s)), "bad2");
    function perr(msg, retryable) {
      const e = new Error(msg);
      e.retryable = retryable;
      return e;
    }
    __name(perr, "perr");
    __name2(perr, "perr");
    var addrOf = /* @__PURE__ */ __name2((s) => {
      const m = String(s).match(/<([^<>]+)>/);
      return (m ? m[1] : String(s)).trim();
    }, "addrOf");
    var isAddr = /* @__PURE__ */ __name2((a) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a) || /^[^\s@<>]+@localhost$/.test(a), "isAddr");
    var b64 = /* @__PURE__ */ __name2((s) => Buffer.from(s, "utf8").toString("base64"), "b64");
    var enc3 = /* @__PURE__ */ __name2((s) => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`, "enc3");
    var wrap76 = /* @__PURE__ */ __name2((s) => s.replace(/(.{76})/g, "$1\r\n"), "wrap76");
    function buildMessage({ from, to, subject, text, html, date = /* @__PURE__ */ new Date(), messageId }) {
      for (const [k, v] of [["from", from], ["subject", subject], ...to.map((t) => ["to", t])])
        if (bad2(v))
          throw perr(`newline not allowed in ${k}`, false);
      const id = messageId || `<${crypto2.randomUUID()}@sentrix>`;
      const h = [`From: ${from}`, `To: ${to.join(", ")}`, `Subject: ${enc3(subject)}`, `Date: ${date.toUTCString()}`, `Message-ID: ${id}`, "MIME-Version: 1.0"];
      let body;
      if (html) {
        const bnd = "sx" + crypto2.randomBytes(8).toString("hex");
        h.push(`Content-Type: multipart/alternative; boundary="${bnd}"`);
        const part = /* @__PURE__ */ __name2((type, content) => `--${bnd}\r
Content-Type: ${type}; charset=utf-8\r
Content-Transfer-Encoding: base64\r
\r
${wrap76(b64(content))}\r
`, "part");
        body = part("text/plain", text || "") + part("text/html", html) + `--${bnd}--\r
`;
      } else {
        h.push("Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64");
        body = wrap76(b64(text || "")) + "\r\n";
      }
      return { raw: h.join("\r\n") + "\r\n\r\n" + body, messageId: id };
    }
    __name(buildMessage, "buildMessage");
    __name2(buildMessage, "buildMessage");
    var Conn = /* @__PURE__ */ __name2(class {
      constructor(socket) {
        this.s = socket;
        this.buf = "";
        this.waiters = [];
        this.err = null;
        this.attach(socket);
      }
      attach(s) {
        this.s = s;
        s.setEncoding("utf8");
        s.on("data", (d) => {
          this.buf += d;
          this.pump();
        });
        s.on("error", (e) => {
          this.err = e;
          this.pump();
        });
        s.on("close", () => {
          this.err = this.err || new Error("connection closed");
          this.pump();
        });
      }
      pump() {
        while (this.waiters.length) {
          const lines = this.buf.split("\r\n");
          let end = -1;
          for (let i = 0; i < lines.length - 1; i++)
            if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) {
              end = i;
              break;
            }
          if (end >= 0) {
            const got = lines.slice(0, end + 1);
            this.buf = lines.slice(end + 1).join("\r\n");
            this.waiters.shift().resolve({ code: Number(got[end].slice(0, 3)), lines: got.map((l) => l.slice(4)) });
            continue;
          }
          if (this.err) {
            this.waiters.shift().reject(this.err);
            continue;
          }
          break;
        }
      }
      reply() {
        return new Promise((resolve, reject) => {
          this.waiters.push({ resolve, reject });
          this.pump();
        });
      }
      write(x) {
        this.s.write(x);
      }
      async cmd(line, ok) {
        this.write(line + "\r\n");
        const r = await this.reply();
        if (!ok.includes(r.code))
          throw perr(`SMTP ${r.code} ${r.lines.join(" ")}`.slice(0, 300), r.code >= 400 && r.code < 500);
        return r;
      }
    }, "Conn");
    function isLoopback(h) {
      return h === "localhost" || h === "127.0.0.1" || h === "::1";
    }
    __name(isLoopback, "isLoopback");
    __name2(isLoopback, "isLoopback");
    async function sendMail(o) {
      const { host, port = 587, secure = false, user, pass, from, to, raw, timeoutMs = 2e4, hostname = "sentrix.local", requireTls = false, rejectUnauthorized = true } = o;
      const envFrom = addrOf(from), rcpts = to.map(addrOf);
      if (!isAddr(envFrom))
        throw perr(`invalid from address`, false);
      for (const r of rcpts)
        if (!isAddr(r))
          throw perr(`invalid recipient address "${r}"`, false);
      let sock = await new Promise((resolve, reject) => {
        const t = setTimeout(() => {
          reject(perr("SMTP connect timeout", true));
        }, timeoutMs);
        const done = /* @__PURE__ */ __name2((s2) => {
          clearTimeout(t);
          resolve(s2);
        }, "done");
        const s = secure ? tls.connect({ host, port, servername: host, rejectUnauthorized }, () => done(s)) : net.connect({ host, port }, () => done(s));
        s.once("error", (e) => {
          clearTimeout(t);
          reject(perr(`SMTP connect: ${e.message}`, true));
        });
      });
      const conn = new Conn(sock);
      const timer = setTimeout(() => sock.destroy(new Error("SMTP timeout")), timeoutMs);
      let encrypted = secure;
      try {
        const greet = await conn.reply();
        if (greet.code !== 220)
          throw perr(`SMTP greeting ${greet.code}`, greet.code >= 400 && greet.code < 500);
        let ehlo = await conn.cmd(`EHLO ${hostname}`, [250]);
        const caps = ehlo.lines.map((l) => l.toUpperCase());
        if (!secure && caps.some((c) => c.startsWith("STARTTLS"))) {
          await conn.cmd("STARTTLS", [220]);
          const old = sock;
          old.removeAllListeners("data");
          old.removeAllListeners("error");
          old.removeAllListeners("close");
          sock = tls.connect({ socket: old, servername: host, rejectUnauthorized });
          await new Promise((res, rej) => {
            sock.once("secureConnect", res);
            sock.once("error", rej);
          });
          conn.buf = "";
          conn.attach(sock);
          encrypted = true;
          ehlo = await conn.cmd(`EHLO ${hostname}`, [250]);
        } else if (!secure && requireTls)
          throw perr("server does not offer STARTTLS", false);
        if (user) {
          if (!encrypted && !isLoopback(host))
            throw perr("refusing to send credentials without TLS", false);
          const authCaps = ehlo.lines.find((l) => /^AUTH\b/i.test(l)) || "";
          if (/PLAIN/i.test(authCaps) || !authCaps)
            await conn.cmd("AUTH PLAIN " + b64(`\0${user}\0${pass || ""}`), [235]);
          else if (/LOGIN/i.test(authCaps)) {
            await conn.cmd("AUTH LOGIN", [334]);
            await conn.cmd(b64(user), [334]);
            await conn.cmd(b64(pass || ""), [235]);
          } else
            throw perr("no supported AUTH mechanism", false);
        }
        await conn.cmd(`MAIL FROM:<${envFrom}>`, [250]);
        for (const r of rcpts)
          await conn.cmd(`RCPT TO:<${r}>`, [250, 251]);
        await conn.cmd("DATA", [354]);
        const stuffed = raw.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");
        conn.write(stuffed + (stuffed.endsWith("\r\n") ? "" : "\r\n") + ".\r\n");
        const fin = await conn.reply();
        if (fin.code !== 250)
          throw perr(`SMTP ${fin.code} ${fin.lines.join(" ")}`.slice(0, 300), fin.code >= 400 && fin.code < 500);
        try {
          await conn.cmd("QUIT", [221]);
        } catch {
        }
        return { accepted: rcpts, response: fin.lines.join(" ").slice(0, 200), encrypted };
      } finally {
        clearTimeout(timer);
        sock.destroy();
      }
    }
    __name(sendMail, "sendMail");
    __name2(sendMail, "sendMail");
    module.exports = {
      type: "email.smtp",
      buildMessage,
      sendMail,
      validate(p) {
        const e = [];
        if (!p.to)
          e.push("params.to is required");
        if (!p.subject)
          e.push("params.subject is required");
        if (p.text === void 0 && !p.html)
          e.push("params.text or params.html is required");
        return e;
      },
      async run(p, ctx) {
        const cfg = ctx.smtp || {};
        const host = p.host || cfg.host, from = p.from || cfg.from;
        if (!host)
          throw perr("SMTP host not set (params.host or SENTRIX_SMTP_HOST)", false);
        if (!from)
          throw perr("from address not set (params.from or SENTRIX_SMTP_FROM)", false);
        const to = (Array.isArray(p.to) ? p.to : String(p.to).split(",")).map((s) => String(s).trim()).filter(Boolean);
        if (!to.length)
          throw perr("no recipients", false);
        if (to.length > 50)
          throw perr("too many recipients (max 50)", false);
        const { raw, messageId } = buildMessage({ from, to, subject: String(p.subject), text: p.text === void 0 ? void 0 : String(p.text), html: p.html ? String(p.html) : void 0 });
        const port = Number(p.port || cfg.port || 587);
        const r = await sendMail({
          host,
          port,
          secure: p.secure !== void 0 ? !!p.secure : cfg.secure !== void 0 ? cfg.secure : port === 465,
          user: p.user || cfg.user,
          pass: p.pass || cfg.pass,
          from,
          to,
          raw,
          requireTls: p.requireTls !== void 0 ? !!p.requireTls : !!cfg.requireTls,
          rejectUnauthorized: p.rejectUnauthorized !== false
        });
        return { output: { messageId, accepted: r.accepted, response: r.response, encrypted: r.encrypted } };
      }
    };
  }
});
var require_agent = __commonJS({
  "src/connectors/agent.js"(exports, module) {
    "use strict";
    var { guardedFetch, parseBody } = require_http();
    var bad2 = /* @__PURE__ */ __name2((m) => Object.assign(new Error(m), { retryable: false }), "bad2");
    var PROVIDERS = ["anthropic", "openai", "ollama", "openai-compatible"];
    var TOOLS = ["http", "workflow", "db", "search"];
    var SEARCH = ["brave", "tavily", "serpapi"];
    var list = /* @__PURE__ */ __name2((v) => Array.isArray(v) ? v.filter((x) => typeof x === "string" && x) : [], "list");
    var clip = /* @__PURE__ */ __name2((v, n) => {
      let s;
      try {
        s = typeof v === "string" ? v : JSON.stringify(v);
      } catch {
        s = String(v);
      }
      if (s === void 0)
        return "";
      return s.length > n ? s.slice(0, n) + "...[truncated]" : s;
    }, "clip");
    var q = /* @__PURE__ */ __name2((o) => Object.entries(o).filter(([, v]) => v !== void 0 && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&"), "q");
    function urlAllowed(url, prefixes) {
      let u;
      try {
        u = new URL(url);
      } catch {
        return false;
      }
      if (u.username || u.password || !/^https?:$/.test(u.protocol))
        return false;
      return prefixes.some((p) => {
        try {
          const a = new URL(p);
          return a.origin === u.origin && u.pathname.startsWith(a.pathname);
        } catch {
          return false;
        }
      });
    }
    __name(urlAllowed, "urlAllowed");
    __name2(urlAllowed, "urlAllowed");
    async function post(url, headers, body, o) {
      const { res, text } = await guardedFetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json", ...headers }, body: JSON.stringify(body) }, { signal: o.signal, allowPrivate: o.allowPrivate });
      const j = parseBody(res, text);
      if (!res.ok) {
        const m = j && typeof j === "object" ? j.error && (j.error.message || j.error) || j.message : j;
        const e = new Error(`model API HTTP ${res.status}: ${clip(m, 300)}`);
        e.retryable = res.status === 429 || res.status >= 500;
        throw e;
      }
      if (!j || typeof j !== "object")
        throw bad2("the model API returned an unexpected response");
      return j;
    }
    __name(post, "post");
    __name2(post, "post");
    async function callAnthropic(p, st, tools, o) {
      const base = String(p.baseUrl || "https://api.anthropic.com").replace(/\/+$/, "");
      const body = { model: p.model || "claude-sonnet-5-5", max_tokens: Number(p.maxTokens) || 1024, messages: st.messages };
      if (p.system)
        body.system = String(p.system);
      if (tools.length)
        body.tools = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema }));
      const j = await post(`${base}/v1/messages`, { "x-api-key": p.apiKey, "anthropic-version": "2023-06-01" }, body, o);
      const blocks = Array.isArray(j.content) ? j.content : [];
      return { text: blocks.filter((b) => b.type === "text").map((b) => b.text).join(""), calls: blocks.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, args: b.input || {} })), usage: { in: j.usage && j.usage.input_tokens || 0, out: j.usage && j.usage.output_tokens || 0 }, assistant: { role: "assistant", content: blocks } };
    }
    __name(callAnthropic, "callAnthropic");
    __name2(callAnthropic, "callAnthropic");
    async function callOpenAI(p, st, tools, o) {
      let base = String(p.baseUrl || (p.provider === "ollama" ? "http://localhost:11434" : "https://api.openai.com/v1")).replace(/\/+$/, "");
      if (p.provider === "ollama" && !/\/v1$/.test(base))
        base += "/v1";
      const body = { model: p.model, messages: [...p.system ? [{ role: "system", content: String(p.system) }] : [], ...st.messages] };
      body[p.provider === "openai" ? "max_completion_tokens" : "max_tokens"] = Number(p.maxTokens) || 1024;
      if (tools.length)
        body.tools = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.schema } }));
      const j = await post(`${base}/chat/completions`, p.apiKey ? { authorization: "Bearer " + p.apiKey } : {}, body, o);
      const m = j.choices && j.choices[0] && j.choices[0].message || {};
      const calls = (m.tool_calls || []).map((c) => {
        let args = {};
        try {
          args = JSON.parse(c.function.arguments || "{}");
        } catch {
          args = { _invalid_json: String(c.function.arguments).slice(0, 200) };
        }
        return { id: c.id, name: c.function.name, args };
      });
      return { text: typeof m.content === "string" ? m.content : "", calls, usage: { in: j.usage && j.usage.prompt_tokens || 0, out: j.usage && j.usage.completion_tokens || 0 }, assistant: { role: "assistant", content: m.content === void 0 ? null : m.content, ...m.tool_calls && m.tool_calls.length ? { tool_calls: m.tool_calls } : {} } };
    }
    __name(callOpenAI, "callOpenAI");
    __name2(callOpenAI, "callOpenAI");
    var callModel = /* @__PURE__ */ __name2((p, st, tools, o) => (p.provider === "anthropic" ? callAnthropic : callOpenAI)(p, st, tools, o), "callModel");
    var resultMessages = /* @__PURE__ */ __name2((provider, calls, results) => provider === "anthropic" ? [{ role: "user", content: calls.map((c, i) => ({ type: "tool_result", tool_use_id: c.id, content: results[i].content, ...results[i].isError ? { is_error: true } : {} })) }] : calls.map((c, i) => ({ role: "tool", tool_call_id: c.id, content: results[i].content })), "resultMessages");
    async function search(p, query, count, o) {
      const key = p.searchKey, n = Math.min(10, Math.max(1, Number(count) || 5)), root = /* @__PURE__ */ __name2((d) => String(p.searchUrl || d).replace(/\/+$/, ""), "root");
      let req;
      if (p.searchProvider === "brave")
        req = { url: `${root("https://api.search.brave.com")}/res/v1/web/search?${q({ q: query, count: n })}`, headers: { "x-subscription-token": key, accept: "application/json" } };
      else if (p.searchProvider === "serpapi")
        req = { url: `${root("https://serpapi.com")}/search.json?${q({ engine: "google", q: query, num: n, api_key: key })}`, headers: {} };
      else
        req = { url: `${root("https://api.tavily.com")}/search`, method: "POST", headers: { authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify({ query, max_results: n }) };
      const { res, text } = await guardedFetch(req.url, { method: req.method || "GET", headers: req.headers, body: req.body }, { signal: o.signal, allowPrivate: o.allowPrivate });
      const j = parseBody(res, text);
      if (!res.ok)
        throw bad2(`search API HTTP ${res.status}`);
      const rows = p.searchProvider === "brave" ? j.web && j.web.results || [] : p.searchProvider === "serpapi" ? j.organic_results || [] : j.results || [];
      return rows.slice(0, n).map((r) => ({ title: clip(r.title, 150), url: r.url || r.link, snippet: clip(r.description || r.snippet || r.content || "", 300) }));
    }
    __name(search, "search");
    __name2(search, "search");
    function buildTools(p, ctx, o) {
      const T = /* @__PURE__ */ new Map(), on = new Set(Array.isArray(p.tools) ? p.tools : []);
      const add = /* @__PURE__ */ __name2((name, description, schema, sensitive, run) => T.set(name, { name, description, schema, sensitive, run }), "add");
      if (on.has("http")) {
        const allow = list(p.httpAllow);
        add(
          "http_request",
          `Call an HTTP API. Only URLs under: ${allow.join(", ")}. POST, PUT, PATCH and DELETE need human approval.`,
          { type: "object", properties: { method: { type: "string", enum: ["GET", "POST", "PUT", "PATCH", "DELETE"] }, url: { type: "string" }, body: { description: "JSON body (optional)" } }, required: ["url"] },
          (a) => !/^(GET|HEAD)$/i.test(String(a.method || "GET")),
          async (a) => {
            const method = String(a.method || "GET").toUpperCase(), url = String(a.url || "");
            if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method))
              throw bad2("unsupported method");
            if (!urlAllowed(url, allow))
              throw bad2("this URL is not allowed. Allowed: " + allow.join(", "));
            const headers = { ...p.httpHeaders && typeof p.httpHeaders === "object" ? p.httpHeaders : {} };
            let body;
            if (a.body !== void 0 && method !== "GET") {
              body = typeof a.body === "string" ? a.body : JSON.stringify(a.body);
              if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type"))
                headers["content-type"] = "application/json";
            }
            const { res, text } = await guardedFetch(url, { method, headers, body }, { signal: o.signal, allowPrivate: o.allowPrivate });
            return { status: res.status, body: parseBody(res, text) };
          }
        );
      }
      if (on.has("workflow")) {
        const allowed2 = list(p.workflows), safe = list(p.safeWorkflows);
        add(
          "run_workflow",
          `Run one of these workflows and get its result: ${allowed2.join(", ")}. Workflows not marked safe need human approval.`,
          { type: "object", properties: { workflow: { type: "string", enum: allowed2 }, payload: { type: "object" } }, required: ["workflow"] },
          (a) => !safe.includes(a.workflow),
          async (a) => {
            if (!allowed2.includes(a.workflow))
              throw bad2("this workflow is not allowed");
            return (await o.registry.get("flow.call").run({ workflow: a.workflow, payload: a.payload && typeof a.payload === "object" ? a.payload : {} }, ctx, o)).output;
          }
        );
      }
      if (on.has("db")) {
        const cols = list(p.dbCollections), write = p.dbMode !== "read";
        const rec = /* @__PURE__ */ __name2(() => {
          if (!o.engine || !o.engine.records)
            throw bad2("database tools are not available in this environment");
          return o.engine.records;
        }, "rec");
        const col = /* @__PURE__ */ __name2((a) => {
          const c = String(a.collection || "");
          if (cols.length && !cols.includes(c))
            throw bad2("collection not allowed. Allowed: " + cols.join(", "));
          return c;
        }, "col");
        const C = { type: "string", description: cols.length ? "one of: " + cols.join(", ") : "collection name (letters, digits, - and _)" };
        add("db_find", "Find records in a collection. filter is an object of exact-match fields.", { type: "object", properties: { collection: C, filter: { type: "object" }, limit: { type: "integer" } }, required: ["collection"] }, () => false, async (a) => rec().find(col(a), a.filter, a.limit));
        if (write) {
          add("db_insert", "Add a record (a JSON object) to a collection.", { type: "object", properties: { collection: C, data: { type: "object" } }, required: ["collection", "data"] }, () => false, async (a) => rec().insert(col(a), a.data));
          add("db_update", "Change fields of a record by id.", { type: "object", properties: { collection: C, id: { type: "string" }, patch: { type: "object" } }, required: ["collection", "id", "patch"] }, () => false, async (a) => rec().update(col(a), a.id, a.patch));
          add("db_delete", "Delete a record by id. Needs human approval.", { type: "object", properties: { collection: C, id: { type: "string" } }, required: ["collection", "id"] }, () => true, async (a) => rec().delete(col(a), a.id));
        }
      }
      if (on.has("search"))
        add("web_search", "Search the web. Returns titles, URLs and snippets.", { type: "object", properties: { query: { type: "string" }, count: { type: "integer" } }, required: ["query"] }, () => false, async (a) => search(p, String(a.query || ""), a.count, o));
      return T;
    }
    __name(buildTools, "buildTools");
    __name2(buildTools, "buildTools");
    module.exports = {
      type: "ai.agent",
      defaultTimeoutMs: 18e4,
      validate(p) {
        const e = [], tools = p.tools === void 0 ? [] : p.tools;
        if (!PROVIDERS.includes(p.provider))
          e.push("params.provider must be one of " + PROVIDERS.join(", "));
        if (typeof p.prompt !== "string" || !p.prompt)
          e.push("params.prompt is required");
        if (p.provider && p.provider !== "anthropic" && !p.model)
          e.push("params.model is required");
        if (PROVIDERS.includes(p.provider) && !["ollama", "openai-compatible"].includes(p.provider) && !p.apiKey)
          e.push("params.apiKey is required");
        if (p.provider === "openai-compatible" && !p.baseUrl)
          e.push("params.baseUrl is required for openai-compatible");
        if (!Array.isArray(tools) || tools.some((t) => !TOOLS.includes(t)))
          e.push("params.tools must be a list of: " + TOOLS.join(", "));
        else {
          if (tools.includes("http") && !list(p.httpAllow).length)
            e.push("params.httpAllow (allowed URL prefixes) is required when the http tool is on");
          if (tools.includes("workflow") && !list(p.workflows).length)
            e.push("params.workflows (allowed workflow names) is required when the workflow tool is on");
          if (tools.includes("search") && !(SEARCH.includes(p.searchProvider) && p.searchKey))
            e.push("params.searchProvider (" + SEARCH.join(", ") + ") and params.searchKey are required when the search tool is on");
        }
        if (p.approval !== void 0 && !["sensitive", "always", "never"].includes(p.approval))
          e.push("params.approval must be sensitive, always or never");
        if (p.maxSteps !== void 0 && !(Number.isInteger(Number(p.maxSteps)) && Number(p.maxSteps) >= 1 && Number(p.maxSteps) <= 20))
          e.push("params.maxSteps must be 1 to 20");
        return e;
      },
      async run(p, ctx, o) {
        if (o.engine && o.engine.featureOff && o.engine.featureOff("agent"))
          throw bad2("AI agents are switched off on this server");
        if (!o.resume && o.engine && o.engine.quota)
          o.engine.quota.agent();
        const tools = buildTools(p, ctx, o), defs = [...tools.values()];
        const maxSteps = Math.min(20, Math.max(1, Number(p.maxSteps) || 8)), approval = p.approval || "sensitive";
        const st = o.resume ? o.resume.state : { messages: [{ role: "user", content: String(p.prompt) }], usage: { in: 0, out: 0 }, trace: [], iter: 0, pending: null, text: "" };
        const needsApproval = /* @__PURE__ */ __name2((c) => approval === "always" || approval === "sensitive" && !!tools.get(c.name) && tools.get(c.name).sensitive(c.args || {}), "needsApproval");
        const exec = /* @__PURE__ */ __name2(async (c) => {
          const t = tools.get(c.name);
          if (!t)
            return { content: `Error: unknown tool "${c.name}"`, isError: true };
          try {
            return { content: clip(await t.run(c.args || {}), 8e3), isError: false };
          } catch (e) {
            return { content: "Error: " + clip(String(e && e.message || e), 500), isError: true };
          }
        }, "exec");
        const record = /* @__PURE__ */ __name2((c, r, how) => {
          st.pending.results.push(r);
          st.trace.push({ tool: c.name, args: clip(c.args, 300), result: clip(r.content, 300), ...r.isError ? { error: true } : {}, ...how ? { approval: how } : {} });
          st.pending.idx++;
        }, "record");
        const finish2 = /* @__PURE__ */ __name2((stopReason) => ({ output: { text: st.text, stopReason, steps: st.iter, usage: { inputTokens: st.usage.in, outputTokens: st.usage.out }, toolCalls: st.trace } }), "finish2");
        if (o.resume) {
          const c = st.pending.calls[st.pending.idx], d = o.resume.decision;
          if (d.decision === "approved")
            record(c, await exec(c), "approved");
          else
            record(c, { content: "Rejected by a human reviewer" + (d.comment ? ": " + d.comment : "") + ". Do not try this action again; tell the user it was not done.", isError: true }, "rejected");
        }
        for (; ; ) {
          if (o.signal && o.signal.aborted)
            throw o.signal.reason || new Error("aborted");
          while (st.pending && st.pending.idx < st.pending.calls.length) {
            const c = st.pending.calls[st.pending.idx];
            if (st.pending.idx >= 8) {
              record(c, { content: "Error: skipped, too many tool calls in one turn (max 8)", isError: true });
              continue;
            }
            if (needsApproval(c)) {
              if (!o.engine || !o.engine.store)
                throw bad2("approvals need the server engine");
              const blob = JSON.stringify(st);
              if (blob.length > 4e5)
                throw bad2("the conversation is too large to pause for approval");
              const d = o.engine.store.data;
              d.agent = d.agent || {};
              d.agent[ctx.run.id] = { state: st, at: (/* @__PURE__ */ new Date()).toISOString() };
              o.engine.store.save();
              return { pause: { kind: "approval", title: `Agent wants to run: ${c.name}`, message: `${c.name}
${clip(JSON.stringify(c.args, null, 2), 1500)}`, assignee: "" } };
            }
            record(c, await exec(c));
          }
          if (st.pending) {
            st.messages.push(...resultMessages(p.provider, st.pending.calls, st.pending.results));
            st.pending = null;
          }
          if (st.iter >= maxSteps)
            return finish2("max_steps");
          const r = await callModel(p, st, defs, o);
          st.iter++;
          st.usage.in += r.usage.in;
          st.usage.out += r.usage.out;
          st.messages.push(r.assistant);
          st.text = r.text;
          if (!r.calls.length)
            return finish2("end");
          st.pending = { calls: r.calls, idx: 0, results: [] };
        }
      }
    };
  }
});
var require_connectors = __commonJS({
  "src/connectors/index.js"(exports, module) {
    "use strict";
    var core = require_core();
    var list = [...core, ...require_data(), ...require_services(), require_http(), require_slack(), require_smtp(), require_agent()];
    function createRegistry(extra = []) {
      const m = /* @__PURE__ */ new Map();
      for (const c of [...list, ...extra])
        m.set(c.type, c);
      return m;
    }
    __name(createRegistry, "createRegistry");
    __name2(createRegistry, "createRegistry");
    module.exports = { createRegistry };
  }
});
var require_store = __commonJS({
  "src/store.js"(exports, module) {
    "use strict";
    var fs = require_empty();
    var path = require_empty();
    var Store = /* @__PURE__ */ __name2(class {
      constructor(file) {
        this.file = file || null;
        this.data = { workflows: {}, runs: [] };
        this.timer = null;
        if (this.file && fs.existsSync(this.file))
          this.data = JSON.parse(fs.readFileSync(this.file, "utf8"));
      }
      save() {
        if (!this.file || this.timer)
          return;
        this.timer = setTimeout(() => {
          this.timer = null;
          this.flush();
        }, 50);
        if (this.timer.unref)
          this.timer.unref();
      }
      flush() {
        if (!this.file)
          return;
        if (this.timer) {
          clearTimeout(this.timer);
          this.timer = null;
        }
        fs.mkdirSync(path.dirname(this.file), { recursive: true });
        const tmp = this.file + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify(this.data));
        fs.renameSync(tmp, this.file);
      }
    }, "Store");
    module.exports = { Store };
  }
});
var require_engine = __commonJS({
  "src/engine.js"(exports, module) {
    "use strict";
    var { diffGraphs } = require_diff();
    var crypto2 = require_crypto();
    var { validateGraph } = require_graph();
    var { execute } = require_executor();
    var { createRegistry } = require_connectors();
    var { Store } = require_store();
    var MAX_RUNS2 = 1e3;
    var Engine2 = /* @__PURE__ */ __name2(class {
      constructor(opts = {}) {
        this.store = opts.store || new Store(opts.file);
        this.registry = opts.registry || createRegistry();
        this.secrets = opts.secrets || {};
        this.smtp = opts.smtp;
        this.retentionDays = opts.retentionDays > 0 ? Number(opts.retentionDays) : 0;
        this.lastPurge = 0;
        this.sleep = opts.sleep;
        this.allowPrivate = !!opts.allowPrivate;
        this.maxConcurrent = opts.maxConcurrent || 10;
        this.active = 0;
        this.waiting = [];
        this.pending = /* @__PURE__ */ new Set();
        this.store.data.audit = this.store.data.audit || [];
        if (!opts.keepInFlight) {
          for (const r of this.store.data.runs)
            if (r.status === "running" || r.status === "queued") {
              r.status = "interrupted";
              r.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
            }
        }
        this.store.save();
        if (opts.autoResume)
          setImmediate(() => {
            for (const r of this.store.data.runs.filter((x) => x.status === "interrupted" && !x.resumedBy)) {
              try {
                r.resumedBy = this.resumeRun(r.id).run.id;
              } catch {
              }
            }
          });
      }
      validate(graph) {
        return validateGraph(graph, this.registry);
      }
      /** Append-only record of who changed or decided what. `actor` is a label the caller supplies, not a verified identity. */
      audit(action, target, detail = {}, actor = "api") {
        const a = this.store.data.audit || (this.store.data.audit = []);
        a.unshift({ id: crypto2.randomBytes(5).toString("hex"), at: (/* @__PURE__ */ new Date()).toISOString(), actor: String(actor).slice(0, 80), action, target, detail });
        if (a.length > 2e3)
          a.length = 2e3;
        this.store.save();
      }
      listAudit({ action, target, limit = 100 } = {}) {
        return (this.store.data.audit || []).filter((e) => (!action || e.action === action || e.action.startsWith(action + ".")) && (!target || e.target === target)).slice(0, Math.min(limit, 500));
      }
      createWorkflow({ name, graph, active = false }, actor) {
        if (!name || typeof name !== "string")
          throw httpError(400, "name is required");
        if (this.quota)
          this.quota.workflow(Object.values(this.store.data.workflows).filter((w) => !w.archived).length);
        const errors = this.validate(graph);
        if (errors.length)
          throw httpError(400, "invalid graph", errors);
        const id = crypto2.randomBytes(6).toString("hex");
        const wf = { id, name, active: !!active, version: 1, versions: [{ v: 1, graph, createdAt: (/* @__PURE__ */ new Date()).toISOString() }], createdAt: (/* @__PURE__ */ new Date()).toISOString() };
        this.store.data.workflows[id] = wf;
        this.store.save();
        this.audit("workflow.created", id, { name, nodes: graph.nodes.length }, actor);
        return this.view(wf);
      }
      updateWorkflow(id, { name, graph, alert: alert2, tags }, actor) {
        const wf = this.mustGet(id);
        const changed = [];
        if (graph !== void 0) {
          const errors = this.validate(graph);
          if (errors.length)
            throw httpError(400, "invalid graph", errors);
          wf.version += 1;
          wf.versions.push({ v: wf.version, graph, createdAt: (/* @__PURE__ */ new Date()).toISOString() });
          changed.push(`graph v${wf.version}`);
        }
        if (name) {
          wf.name = name;
          changed.push("name");
        }
        if (alert2 !== void 0) {
          if (alert2 === null)
            delete wf.alert;
          else {
            const errs = this.validateAlert(alert2);
            if (errs.length)
              throw httpError(400, "invalid alert", errs);
            wf.alert = alert2;
          }
          changed.push("alert");
        }
        if (tags !== void 0) {
          if (!Array.isArray(tags) || tags.length > 20 || tags.some((t) => typeof t !== "string" || !t.trim() || t.length > 30))
            throw httpError(400, "tags must be up to 20 short non-empty strings");
          wf.tags = [...new Set(tags.map((t) => t.trim().toLowerCase()))];
          changed.push("tags");
        }
        this.store.save();
        this.audit("workflow.updated", id, { changed }, actor);
        return this.view(wf);
      }
      setActive(id, active, actor) {
        const wf = this.mustGet(id);
        if (active && wf.archived)
          throw httpError(409, "workflow is archived, restore it first");
        wf.active = !!active;
        this.store.save();
        this.audit(active ? "workflow.activated" : "workflow.deactivated", id, { name: wf.name }, actor);
        return this.view(wf);
      }
      /** Archive switches the workflow off and hides it from the default list. Nothing is deleted. */
      setArchived(id, archived, actor) {
        const wf = this.mustGet(id);
        wf.archived = !!archived;
        if (wf.archived)
          wf.active = false;
        this.store.save();
        this.audit(wf.archived ? "workflow.archived" : "workflow.unarchived", id, { name: wf.name }, actor);
        return this.view(wf);
      }
      deleteWorkflow(id, actor) {
        const wf = this.mustGet(id);
        delete this.store.data.workflows[id];
        this.store.save();
        this.audit("workflow.deleted", id, { name: wf.name }, actor);
      }
      validateAlert(a) {
        const e = [];
        if (!a || typeof a !== "object" || !a.node || typeof a.node.type !== "string")
          return ["alert.node must be { type, params }"];
        const c = this.registry.get(a.node.type);
        if (!c || a.node.type.startsWith("trigger.") || a.node.type === "logic.foreach" || a.node.type === "review.approval")
          e.push(`alert.node.type "${a.node.type}" cannot send an alert`);
        else if (c.validate)
          for (const x of c.validate(a.node.params || {}, this.registry))
            e.push(`alert.node: ${x}`);
        if (a.cooldownMinutes !== void 0 && !(a.cooldownMinutes >= 0 && a.cooldownMinutes <= 1440))
          e.push("alert.cooldownMinutes must be 0-1440");
        return e;
      }
      /** Sends the workflow's failure alert (if set), at most once per cooldown (default 10 min). Never throws. */
      async fireAlert(run) {
        const wf = this.store.data.workflows[run.workflowId];
        if (!wf || !wf.alert || run.status !== "failed")
          return;
        const cool = (wf.alert.cooldownMinutes ?? 10) * 6e4, now = Date.now();
        if (wf.alertState && now - wf.alertState.at < cool) {
          wf.alertState.suppressed = (wf.alertState.suppressed || 0) + 1;
          run.alert = { sent: false, reason: "cooldown" };
          return;
        }
        const failedStep = run.steps.find((x) => x.status === "failed");
        const ctx = { workflow: { id: wf.id, name: wf.name }, run: { id: run.id, status: run.status, error: run.error || "", failedNode: failedStep ? failedStep.nodeId : "", suppressed: wf.alertState ? wf.alertState.suppressed || 0 : 0 }, secrets: this.secrets };
        try {
          const { render: render2 } = require_template();
          const params = render2(wf.alert.node.params || {}, ctx);
          const conn = this.registry.get(wf.alert.node.type);
          let err2;
          for (let i = 0; i < 3; i++) {
            try {
              await conn.run(params, ctx, { allowPrivate: this.allowPrivate, sleep: this.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))), registry: this.registry });
              err2 = null;
              break;
            } catch (e) {
              err2 = e;
              if (e.retryable === false)
                break;
              await (this.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))))(500 * (i + 1));
            }
          }
          if (err2)
            throw err2;
          wf.alertState = { at: now, suppressed: 0 };
          run.alert = { sent: true };
          this.audit("alert.sent", wf.id, { runId: run.id, via: wf.alert.node.type }, "engine");
        } catch (e) {
          let msg = String(e.message || e);
          for (const v of Object.values(this.secrets))
            if (typeof v === "string" && v.length >= 4)
              msg = msg.split(v).join("***");
          run.alert = { sent: false, error: msg };
          this.audit("alert.failed", wf.id, { runId: run.id, error: msg }, "engine");
        }
      }
      mustGet(id) {
        const wf = this.store.data.workflows[id];
        if (!wf)
          throw httpError(404, "workflow not found");
        return wf;
      }
      getWorkflow(id, full = true) {
        return this.view(this.mustGet(id), full);
      }
      /** List view adds the newest real (non-dry) run and the number of failed runs in the last 24 hours. */
      listWorkflows() {
        const last = {};
        const failed = {};
        const since = Date.now() - 864e5;
        for (const r of this.store.data.runs) {
          if (r.dryRun)
            continue;
          if (!last[r.workflowId])
            last[r.workflowId] = { id: r.id, status: r.status, at: r.finishedAt || r.startedAt || null };
          if ((r.status === "failed" || r.status === "interrupted") && Date.parse(r.startedAt || r.finishedAt || 0) >= since)
            failed[r.workflowId] = (failed[r.workflowId] || 0) + 1;
        }
        return Object.values(this.store.data.workflows).map((w) => ({ ...this.view(w, false), lastRun: last[w.id] || null, failed24h: failed[w.id] || 0 }));
      }
      view(wf, full = true) {
        const cur = wf.versions[wf.versions.length - 1];
        const o = { id: wf.id, name: wf.name, active: wf.active, version: wf.version, createdAt: wf.createdAt, nodes: cur.graph.nodes.length, nodeTypes: [...new Set(cur.graph.nodes.map((n) => n.type))], tags: wf.tags || [], archived: !!wf.archived };
        if (full) {
          if (wf.alert)
            o.alert = wf.alert;
          o.graph = cur.graph;
          o.versions = wf.versions.map((v) => ({ v: v.v, createdAt: v.createdAt }));
        }
        return o;
      }
      /** A copy is always inactive, so it cannot fire webhooks or cron by surprise. Tags and alert settings come along. */
      duplicateWorkflow(id, actor) {
        const wf = this.mustGet(id);
        const cur = wf.versions[wf.versions.length - 1];
        const names = new Set(Object.values(this.store.data.workflows).map((w) => w.name));
        let name = `${wf.name} (copy)`;
        for (let i = 2; names.has(name); i++)
          name = `${wf.name} (copy ${i})`;
        const out = this.createWorkflow({ name, graph: JSON.parse(JSON.stringify(cur.graph)), active: false }, actor);
        const upd = {};
        if (wf.alert)
          upd.alert = JSON.parse(JSON.stringify(wf.alert));
        if (wf.tags && wf.tags.length)
          upd.tags = [...wf.tags];
        return Object.keys(upd).length ? this.updateWorkflow(out.id, upd, actor) : out;
      }
      getVersion(id, v) {
        const wf = this.mustGet(id);
        const x = wf.versions.find((y) => y.v === Number(v));
        if (!x)
          throw httpError(404, "version not found");
        return x;
      }
      diffVersions(id, from, to) {
        const wf = this.mustGet(id);
        const a = this.getVersion(id, from), b = this.getVersion(id, to === void 0 || to === "" ? wf.version : to);
        return { from: a.v, to: b.v, ...diffGraphs(a.graph, b.graph) };
      }
      /** Restoring never rewrites history: the old graph becomes a new version. */
      restoreVersion(id, v, actor) {
        const old = this.getVersion(id, v);
        const out = this.updateWorkflow(id, { graph: JSON.parse(JSON.stringify(old.graph)) }, actor);
        this.audit("workflow.restored", id, { from: old.v, to: out.version }, actor);
        return out;
      }
      currentGraph(wf, version) {
        const v = version ? wf.versions.find((x) => x.v === version) : wf.versions[wf.versions.length - 1];
        if (!v)
          throw httpError(404, "version not found");
        return v;
      }
      /** Starts a run. Returns { run, done } where done resolves when the run finishes. */
      startRun(workflowId, { triggerNodeId, payload = {}, source = "manual", version, prior = null, resumedFrom, dryRun = false, depth = 0, noSlot = false, agentResume = null } = {}) {
        if (this.quota && !dryRun && ["manual", "webhook", "cron"].includes(source))
          this.quota.run();
        const wf = this.mustGet(workflowId);
        const v = this.currentGraph(wf, version);
        const trig = triggerNodeId ? v.graph.nodes.find((n) => n.id === triggerNodeId) : v.graph.nodes.find((n) => n.type.startsWith("trigger."));
        if (!trig || !trig.type.startsWith("trigger."))
          throw httpError(400, "trigger node not found");
        const run = { id: crypto2.randomUUID(), workflowId, workflowName: wf.name, version: v.v, status: "queued", source, ...resumedFrom ? { resumedFrom } : {}, trigger: { nodeId: trig.id, type: trig.type, payload }, startedAt: (/* @__PURE__ */ new Date()).toISOString(), steps: [] };
        this.store.data.runs.unshift(run);
        if (this.retentionDays && Date.now() - this.lastPurge > 36e5) {
          this.lastPurge = Date.now();
          try {
            this.purgeRuns({ olderThanDays: this.retentionDays }, "retention");
          } catch {
          }
        }
        if (this.store.data.runs.length > MAX_RUNS2)
          this.store.data.runs.length = MAX_RUNS2;
        const done = (noSlot ? Promise.resolve() : this.slot()).then(async () => {
          try {
            run.startedAt = (/* @__PURE__ */ new Date()).toISOString();
            await execute({ run, graph: v.graph, startNodeId: trig.id, registry: this.registry, dryRun, engine: this, depth, secrets: this.secrets, smtp: this.smtp, sleep: this.sleep, allowPrivate: this.allowPrivate, prior, agentResume, onUpdate: /* @__PURE__ */ __name(() => this.store.save(), "onUpdate") });
          } catch (e) {
            run.status = "failed";
            run.error = String(e.message);
            run.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
          }
          try {
            if (!run.dryRun)
              await this.fireAlert(run);
          } catch {
          } finally {
            if (!noSlot)
              this.release();
            this.store.save();
          }
          return run;
        });
        this.pending.add(done);
        done.finally(() => this.pending.delete(done));
        this.store.save();
        return { run, done };
      }
      /**
       * Continues a failed or interrupted run as a new run: steps that finished ok are reused (not run again), everything else runs.
       * Same workflow version and trigger payload. `fromStart: true` re-runs everything instead (a replay).
       * A step that was in flight when the process died may already have had its effect (an email sent); it runs again (at-least-once).
       */
      resumeRun(runId, { fromStart = false } = {}, actor) {
        const old = this.getRun(runId);
        if (!["failed", "interrupted"].includes(old.status) && !fromStart)
          throw httpError(409, `run is ${old.status}; only failed or interrupted runs can be resumed`);
        if (!this.store.data.workflows[old.workflowId])
          throw httpError(404, "workflow no longer exists");
        const prior = /* @__PURE__ */ new Map();
        if (!fromStart) {
          for (const st of old.steps)
            if (st.status === "ok")
              prior.set(st.nodeId, { output: st.output, port: st.port });
        }
        const started = this.startRun(old.workflowId, { triggerNodeId: old.trigger.nodeId, payload: old.trigger.payload, source: fromStart ? "replay" : "resume", version: old.version, prior: fromStart ? null : prior, resumedFrom: old.id, dryRun: !!old.dryRun });
        this.audit(fromStart ? "run.replayed" : "run.resumed", old.workflowId, { from: old.id, to: started.run.id }, actor);
        return started;
      }
      /** Approve or reject a run that is waiting at a review.approval node. Continues it as a new run on the chosen port. */
      decide(runId, { decision, comment = "", by = "" } = {}, actor) {
        const old = this.getRun(runId);
        if (old.status !== "waiting" || !old.waiting)
          throw httpError(409, `run is ${old.status}; only waiting runs can be decided`);
        if (old.waiting.kind === "webhook")
          throw httpError(409, "this run is waiting for an event (POST /hooks/resume/<token>), not for a decision");
        if (!["approved", "rejected"].includes(decision))
          throw httpError(400, "decision must be approved or rejected");
        if (!this.store.data.workflows[old.workflowId])
          throw httpError(404, "workflow no longer exists");
        const prior = /* @__PURE__ */ new Map();
        for (const st of old.steps)
          if (st.status === "ok")
            prior.set(st.nodeId, { output: st.output, port: st.port });
        const out = { decision, comment: String(comment).slice(0, 2e3), by: String(by || actor || "").slice(0, 80), decidedAt: (/* @__PURE__ */ new Date()).toISOString(), title: old.waiting.title };
        const agent = this.store.data.agent && this.store.data.agent[old.id];
        if (!agent)
          prior.set(old.waiting.nodeId, { output: out, port: decision });
        const started = this.startRun(old.workflowId, { triggerNodeId: old.trigger.nodeId, payload: old.trigger.payload, source: "decision", version: old.version, prior, resumedFrom: old.id, ...agent ? { agentResume: { nodeId: old.waiting.nodeId, state: agent.state, decision: out } } : {} });
        if (agent)
          delete this.store.data.agent[old.id];
        old.status = "resolved";
        old.resolvedBy = started.run.id;
        old.decision = out;
        old.finishedAt = out.decidedAt;
        this.store.save();
        this.audit(`review.${decision}`, old.workflowId, { run: old.id, next: started.run.id, title: old.waiting.title, comment: out.comment }, out.by || actor);
        return started;
      }
      /** Continue a run that waits at a wait.webhook node. Called by the public endpoint /hooks/resume/<token>. */
      resumeEvent(token2, { body = null, query = {}, method = "POST" } = {}) {
        const old = typeof token2 === "string" && token2.length >= 32 ? this.store.data.runs.find((r) => r.status === "waiting" && r.waiting && r.waiting.kind === "webhook" && r.waiting.token === token2) : null;
        if (!old)
          throw httpError(404, "no run is waiting for this token (it may already have been used)");
        if (old.waiting.expiresAt && Date.parse(old.waiting.expiresAt) < Date.now()) {
          old.status = "failed";
          old.error = "timed out waiting for an event";
          old.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
          delete old.waiting;
          this.store.save();
          this.audit("event.expired", old.workflowId, { run: old.id }, "engine");
          throw httpError(410, "this wait has expired");
        }
        if (!this.store.data.workflows[old.workflowId])
          throw httpError(404, "workflow no longer exists");
        const prior = /* @__PURE__ */ new Map();
        for (const st of old.steps)
          if (st.status === "ok")
            prior.set(st.nodeId, { output: st.output, port: st.port });
        const out = { body, query, method, receivedAt: (/* @__PURE__ */ new Date()).toISOString() };
        prior.set(old.waiting.nodeId, { output: out, port: "main" });
        const started = this.startRun(old.workflowId, { triggerNodeId: old.trigger.nodeId, payload: old.trigger.payload, source: "event", version: old.version, prior, resumedFrom: old.id, dryRun: !!old.dryRun });
        old.status = "resolved";
        old.resolvedBy = started.run.id;
        old.finishedAt = out.receivedAt;
        delete old.waiting.token;
        this.store.save();
        this.audit("event.received", old.workflowId, { run: old.id, next: started.run.id }, "webhook");
        return started;
      }
      /** Give up on a waiting run (approval or event) without continuing it. */
      cancelWaiting(runId, actor) {
        const old = this.getRun(runId);
        if (old.status !== "waiting")
          throw httpError(409, `run is ${old.status}; only waiting runs can be cancelled`);
        if (this.store.data.agent)
          delete this.store.data.agent[old.id];
        old.status = "canceled";
        old.cancelled = true;
        old.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
        if (old.waiting)
          delete old.waiting.token;
        this.store.save();
        this.audit("run.cancelled", old.workflowId, { run: old.id }, actor);
        return old;
      }
      listApprovals() {
        return this.store.data.runs.filter((r) => r.status === "waiting" && r.waiting).map((r) => ({ runId: r.id, workflowId: r.workflowId, workflowName: r.workflowName, ...r.waiting }));
      }
      /** Dashboard numbers over the last `days` days (runs kept in the store only: the newest 1000). */
      stats({ days = 7, workflowId } = {}) {
        const since = Date.now() - days * 864e5;
        const runs = this.store.data.runs.filter((r) => !r.dryRun && Date.parse(r.startedAt) >= since && (!workflowId || r.workflowId === workflowId));
        const done = runs.filter((r) => r.status === "succeeded" || r.status === "failed");
        const count = /* @__PURE__ */ __name2((st) => runs.filter((r) => r.status === st).length, "count");
        const avg = /* @__PURE__ */ __name2((a) => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null, "avg");
        const durs = done.map((r) => r.durationMs).filter((x) => typeof x === "number").sort((a, b) => a - b);
        const byWf = {};
        for (const r of runs) {
          const w = byWf[r.workflowId] || (byWf[r.workflowId] = { id: r.workflowId, name: r.workflowName, runs: 0, failed: 0, ms: [], lastAt: r.startedAt, lastStatus: r.status });
          w.runs++;
          if (r.status === "failed")
            w.failed++;
          if (typeof r.durationMs === "number")
            w.ms.push(r.durationMs);
        }
        const perDay = {};
        for (let i = days - 1; i >= 0; i--)
          perDay[new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)] = { runs: 0, failed: 0 };
        for (const r of runs) {
          const d = perDay[r.startedAt.slice(0, 10)];
          if (d) {
            d.runs++;
            if (r.status === "failed")
              d.failed++;
          }
        }
        return {
          days,
          totals: { runs: runs.length, succeeded: count("succeeded"), failed: count("failed"), waiting: count("waiting"), interrupted: count("interrupted"), successRate: done.length ? Math.round(100 * count("succeeded") / done.length) : null },
          avgDurationMs: avg(durs),
          p95DurationMs: durs.length ? durs[Math.min(durs.length - 1, Math.ceil(durs.length * 0.95) - 1)] : null,
          byWorkflow: Object.values(byWf).map((w) => ({ id: w.id, name: w.name, runs: w.runs, failed: w.failed, successRate: Math.round(100 * (1 - w.failed / w.runs)), avgDurationMs: avg(w.ms), lastAt: w.lastAt, lastStatus: w.lastStatus })).sort((a, b) => b.failed - a.failed || b.runs - a.runs),
          perDay: Object.entries(perDay).map(([day, v]) => ({ day, ...v })),
          recentFailures: runs.filter((r) => r.status === "failed").slice(0, 10).map((r) => ({ id: r.id, workflowId: r.workflowId, workflowName: r.workflowName, at: r.startedAt, error: r.error })),
          pendingApprovals: this.listApprovals().length,
          alertsFailed: (this.store.data.audit || []).filter((a) => a.action === "alert.failed" && Date.parse(a.at) >= since).length
        };
      }
      slot() {
        if (this.active < this.maxConcurrent) {
          this.active++;
          return Promise.resolve();
        }
        return new Promise((r) => this.waiting.push(r));
      }
      release() {
        const n = this.waiting.shift();
        if (n)
          n();
        else
          this.active--;
      }
      async idle() {
        while (this.pending.size)
          await Promise.allSettled([...this.pending]);
      }
      getRun(id) {
        const r = this.store.data.runs.find((x) => x.id === id);
        if (!r)
          throw httpError(404, "run not found");
        return r;
      }
      /** Delete finished runs older than N days (running and waiting runs are never deleted). Returns how many went. */
      purgeRuns({ olderThanDays, status } = {}, actor = "engine") {
        const days = Number(olderThanDays);
        if (!(days >= 0 && days <= 3650))
          throw httpError(400, "olderThanDays must be a number from 0 to 3650");
        const cutoff = Date.now() - days * 864e5, keep = /* @__PURE__ */ new Set(["running", "queued", "waiting"]);
        const before = this.store.data.runs.length;
        this.store.data.runs = this.store.data.runs.filter((r) => keep.has(r.status) || Date.parse(r.startedAt) >= cutoff || status && r.status !== status);
        const removed = before - this.store.data.runs.length;
        if (removed) {
          this.store.save();
          this.audit("runs.purged", "-", { olderThanDays: days, ...status ? { status } : {}, removed }, actor);
        }
        return { removed };
      }
      /** Run history as CSV text (one row per run), same filters as listRuns. */
      runsCsv(filters = {}) {
        const q = /* @__PURE__ */ __name2((v) => {
          const t = v === void 0 || v === null ? "" : String(v);
          return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? '"' + (/^[=+\-@]/.test(t) ? "'" : "") + t.replace(/"/g, '""') + '"' : t;
        }, "q");
        const rows = this.listRuns({ ...filters, limit: 200 });
        const head = ["run_id", "workflow", "status", "source", "started_at", "finished_at", "duration_ms", "steps", "error", "alert"];
        return { count: rows.length, csv: [head.join(","), ...rows.map((r) => [r.id, r.workflowName, r.status, r.source, r.startedAt, r.finishedAt, r.durationMs, r.steps, r.error, r.alert ? r.alert.sent ? "sent" : r.alert.reason || "failed" : ""].map(q).join(","))].join("\n") + "\n" };
      }
      listRuns({ workflowId, status, source, q, since, limit = 50 } = {}) {
        const needle = q ? String(q).toLowerCase() : "";
        return this.store.data.runs.filter((r) => (!workflowId || r.workflowId === workflowId) && (!status || r.status === status) && (!source || r.source === source) && (!since || r.startedAt >= since) && (!needle || String(r.workflowName || "").toLowerCase().includes(needle) || String(r.error || "").toLowerCase().includes(needle) || r.id.startsWith(needle))).slice(0, Math.min(limit, 200)).map((r) => ({ id: r.id, workflowId: r.workflowId, workflowName: r.workflowName, version: r.version, status: r.status, source: r.source, ...r.dryRun ? { dryRun: true } : {}, startedAt: r.startedAt, finishedAt: r.finishedAt, durationMs: r.durationMs, steps: r.steps.length, error: r.error, ...r.alert ? { alert: r.alert } : {}, ...r.resumedFrom ? { resumedFrom: r.resumedFrom } : {} }));
      }
    }, "Engine2");
    function httpError(status, message, details) {
      const e = new Error(message);
      e.status = status;
      e.details = details;
      return e;
    }
    __name(httpError, "httpError");
    __name2(httpError, "httpError");
    module.exports = { Engine: Engine2, httpError };
  }
});
var require_scheduler = __commonJS({
  "src/scheduler.js"(exports, module) {
    "use strict";
    var cron = require_cron();
    var Scheduler2 = /* @__PURE__ */ __name2(class {
      constructor(engine, opts = {}) {
        this.engine = engine;
        this.fired = /* @__PURE__ */ new Set();
        this.timer = null;
        this.log = opts.log || (() => {
        });
      }
      /** Fires every active cron trigger whose expression matches the minute of `date`. Returns started run ids. */
      tick(date = /* @__PURE__ */ new Date()) {
        const minute = Math.floor(date.getTime() / 6e4);
        const ids = [];
        for (const wf of Object.values(this.engine.store.data.workflows)) {
          if (!wf.active)
            continue;
          const g = wf.versions[wf.versions.length - 1].graph;
          for (const n of g.nodes) {
            if (n.type !== "trigger.cron")
              continue;
            const key = `${wf.id}:${n.id}:${minute}`;
            if (this.fired.has(key))
              continue;
            let parsed;
            try {
              parsed = cron.parse(n.params.cron);
            } catch {
              continue;
            }
            if (!cron.matches(parsed, date, n.params.tz))
              continue;
            this.fired.add(key);
            let run;
            try {
              ({ run } = this.engine.startRun(wf.id, { triggerNodeId: n.id, source: "cron", payload: { scheduledFor: new Date(minute * 6e4).toISOString(), cron: n.params.cron } }));
            } catch (e) {
              this.log(`cron skipped ${wf.name}: ${e.message}`);
              continue;
            }
            ids.push(run.id);
            this.log(`cron fired ${wf.name} (${n.id})`);
          }
        }
        if (this.fired.size > 5e3)
          this.fired = new Set([...this.fired].slice(-1e3));
        return ids;
      }
      start() {
        let last = Math.floor(Date.now() / 6e4);
        this.timer = setInterval(() => {
          const m = Math.floor(Date.now() / 6e4);
          if (m !== last) {
            last = m;
            this.tick(/* @__PURE__ */ new Date());
          }
        }, 1e3);
        if (this.timer.unref)
          this.timer.unref();
      }
      stop() {
        clearInterval(this.timer);
      }
    }, "Scheduler2");
    module.exports = { Scheduler: Scheduler2 };
  }
});
var require_templates = __commonJS({
  "src/templates.js"(exports, module) {
    "use strict";
    var T = /* @__PURE__ */ __name2((id, x = 20, y = 20) => ({ id, type: "trigger.manual", ui: { x, y } }), "T");
    var N = /* @__PURE__ */ __name2((id, type, params, x, y, extra = {}) => ({ id, type, params, ui: { x, y }, ...extra }), "N");
    var E = /* @__PURE__ */ __name2((from, to, port) => ({ from, to, ...port ? { port } : {} }), "E");
    var TEMPLATES = [
      {
        id: "webhook-to-slack",
        name: "Webhook to Slack",
        category: "Messaging",
        needs: ["SLACK_URL"],
        runnable: false,
        description: "Post a Slack message whenever a webhook is called.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/notify" }, 20, 20), N("slack", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "New event: {{trigger.body.message}}" }, 230, 20, { retry: { max: 2, backoffMs: 500 } })], edges: [E("hook", "slack")] }
      },
      {
        id: "lead-router",
        name: "Lead router (hot or cold)",
        category: "Sales",
        needs: [],
        runnable: true,
        payload: { name: "Mona", amount: 1500 },
        description: "A webhook gets a lead. Big deals are marked hot, others cold. Add a Slack or email node after each branch.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/lead" }, 20, 40), N("check", "logic.if", { left: "{{trigger.body.amount}}", op: "gte", right: 1e3 }, 220, 40), N("hot", "logic.set", { values: { label: "hot", name: "{{trigger.body.name}}" } }, 430, 0), N("cold", "logic.set", { values: { label: "cold", name: "{{trigger.body.name}}" } }, 430, 90)], edges: [E("hook", "check"), E("check", "hot", "true"), E("check", "cold", "false")] }
      },
      {
        id: "approval-gate",
        name: "Approval gate",
        category: "Review",
        needs: [],
        runnable: true,
        payload: { what: "New supplier", amount: 5e3 },
        description: "Pause until a person approves or rejects, then take the matching branch.",
        graph: { nodes: [T("start", 20, 40), N("ask", "review.approval", { title: "Approve {{trigger.what}}?", message: "Amount: {{trigger.amount}}", assignee: "" }, 200, 40), N("yes", "logic.set", { values: { result: "approved by {{nodes.ask.output.by}}" } }, 420, 0), N("no", "logic.set", { values: { result: "rejected" } }, 420, 90)], edges: [E("start", "ask"), E("ask", "yes", "approved"), E("ask", "no", "rejected")] }
      },
      {
        id: "uptime-monitor",
        name: "Website uptime monitor",
        category: "Monitoring",
        needs: [],
        runnable: false,
        description: "Every 5 minutes, check a URL. If it fails or is not 200, send a push notification (ntfy).",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "*/5 * * * *" }, 20, 40), N("ping", "http.request", { method: "GET", url: "https://example.com/" }, 200, 40, { continueOnFail: true }), N("ok", "logic.if", { left: "{{nodes.ping.output.status}}", op: "eq", right: 200 }, 400, 20), N("alert", "ntfy.push", { topic: "my-sentrix-alerts", message: "Site check failed" }, 600, 60)], edges: [E("tick", "ping"), E("ping", "ok"), E("ping", "alert", "error"), E("ok", "alert", "false")] }
      },
      {
        id: "daily-digest",
        name: "Daily digest to Telegram",
        category: "Messaging",
        needs: ["TELEGRAM_TOKEN"],
        runnable: false,
        description: "Every morning at 9, read an RSS feed and send the top items to a Telegram chat.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 9 * * *" }, 20, 40), N("feed", "rss.read", { url: "https://hnrss.org/frontpage", max: 5 }, 200, 40), N("each", "logic.foreach", { items: "{{nodes.feed.output.items}}", do: { type: "telegram.send", params: { token: "{{secrets.TELEGRAM_TOKEN}}", chatId: "CHAT_ID", text: "{{item.title}} {{item.link}}" } } }, 400, 40)], edges: [E("tick", "feed"), E("feed", "each")] }
      },
      {
        id: "whatsapp-welcome",
        name: "WhatsApp welcome message",
        category: "Messaging",
        needs: ["WHATSAPP_TOKEN"],
        runnable: false,
        description: "When a form posts a new customer, send a WhatsApp message (Meta WhatsApp Cloud API).",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/new-customer" }, 20, 40), N("wa", "whatsapp.cloud", { token: "{{secrets.WHATSAPP_TOKEN}}", phoneNumberId: "PHONE_NUMBER_ID", to: "{{trigger.body.phone}}", text: "Welcome {{trigger.body.name}}!" }, 230, 40, { retry: { max: 2, backoffMs: 1e3 } })], edges: [E("hook", "wa")] }
      },
      {
        id: "clean-and-total",
        name: "Filter, sort and total a list",
        category: "Data",
        needs: [],
        runnable: true,
        payload: { orders: [{ id: 1, total: 40 }, { id: 2, total: 250 }, { id: 3, total: 120 }] },
        description: "Keep orders of 100 or more, sort them high to low, and add them up.",
        graph: { nodes: [T("start", 20, 40), N("big", "data.filter", { items: "{{trigger.orders}}", condition: { left: "{{item.total}}", op: "gte", right: 100 } }, 190, 40), N("sorted", "data.sort", { items: "{{nodes.big.output.items}}", by: "total", order: "desc" }, 380, 40), N("sum", "data.aggregate", { items: "{{nodes.sorted.output.items}}", field: "total" }, 570, 40)], edges: [E("start", "big"), E("big", "sorted"), E("sorted", "sum")] }
      },
      {
        id: "email-each",
        name: "Email each person in a list",
        category: "Email",
        needs: ["SMTP settings"],
        runnable: false,
        description: "Send one personalised email per item in a list (needs SMTP settings on the server).",
        graph: { nodes: [T("start", 20, 40), N("each", "logic.foreach", { items: "{{trigger.people}}", do: { type: "email.smtp", params: { to: "{{item.email}}", subject: "Hello {{item.name}}", text: "Hi {{item.name}}, thanks for joining." }, retry: { max: 2, backoffMs: 500 } } }, 220, 40)], edges: [E("start", "each")] }
      },
      {
        id: "scheduled-email-report",
        name: "Scheduled email report",
        category: "Email",
        needs: ["SMTP settings"],
        runnable: false,
        description: "Every weekday at 8, fetch a JSON list from a URL, turn it into an HTML table and email it (needs SMTP settings on the server).",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 8 * * 1-5" }, 20, 40), N("fetch", "http.request", { method: "GET", url: "https://example.com/report.json" }, 190, 40, { retry: { max: 2, backoffMs: 1e3 } }), N("table", "data.htmlTable", { items: "{{nodes.fetch.output.body}}", columns: "", title: "Daily report" }, 390, 40), N("mail", "email.smtp", { to: "you@example.com", subject: "Daily report ({{nodes.table.output.rows}} rows)", text: "{{nodes.table.output.text}}", html: "{{nodes.table.output.html}}" }, 590, 40)], edges: [E("tick", "fetch"), E("fetch", "table"), E("table", "mail")] }
      },
      {
        id: "github-issue",
        name: "Webhook to GitHub issue",
        category: "Apps",
        needs: ["GITHUB_TOKEN"],
        runnable: false,
        description: "Turn a posted bug report into a GitHub issue.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/bug" }, 20, 40), N("issue", "github.createIssue", { token: "{{secrets.GITHUB_TOKEN}}", repo: "owner/name", title: "{{trigger.body.title}}", body: "{{trigger.body.details}}" }, 230, 40)], edges: [E("hook", "issue")] }
      },
      // ---- AI
      {
        id: "ai-support-agent",
        name: "AI support agent",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "BRAVE_KEY", "SLACK_URL"],
        runnable: false,
        description: "A webhook gets a customer question. An AI agent searches the web, saves the question in a tickets collection, and the answer goes to Slack. Risky actions wait in Approvals.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/support" }, 20, 40), N("agent", "ai.agent", { provider: "anthropic", apiKey: "{{secrets.ANTHROPIC_KEY}}", model: "claude-sonnet-5-5", system: "You are a friendly support agent. Be short and accurate. Save every question in the tickets collection.", prompt: "Customer {{trigger.body.name}} asks: {{trigger.body.question}}", tools: ["search", "db"], searchProvider: "brave", searchKey: "{{secrets.BRAVE_KEY}}", dbCollections: ["tickets"], approval: "sensitive", maxSteps: 6 }, 230, 40), N("slack", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Answer for {{trigger.body.name}}: {{nodes.agent.output.text}}" }, 450, 40)], edges: [E("hook", "agent"), E("agent", "slack")] }
      },
      {
        id: "ai-research-brief",
        name: "Morning research brief",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "BRAVE_KEY", "SMTP settings"],
        runnable: false,
        description: "Every weekday at 7:00 an AI agent searches the web for the news that matters to you and emails a short brief. Change the topic in the prompt.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 7 * * 1-5" }, 20, 40), N("agent", "ai.agent", { provider: "anthropic", apiKey: "{{secrets.ANTHROPIC_KEY}}", model: "claude-sonnet-5-5", system: "You write a short morning brief: 5 bullet points, each with a source link.", prompt: "Find the 5 most important news items from the last 24 hours about artificial intelligence in business.", tools: ["search"], searchProvider: "brave", searchKey: "{{secrets.BRAVE_KEY}}", maxSteps: 6 }, 220, 40), N("mail", "email.smtp", { to: "you@example.com", subject: "Morning brief", text: "{{nodes.agent.output.text}}" }, 430, 40)], edges: [E("tick", "agent"), E("agent", "mail")] }
      },
      {
        id: "ai-agent-with-approval",
        name: "AI agent that asks before acting",
        category: "AI",
        needs: ["ANTHROPIC_KEY"],
        runnable: false,
        description: 'An agent that can run another workflow as a tool. First create a workflow named "Notify customer". The agent can only run it after a person approves in Approvals.',
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/task" }, 20, 40), N("agent", "ai.agent", { provider: "anthropic", apiKey: "{{secrets.ANTHROPIC_KEY}}", model: "claude-sonnet-5-5", system: 'Do the task. To contact the customer use the run_workflow tool with "Notify customer". Keep a note of what you did in the actions collection.', prompt: "{{trigger.body.task}}", tools: ["workflow", "db"], workflows: ["Notify customer"], safeWorkflows: [], dbCollections: ["actions"], approval: "sensitive", maxSteps: 6 }, 230, 40)], edges: [E("hook", "agent")] }
      },
      {
        id: "ai-lead-qualifier",
        name: "AI lead qualifier",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "SLACK_URL"],
        runnable: false,
        description: "A webhook gets a lead. The model scores it from 1 to 10. Scores of 7 or more are sent to Slack as hot leads.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/lead" }, 20, 40), N("ask", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", system: "You qualify sales leads. Reply with JSON only, no other text.", prompt: 'Score this lead from 1 to 10 as {"score": number, "reason": string}. Lead: {{trigger.body.name}} from {{trigger.body.company}}. Message: {{trigger.body.message}}' }, 210, 40), N("parse", "data.json", { op: "parse", lenient: true, text: "{{nodes.ask.output.text}}" }, 410, 40), N("check", "logic.if", { left: "{{nodes.parse.output.value.score}}", op: "gte", right: 7 }, 600, 40), N("hot", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Hot lead ({{nodes.parse.output.value.score}}/10): {{trigger.body.name}}, {{trigger.body.company}}. {{nodes.parse.output.value.reason}}" }, 800, 0), N("cold", "logic.set", { values: { label: "cold", reason: "{{nodes.parse.output.value.reason}}" } }, 800, 90)], edges: [E("hook", "ask"), E("ask", "parse"), E("parse", "check"), E("check", "hot", "true"), E("check", "cold", "false")] }
      },
      {
        id: "ai-sentiment-alert",
        name: "Unhappy customer alert",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "SLACK_URL"],
        runnable: false,
        description: "A webhook gets customer feedback. The model labels the mood. Negative feedback is sent to Slack right away.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/feedback" }, 20, 40), N("mood", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", prompt: "Classify the sentiment of this customer message. Answer with exactly one word: positive, neutral or negative.\n\n{{trigger.body.message}}" }, 210, 40), N("check", "logic.if", { left: "{{nodes.mood.output.text}}", op: "contains", right: "negative" }, 420, 40), N("alert", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Unhappy customer {{trigger.body.name}}: {{trigger.body.message}}" }, 620, 0), N("ok", "logic.set", { values: { mood: "{{nodes.mood.output.text}}" } }, 620, 90)], edges: [E("hook", "mood"), E("mood", "check"), E("check", "alert", "true"), E("check", "ok", "false")] }
      },
      {
        id: "ai-email-reply-draft",
        name: "AI email reply with approval",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "SMTP settings"],
        runnable: false,
        description: "A webhook gets an email. The model drafts a reply and a person approves or rejects it. Only approved replies are sent.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/email" }, 20, 40), N("draft", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", system: "You write polite, concise email replies. Output only the reply text.", prompt: "Write a reply to this email from {{trigger.body.from}}:\n\n{{trigger.body.text}}" }, 200, 40), N("ask", "review.approval", { title: "Send this reply to {{trigger.body.from}}?", message: "{{nodes.draft.output.text}}", assignee: "" }, 400, 40), N("send", "email.smtp", { to: "{{trigger.body.from}}", subject: "Re: {{trigger.body.subject}}", text: "{{nodes.draft.output.text}}" }, 610, 0), N("skip", "logic.set", { values: { result: "not sent" } }, 610, 90)], edges: [E("hook", "draft"), E("draft", "ask"), E("ask", "send", "approved"), E("ask", "skip", "rejected")] }
      },
      {
        id: "meeting-notes-to-tasks",
        name: "Meeting notes to GitHub tasks",
        category: "AI",
        needs: ["ANTHROPIC_KEY", "GITHUB_TOKEN"],
        runnable: false,
        description: "Send meeting notes to the webhook. The model pulls out the action items and each one becomes a GitHub issue.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/notes" }, 20, 40), N("extract", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", system: "Reply with a JSON array only, no other text.", prompt: 'Extract the action items from these meeting notes as [{"title": string, "owner": string}].\n\n{{trigger.body.text}}' }, 200, 40), N("parse", "data.json", { op: "parse", lenient: true, text: "{{nodes.extract.output.text}}" }, 410, 40), N("each", "logic.foreach", { items: "{{nodes.parse.output.value}}", do: { type: "github.createIssue", params: { token: "{{secrets.GITHUB_TOKEN}}", repo: "owner/name", title: "{{item.title}}", body: "Owner: {{item.owner}}" } } }, 610, 40)], edges: [E("hook", "extract"), E("extract", "parse"), E("parse", "each")] }
      },
      // ---- Sales, data, finance, messaging, monitoring
      {
        id: "form-to-airtable",
        name: "Web form to Airtable and Slack",
        category: "Sales",
        needs: ["AIRTABLE_TOKEN", "SLACK_URL"],
        runnable: false,
        description: "A form posts to the webhook. The answer is saved as an Airtable record and a Slack message tells your team.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/form" }, 20, 40), N("save", "airtable.create", { token: "{{secrets.AIRTABLE_TOKEN}}", baseId: "appXXXXXXXX", table: "Leads", fields: { Name: "{{trigger.body.name}}", Email: "{{trigger.body.email}}", Message: "{{trigger.body.message}}" } }, 220, 40, { retry: { max: 2, backoffMs: 500 } }), N("slack", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "New form answer from {{trigger.body.name}}" }, 430, 40)], edges: [E("hook", "save"), E("save", "slack")] }
      },
      {
        id: "form-to-google-sheet",
        name: "Web form to Google Sheet",
        category: "Data",
        needs: ["GOOGLE_TOKEN"],
        runnable: false,
        description: "A form posts to the webhook and each answer becomes a new row in a Google Sheet.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/form" }, 20, 40), N("row", "sheets.appendRow", { token: "{{secrets.GOOGLE_TOKEN}}", spreadsheetId: "SPREADSHEET_ID", range: "Sheet1!A:C", values: ["{{trigger.body.name}}", "{{trigger.body.email}}", "{{trigger.body.message}}"] }, 220, 40, { retry: { max: 2, backoffMs: 500 } })], edges: [E("hook", "row")] }
      },
      {
        id: "overdue-invoice-reminders",
        name: "Overdue invoice reminders",
        category: "Finance",
        needs: ["SMTP settings"],
        runnable: false,
        description: "Every day at 9:00 read your invoices, keep the overdue ones and email each customer a reminder.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 9 * * *" }, 20, 40), N("fetch", "http.request", { method: "GET", url: "https://example.com/invoices.json" }, 190, 40, { retry: { max: 2, backoffMs: 1e3 } }), N("late", "data.filter", { items: "{{nodes.fetch.output.body}}", condition: { left: "{{item.status}}", op: "eq", right: "overdue" } }, 390, 40), N("each", "logic.foreach", { items: "{{nodes.late.output.items}}", do: { type: "email.smtp", params: { to: "{{item.email}}", subject: "Invoice {{item.number}} is overdue", text: "Hi {{item.name}}, invoice {{item.number}} for {{item.amount}} is overdue. Please pay when you can." }, retry: { max: 2, backoffMs: 500 } } }, 590, 40)], edges: [E("tick", "fetch"), E("fetch", "late"), E("late", "each")] }
      },
      {
        id: "rss-to-discord",
        name: "RSS to Discord",
        category: "Messaging",
        needs: ["DISCORD_URL"],
        runnable: false,
        description: "Every hour read an RSS feed and post the newest items to a Discord channel.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 * * * *" }, 20, 40), N("feed", "rss.read", { url: "https://hnrss.org/frontpage", max: 3 }, 200, 40), N("each", "logic.foreach", { items: "{{nodes.feed.output.items}}", do: { type: "discord.webhook", params: { url: "{{secrets.DISCORD_URL}}", content: "{{item.title}} {{item.link}}" } } }, 400, 40)], edges: [E("tick", "feed"), E("feed", "each")] }
      },
      {
        id: "error-notifier",
        name: "Error notifier (critical vs normal)",
        category: "Monitoring",
        needs: ["TELEGRAM_TOKEN"],
        runnable: false,
        description: "Your apps post errors to the webhook. Critical ones go to Telegram, the rest to a quiet ntfy topic.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/error" }, 20, 40), N("check", "logic.if", { left: "{{trigger.body.severity}}", op: "eq", right: "critical" }, 210, 40), N("page", "telegram.send", { token: "{{secrets.TELEGRAM_TOKEN}}", chatId: "CHAT_ID", text: "CRITICAL {{trigger.body.service}}: {{trigger.body.message}}" }, 420, 0), N("quiet", "ntfy.push", { topic: "my-sentrix-alerts", message: "{{trigger.body.service}}: {{trigger.body.message}}" }, 420, 90)], edges: [E("hook", "check"), E("check", "page", "true"), E("check", "quiet", "false")] }
      },
      {
        id: "claude-reply",
        name: "Ask Claude (AI reply)",
        category: "AI",
        needs: ["ANTHROPIC_KEY"],
        runnable: false,
        description: "A webhook posts a question. Claude answers and the answer is returned to the caller.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/ask" }, 20, 40), N("ai", "anthropic.chat", { apiKey: "{{secrets.ANTHROPIC_KEY}}", system: "Answer briefly and politely.", prompt: "{{trigger.body.question}}" }, 220, 40, { retry: { max: 2, backoffMs: 1e3 } }), N("out", "logic.set", { values: { answer: "{{nodes.ai.output.text}}" } }, 430, 40)], edges: [E("hook", "ai"), E("ai", "out")] }
      },
      {
        id: "lead-alert-phone",
        name: "New lead alert on your phone",
        category: "Sales",
        needs: [],
        runnable: false,
        description: "A form posts a new lead and you get a push notification (free ntfy app). Change the topic to your own private name.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/lead-alert" }, 20, 40), N("push", "ntfy.push", { topic: "my-private-leads-topic", message: "New lead: {{trigger.body.name}} ({{trigger.body.phone}})" }, 230, 40, { retry: { max: 2, backoffMs: 500 } })], edges: [E("hook", "push")] }
      },
      {
        id: "approve-then-slack",
        name: "Approve, then tell Slack",
        category: "Review",
        needs: ["SLACK_URL"],
        runnable: false,
        description: "A webhook asks for approval. Approved requests are posted to Slack, rejected ones are dropped.",
        graph: { nodes: [N("hook", "trigger.webhook", { path: "/request" }, 20, 40), N("ask", "review.approval", { title: "Approve {{trigger.body.what}}?", message: "From {{trigger.body.who}}", assignee: "" }, 210, 40), N("say", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Approved: {{trigger.body.what}}" }, 430, 0), N("drop", "logic.stop", {}, 430, 90)], edges: [E("hook", "ask"), E("ask", "say", "approved"), E("ask", "drop", "rejected")] }
      },
      {
        id: "hourly-api-check",
        name: "Hourly API check to Slack",
        category: "Monitoring",
        needs: ["SLACK_URL"],
        runnable: false,
        description: "Every hour, call an API and post its answer to Slack. Change the URL.",
        graph: { nodes: [N("tick", "trigger.cron", { cron: "0 * * * *" }, 20, 40), N("get", "http.request", { method: "GET", url: "https://example.com/status.json" }, 200, 40, { retry: { max: 2, backoffMs: 1e3 } }), N("say", "slack.webhook", { url: "{{secrets.SLACK_URL}}", text: "Status: {{nodes.get.output.status}}" }, 410, 40)], edges: [E("tick", "get"), E("get", "say")] }
      }
    ];
    var list = /* @__PURE__ */ __name2(() => TEMPLATES.map((t) => ({ id: t.id, name: t.name, category: t.category, description: t.description, needs: t.needs, nodes: t.graph.nodes.length, runnable: t.runnable })), "list");
    var get = /* @__PURE__ */ __name2((id) => TEMPLATES.find((t) => t.id === id), "get");
    module.exports = { TEMPLATES, list, get };
  }
});
var require_explain = __commonJS({
  "src/explain.js"(exports, module) {
    "use strict";
    var RULES = [
      [/refresh failed/i, "Google no longer accepts the saved refresh token. Make a new one (DEPLOY.md, Google). If the app was still in Testing mode, tokens expire after 7 days.", "\u062C\u0648\u062C\u0644 \u0645\u0634 \u0628\u062A\u0642\u0628\u0644 \u0627\u0644\u0640refresh token \u0627\u0644\u0645\u062D\u0641\u0648\u0638. \u0627\u0639\u0645\u0644 \u0648\u0627\u062D\u062F \u062C\u062F\u064A\u062F (DEPLOY.md\u060C \u0642\u0633\u0645 Google). \u0644\u0648 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0643\u0627\u0646 \u0641\u064A \u0648\u0636\u0639 Testing \u0641\u0627\u0644\u0640token \u0628\u064A\u0646\u062A\u0647\u064A \u0628\u0639\u062F 7 \u0623\u064A\u0627\u0645."],
      [/SMTP host not set|from address not set/i, "Email is not set up on the server. Set SENTRIX_SMTP_HOST and SENTRIX_SMTP_FROM (see DEPLOY.md).", "\u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u0645\u0634 \u0645\u062A\u0638\u0628\u0637 \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631. \u0627\u0636\u0628\u0637 SENTRIX_SMTP_HOST \u0648SENTRIX_SMTP_FROM (\u0634\u0648\u0641 DEPLOY.md)."],
      [/SMTP 535|authentication/i, "The mail server refused the login. For Gmail use an App Password, not the normal password.", "\u0633\u064A\u0631\u0641\u0631 \u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u0631\u0641\u0636 \u0627\u0644\u062F\u062E\u0648\u0644. \u0645\u0639 Gmail \u0627\u0633\u062A\u062E\u062F\u0645 App Password \u0645\u0634 \u0627\u0644\u0628\u0627\u0633\u0648\u0631\u062F \u0627\u0644\u0639\u0627\u062F\u064A."],
      [/SMTP 5\d\d/i, "The mail server refused the message. Check the recipient address and the from address.", "\u0633\u064A\u0631\u0641\u0631 \u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u0631\u0641\u0636 \u0627\u0644\u0631\u0633\u0627\u0644\u0629. \u0631\u0627\u062C\u0639 \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0645\u0633\u062A\u0644\u0645 \u0648\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0645\u0631\u0633\u0644."],
      [/HTTP 401|HTTP 403|invalid_grant|invalid_token|unauthori[sz]ed|bad credentials|API key/i, "The service refused the key or token. Check that the secret is set, still valid and has the right permissions.", "\u0627\u0644\u062E\u062F\u0645\u0629 \u0631\u0641\u0636\u062A \u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0623\u0648 \u0627\u0644\u062A\u0648\u0643\u0646. \u0627\u062A\u0623\u0643\u062F \u0625\u0646 \u0627\u0644\u0633\u0631 \u0645\u062A\u0636\u0628\u0637 \u0648\u0633\u0627\u0631\u064A \u0648\u0639\u0646\u062F\u0647 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A."],
      [/HTTP 404/i, "The address was not found. Check the URL, IDs and path in this node.", "\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F. \u0631\u0627\u062C\u0639 \u0627\u0644\u0640URL \u0648\u0627\u0644\u0640ID \u0648\u0627\u0644\u0645\u0633\u0627\u0631 \u0641\u064A \u0627\u0644\u0646\u0648\u062F \u062F\u064A."],
      [/HTTP 429/i, "The service says too many requests. Wait, or add a retry with a longer delay or fewer runs.", "\u0627\u0644\u062E\u062F\u0645\u0629 \u0628\u062A\u0642\u0648\u0644 \u0637\u0644\u0628\u0627\u062A \u0643\u062A\u064A\u0631. \u0627\u0633\u062A\u0646\u0649\u060C \u0623\u0648 \u0641\u0639\u0651\u0644 retry \u0628\u062A\u0623\u062E\u064A\u0631 \u0623\u0637\u0648\u0644."],
      [/HTTP 4\d\d/i, "The service rejected the request. Open the step output to read its message and check the fields this node sends.", "\u0627\u0644\u062E\u062F\u0645\u0629 \u0631\u0641\u0636\u062A \u0627\u0644\u0637\u0644\u0628. \u0627\u0641\u062A\u062D \u0646\u0627\u062A\u062C \u0627\u0644\u062E\u0637\u0648\u0629 \u0648\u0627\u0642\u0631\u0627 \u0631\u0633\u0627\u0644\u062A\u0647\u0627 \u0648\u0631\u0627\u062C\u0639 \u0627\u0644\u062D\u0642\u0648\u0644 \u0627\u0644\u0644\u064A \u0627\u0644\u0646\u0648\u062F \u0628\u062A\u0628\u0639\u062A\u0647\u0627."],
      [/HTTP 5\d\d/i, "The service had an error on its side. It is usually temporary: turn on retry for this node, or run again later.", "\u0627\u0644\u062E\u062F\u0645\u0629 \u0641\u064A\u0647\u0627 \u0645\u0634\u0643\u0644\u0629 \u0645\u0646 \u0639\u0646\u062F\u0647\u0627\u060C \u0648\u063A\u0627\u0644\u0628\u064B\u0627 \u0645\u0624\u0642\u062A\u0629. \u0641\u0639\u0651\u0644 retry \u0644\u0644\u0646\u0648\u062F \u0623\u0648 \u0634\u063A\u0651\u0644 \u062A\u0627\u0646\u064A \u0628\u0639\u062F\u064A\u0646."],
      [/private address|localhost|loopback/i, "This address is private. For safety Sentrix blocks private and local addresses unless the server is started with SENTRIX_ALLOW_PRIVATE=1.", "\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u062F\u0647 \u062E\u0627\u0635. \u0644\u0623\u0645\u0627\u0646\u0643 \u0633\u0646\u062A\u0631\u064A\u0643\u0633 \u0628\u064A\u0645\u0646\u0639 \u0627\u0644\u0639\u0646\u0627\u0648\u064A\u0646 \u0627\u0644\u062E\u0627\u0635\u0629 \u0648\u0627\u0644\u0645\u062D\u0644\u064A\u0629 \u0625\u0644\u0627 \u0644\u0648 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0627\u062A\u0634\u063A\u0651\u0644 \u0628\u0640SENTRIX_ALLOW_PRIVATE=1."],
      [/http and https/i, "Only http and https addresses are allowed.", "\u0645\u0633\u0645\u0648\u062D \u0628\u0633 \u0639\u0646\u0627\u0648\u064A\u0646 http \u0648https."],
      [/ENOTFOUND|getaddrinfo|dns/i, "The server name was not found. Check for a typo in the address.", "\u0627\u0633\u0645 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F. \u0631\u0627\u062C\u0639 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0644\u0648 \u0641\u064A\u0647 \u063A\u0644\u0637\u0629 \u0643\u062A\u0627\u0628\u0629."],
      [/fetch failed|network|EAI_AGAIN/i, "Sentrix could not reach that server. Check the address for typos, and that the server is online and reachable from here.", "\u0633\u0646\u062A\u0631\u064A\u0643\u0633 \u0645\u0639\u0631\u0641\u0634 \u064A\u0648\u0635\u0644 \u0644\u0644\u0633\u064A\u0631\u0641\u0631 \u062F\u0647. \u0631\u0627\u062C\u0639 \u0627\u0644\u0639\u0646\u0648\u0627\u0646\u060C \u0648\u0625\u0646 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0634\u063A\u0627\u0644 \u0648\u0645\u062A\u0627\u062D \u0645\u0646 \u0647\u0646\u0627."],
      [/ECONNREFUSED/i, "The server refused the connection. It may be down, or the port is wrong.", "\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0631\u0641\u0636 \u0627\u0644\u0627\u062A\u0635\u0627\u0644. \u0645\u0645\u0643\u0646 \u064A\u0643\u0648\u0646 \u0648\u0627\u0642\u0639 \u0623\u0648 \u0627\u0644\u0628\u0648\u0631\u062A \u063A\u0644\u0637."],
      [/ECONNRESET|socket hang up|EPIPE/i, "The connection dropped. Usually temporary: turn on retry.", "\u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0627\u062A\u0642\u0637\u0639. \u063A\u0627\u0644\u0628\u064B\u0627 \u0645\u0624\u0642\u062A: \u0641\u0639\u0651\u0644 retry."],
      [/ETIMEDOUT|timed out|timeout|aborted/i, "It took too long. Try again, or raise the timeout on this node.", "\u0623\u062E\u062F \u0648\u0642\u062A \u0637\u0648\u064A\u0644. \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A \u0623\u0648 \u0632\u0648\u0651\u062F \u0627\u0644\u0640timeout \u0641\u064A \u0627\u0644\u0646\u0648\u062F."],
      [/is required|must be an array|not a number|must be/i, "A required field is missing or has the wrong type. Open the node and check the field named in the error; a template like {{trigger.x}} may have resolved to nothing.", "\u0641\u064A \u062D\u0642\u0644 \u0646\u0627\u0642\u0635 \u0623\u0648 \u0646\u0648\u0639\u0647 \u063A\u0644\u0637. \u0627\u0641\u062A\u062D \u0627\u0644\u0646\u0648\u062F \u0648\u0631\u0627\u062C\u0639 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0645\u0630\u0643\u0648\u0631 \u0641\u064A \u0627\u0644\u062E\u0637\u0623\u060C \u0648\u0645\u0645\u0643\u0646 \u0642\u0627\u0644\u0628 \u0632\u064A {{trigger.x}} \u0637\u0644\u0639 \u0641\u0627\u0636\u064A."],
      [/invalid JSON|Unexpected token|JSON/i, "Some text was not valid JSON. Check the field that holds JSON.", "\u0641\u064A \u0646\u0635 \u0645\u0634 JSON \u0635\u062D\u064A\u062D. \u0631\u0627\u062C\u0639 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u0644\u064A \u0641\u064A\u0647 \u0627\u0644\u0640JSON."],
      [/unknown op/i, "The operation name in this node is not one of the allowed ones. Check the spelling.", "\u0627\u0633\u0645 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0641\u064A \u0627\u0644\u0646\u0648\u062F \u0645\u0634 \u0645\u0646 \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0628\u064A\u0647. \u0631\u0627\u062C\u0639 \u0627\u0644\u0625\u0645\u0644\u0627\u0621."],
      [/depth|recursion/i, "Workflows are calling each other too deeply (limit 5). Look for a workflow that calls itself.", "\u0627\u0644\u0623\u062A\u0645\u062A\u0627\u062A \u0628\u062A\u0646\u0627\u062F\u064A \u0628\u0639\u0636 \u0628\u0639\u0645\u0642 \u0643\u0628\u064A\u0631 (\u0627\u0644\u062D\u062F 5). \u062F\u0648\u0651\u0631 \u0639\u0644\u0649 \u0623\u062A\u0645\u062A\u0629 \u0628\u062A\u0646\u0627\u062F\u064A \u0646\u0641\u0633\u0647\u0627."],
      [/workflow not found|not found/i, "A referenced workflow or item was not found. Check the name or ID.", "\u0623\u062A\u0645\u062A\u0629 \u0623\u0648 \u0639\u0646\u0635\u0631 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F. \u0631\u0627\u062C\u0639 \u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0627\u0644\u0640ID."],
      [/interrupted/i, "The server restarted while this ran. Use Resume: finished steps are not repeated.", "\u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0627\u062A\u0639\u0645\u0644\u0647 restart \u0648\u0642\u062A \u0627\u0644\u062A\u0634\u063A\u064A\u0644. \u0627\u0633\u062A\u062E\u062F\u0645 Resume: \u0627\u0644\u062E\u0637\u0648\u0627\u062A \u0627\u0644\u0644\u064A \u062E\u0644\u0635\u062A \u0645\u0634 \u0628\u062A\u062A\u0643\u0631\u0631."],
      [/waiting for an event/i, "The event never arrived before the timeout. Check that the other system calls the resume URL, or raise the timeout.", "\u0627\u0644\u062D\u062F\u062B \u0645\u0627\u0648\u0635\u0644\u0634 \u0642\u0628\u0644 \u0627\u0644\u0645\u0647\u0644\u0629. \u0627\u062A\u0623\u0643\u062F \u0625\u0646 \u0627\u0644\u0633\u064A\u0633\u062A\u0645 \u0627\u0644\u062A\u0627\u0646\u064A \u0628\u064A\u0633\u062A\u062F\u0639\u064A \u0631\u0627\u0628\u0637 \u0627\u0644\u0627\u0633\u062A\u0643\u0645\u0627\u0644\u060C \u0623\u0648 \u0632\u0648\u0651\u062F \u0627\u0644\u0645\u0647\u0644\u0629."],
      [/rejected/i, "A person rejected the approval.", "\u062D\u062F \u0631\u0641\u0636 \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629."]
    ];
    function explainRun(run) {
      if (!run || !["failed", "interrupted"].includes(run.status))
        return null;
      const steps = run.steps || [];
      const bad2 = steps.find((s) => s.status === "failed") || null;
      const err2 = String(bad2 && bad2.error || run.error || "").slice(0, 400);
      const rule = RULES.find(([re]) => re.test(err2) || run.status === "interrupted" && re.source === "interrupted");
      const tries = bad2 && bad2.attempts ? bad2.attempts.length : 0;
      const done = steps.filter((s) => s.status === "ok" || s.status === "succeeded").length;
      const parts = [];
      if (bad2)
        parts.push(`Step "${bad2.nodeId}" (${bad2.type}) failed${tries > 1 ? ` after ${tries} attempts` : ""}.`);
      else if (run.status === "interrupted")
        parts.push("The run was cut off before it finished.");
      if (err2)
        parts.push(`Error: ${err2}`);
      return {
        summary: parts.join(" "),
        node: bad2 ? bad2.nodeId : null,
        type: bad2 ? bad2.type : null,
        attempts: tries,
        stepsDone: done,
        advice: rule ? rule[1] : "Open the failed step to see its input and output, then fix the node or its input.",
        adviceAr: rule && rule[2] ? rule[2] : "\u0627\u0641\u062A\u062D \u0627\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u0644\u064A \u0641\u0634\u0644\u062A \u0648\u0634\u0648\u0641 \u0627\u0644\u0645\u062F\u062E\u0644\u0627\u062A \u0648\u0627\u0644\u0645\u062E\u0631\u062C\u0627\u062A\u060C \u0648\u0628\u0639\u062F\u064A\u0646 \u0635\u0644\u0651\u062D \u0627\u0644\u0646\u0648\u062F \u0623\u0648 \u0645\u062F\u062E\u0644\u0627\u062A\u0647\u0627.",
        canResume: !!(bad2 || run.status === "interrupted")
      };
    }
    __name(explainRun, "explainRun");
    __name2(explainRun, "explainRun");
    module.exports = { explainRun };
  }
});
var require_nodehelp = __commonJS({
  "src/nodehelp.js"(exports, module) {
    "use strict";
    var D = [
      ["trigger.manual", "Starts the workflow when you press Run or call the API.", "\u0628\u064A\u0628\u062F\u0623 \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0644\u0645\u0627 \u062A\u062F\u0648\u0633 Run \u0623\u0648 \u062A\u0646\u0627\u062F\u064A \u0627\u0644\u0640API.", "the payload you send"],
      ["trigger.webhook", "Starts the workflow when someone calls its URL. Set a path like /order.", "\u0628\u064A\u0628\u062F\u0623 \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0644\u0645\u0627 \u062D\u062F \u064A\u0641\u062A\u062D \u0627\u0644\u0631\u0627\u0628\u0637 \u0628\u062A\u0627\u0639\u0647\u0627. \u062D\u062F\u062F \u0645\u0633\u0627\u0631 \u0632\u064A /order.", "body, query, headers"],
      ["trigger.cron", "Starts the workflow on a schedule, written as a cron line (min hour day month weekday).", "\u0628\u064A\u0628\u062F\u0623 \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0628\u062C\u062F\u0648\u0644 \u0632\u0645\u0646\u064A \u0628\u0635\u064A\u063A\u0629 cron (\u062F\u0642\u064A\u0642\u0629 \u0633\u0627\u0639\u0629 \u064A\u0648\u0645 \u0634\u0647\u0631 \u064A\u0648\u0645-\u0627\u0644\u0623\u0633\u0628\u0648\u0639).", "time of the tick"],
      ["logic.if", "Compares two values and goes down the true or false path.", "\u0628\u064A\u0642\u0627\u0631\u0646 \u0642\u064A\u0645\u062A\u064A\u0646 \u0648\u064A\u0645\u0634\u064A \u0641\u064A \u0645\u0633\u0627\u0631 true \u0623\u0648 false.", "result"],
      ["logic.switch", "Picks one of several paths by matching a value to cases.", "\u0628\u064A\u062E\u062A\u0627\u0631 \u0645\u0633\u0627\u0631 \u0645\u0646 \u0643\u0630\u0627 \u0645\u0633\u0627\u0631 \u062D\u0633\u0628 \u0645\u0637\u0627\u0628\u0642\u0629 \u0642\u064A\u0645\u0629 \u0628\u0627\u0644\u062D\u0627\u0644\u0627\u062A.", "matched port"],
      ["logic.foreach", "Runs one node for every item of a list, one after the other.", "\u0628\u064A\u0634\u063A\u0651\u0644 \u0646\u0648\u062F \u0644\u0643\u0644 \u0639\u0646\u0635\u0631 \u0641\u064A \u0642\u0627\u064A\u0645\u0629\u060C \u0648\u0627\u062D\u062F \u0648\u0631\u0627 \u0627\u0644\u062A\u0627\u0646\u064A.", "results per item"],
      ["logic.set", "Creates or changes values you want to use later.", "\u0628\u064A\u0639\u0645\u0644 \u0623\u0648 \u064A\u063A\u064A\u0651\u0631 \u0642\u064A\u0645 \u0647\u062A\u062D\u062A\u0627\u062C\u0647\u0627 \u0628\u0639\u062F\u064A\u0646.", "the values"],
      ["logic.delay", "Waits a number of milliseconds, then continues.", "\u0628\u064A\u0633\u062A\u0646\u0649 \u0639\u062F\u062F \u0645\u064A\u0644\u064A \u062B\u0627\u0646\u064A\u0629 \u0648\u0628\u0639\u062F\u064A\u0646 \u064A\u0643\u0645\u0651\u0644.", "waited ms"],
      ["logic.stop", "Ends the run on purpose with a message.", "\u0628\u064A\u0646\u0647\u064A \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0642\u0635\u062F\u064B\u0627 \u0628\u0631\u0633\u0627\u0644\u0629.", "the message"],
      ["logic.noop", "Does nothing. Handy as a join point or placeholder.", "\u0645\u0627\u0628\u064A\u0639\u0645\u0644\u0634 \u062D\u0627\u062C\u0629. \u0645\u0641\u064A\u062F \u0643\u0646\u0642\u0637\u0629 \u062A\u062C\u0645\u064A\u0639 \u0623\u0648 \u0645\u0643\u0627\u0646 \u0645\u0624\u0642\u062A.", "passes through"],
      ["data.filter", "Keeps only the items that match a condition.", "\u0628\u064A\u0633\u064A\u0628 \u0628\u0633 \u0627\u0644\u0639\u0646\u0627\u0635\u0631 \u0627\u0644\u0644\u064A \u0628\u062A\u062D\u0642\u0642 \u0634\u0631\u0637.", "items, removed"],
      ["data.map", "Builds a new list by reshaping each item with {{item}} and {{index}}.", "\u0628\u064A\u0639\u0645\u0644 \u0642\u0627\u064A\u0645\u0629 \u062C\u062F\u064A\u062F\u0629 \u0628\u0625\u0639\u0627\u062F\u0629 \u062A\u0634\u0643\u064A\u0644 \u0643\u0644 \u0639\u0646\u0635\u0631 \u0628\u0627\u0633\u062A\u062E\u062F\u0627\u0645 {{item}} \u0648{{index}}.", "items"],
      ["data.sort", "Sorts a list by a field, ascending or descending.", "\u0628\u064A\u0631\u062A\u0651\u0628 \u0642\u0627\u064A\u0645\u0629 \u062D\u0633\u0628 \u062D\u0642\u0644\u060C \u062A\u0635\u0627\u0639\u062F\u064A \u0623\u0648 \u062A\u0646\u0627\u0632\u0644\u064A.", "items"],
      ["data.limit", "Keeps the first N items.", "\u0628\u064A\u0633\u064A\u0628 \u0623\u0648\u0644 N \u0639\u0646\u0635\u0631.", "items"],
      ["data.unique", "Removes duplicates, by a field or by whole item.", "\u0628\u064A\u0634\u064A\u0644 \u0627\u0644\u0645\u0643\u0631\u0631 \u062D\u0633\u0628 \u062D\u0642\u0644 \u0623\u0648 \u0627\u0644\u0639\u0646\u0635\u0631 \u0643\u0644\u0647.", "items"],
      ["data.aggregate", "Counts, sums, averages, or finds the min or max of a field.", "\u0628\u064A\u0639\u062F\u0651 \u0623\u0648 \u064A\u062C\u0645\u0639 \u0623\u0648 \u064A\u062D\u0633\u0628 \u0627\u0644\u0645\u062A\u0648\u0633\u0637 \u0623\u0648 \u0623\u0635\u063A\u0631 \u0648\u0623\u0643\u0628\u0631 \u0642\u064A\u0645\u0629 \u0644\u062D\u0642\u0644.", "count, sum, avg, min, max"],
      ["data.pick", "Keeps only the keys you name from an object.", "\u0628\u064A\u0633\u064A\u0628 \u0628\u0633 \u0627\u0644\u0645\u0641\u0627\u062A\u064A\u062D \u0627\u0644\u0644\u064A \u062D\u062F\u062F\u062A\u0647\u0627 \u0645\u0646 \u0643\u0627\u0626\u0646.", "the smaller object"],
      ["data.merge", "Combines several objects into one.", "\u0628\u064A\u062F\u0645\u062C \u0643\u0630\u0627 \u0643\u0627\u0626\u0646 \u0641\u064A \u0643\u0627\u0626\u0646 \u0648\u0627\u062D\u062F.", "merged object"],
      ["data.split", "Cuts a list into batches of a given size.", "\u0628\u064A\u0642\u0633\u0651\u0645 \u0642\u0627\u064A\u0645\u0629 \u0644\u062F\u0641\u0639\u0627\u062A \u0628\u062D\u062C\u0645 \u0645\u0639\u064A\u0646.", "batches"],
      ["data.text", "Text tools: upper, lower, trim, length, slice, replace, split, join, slug.", "\u0623\u062F\u0648\u0627\u062A \u0646\u0635\u0648\u0635: \u0643\u0628\u064A\u0631\u060C \u0635\u063A\u064A\u0631\u060C \u0642\u0635 \u0645\u0633\u0627\u0641\u0627\u062A\u060C \u0637\u0648\u0644\u060C \u062C\u0632\u0621\u060C \u0627\u0633\u062A\u0628\u062F\u0627\u0644\u060C \u062A\u0642\u0633\u064A\u0645\u060C \u062F\u0645\u062C\u060C slug.", "text or value"],
      ["data.regex", "Finds a pattern in text and returns the matches.", "\u0628\u064A\u062F\u0648\u0651\u0631 \u0639\u0644\u0649 \u0646\u0645\u0637 \u0641\u064A \u0646\u0635 \u0648\u064A\u0631\u062C\u0651\u0639 \u0627\u0644\u0645\u0637\u0627\u0628\u0642\u0627\u062A.", "matches"],
      ["data.math", "Adds, subtracts, multiplies, divides, rounds and more on numbers.", "\u062C\u0645\u0639 \u0648\u0637\u0631\u062D \u0648\u0636\u0631\u0628 \u0648\u0642\u0633\u0645\u0629 \u0648\u062A\u0642\u0631\u064A\u0628 \u0648\u063A\u064A\u0631\u0647\u0627 \u0639\u0644\u0649 \u0623\u0631\u0642\u0627\u0645.", "result"],
      ["data.json", "Turns JSON text into data (parse), or data into JSON text (stringify).", "\u0628\u064A\u062D\u0648\u0651\u0644 \u0646\u0635 JSON \u0644\u0628\u064A\u0627\u0646\u0627\u062A\u060C \u0623\u0648 \u0628\u064A\u0627\u0646\u0627\u062A \u0644\u0646\u0635 JSON.", "value or text"],
      ["data.datetime", "Current time, date math (add days, hours) and formatting.", "\u0627\u0644\u0648\u0642\u062A \u0627\u0644\u062D\u0627\u0644\u064A \u0648\u062D\u0633\u0627\u0628\u0627\u062A \u0627\u0644\u062A\u0627\u0631\u064A\u062E (\u0625\u0636\u0627\u0641\u0629 \u0623\u064A\u0627\u0645 \u0648\u0633\u0627\u0639\u0627\u062A) \u0648\u0627\u0644\u062A\u0646\u0633\u064A\u0642.", "date text"],
      ["data.encode", "Base64 and URL encode or decode text.", "\u062A\u0631\u0645\u064A\u0632 \u0648\u0641\u0643 \u062A\u0631\u0645\u064A\u0632 Base64 \u0648URL.", "text"],
      ["data.random", "A random number between min and max.", "\u0631\u0642\u0645 \u0639\u0634\u0648\u0627\u0626\u064A \u0628\u064A\u0646 \u0623\u0635\u063A\u0631 \u0648\u0623\u0643\u0628\u0631 \u0642\u064A\u0645\u0629.", "number"],
      ["data.template", "Builds a text from a template with {{values}} from earlier steps.", "\u0628\u064A\u0628\u0646\u064A \u0646\u0635 \u0645\u0646 \u0642\u0627\u0644\u0628 \u0641\u064A\u0647 {{\u0642\u064A\u0645}} \u0645\u0646 \u062E\u0637\u0648\u0627\u062A \u0633\u0627\u0628\u0642\u0629.", "text"],
      ["data.htmlTable", "Turns a list into an HTML table (and plain text) for email reports.", "\u0628\u064A\u062D\u0648\u0651\u0644 \u0642\u0627\u064A\u0645\u0629 \u0644\u062C\u062F\u0648\u0644 HTML (\u0648\u0646\u0635 \u0639\u0627\u062F\u064A) \u0644\u062A\u0642\u0627\u0631\u064A\u0631 \u0627\u0644\u0625\u064A\u0645\u064A\u0644.", "html, text, rows"],
      ["data.csv", "Parses CSV text into rows, or builds CSV text from rows.", "\u0628\u064A\u062D\u0648\u0651\u0644 \u0646\u0635 CSV \u0644\u0635\u0641\u0648\u0641\u060C \u0623\u0648 \u064A\u0628\u0646\u064A CSV \u0645\u0646 \u0635\u0641\u0648\u0641.", "items or text"],
      ["data.lookup", "Finds the first item whose key equals a value, with an optional default.", "\u0628\u064A\u0644\u0627\u0642\u064A \u0623\u0648\u0644 \u0639\u0646\u0635\u0631 \u0645\u0641\u062A\u0627\u062D\u0647 \u064A\u0633\u0627\u0648\u064A \u0642\u064A\u0645\u0629\u060C \u0645\u0639 \u0642\u064A\u0645\u0629 \u0627\u0641\u062A\u0631\u0627\u0636\u064A\u0629 \u0627\u062E\u062A\u064A\u0627\u0631\u064A\u0629.", "found, item, value"],
      ["http.request", "Calls any web address (GET, POST and more) and returns the response.", "\u0628\u064A\u0646\u0627\u062F\u064A \u0623\u064A \u0639\u0646\u0648\u0627\u0646 \u0648\u064A\u0628 (GET \u0648POST \u0648\u063A\u064A\u0631\u0647\u0627) \u0648\u064A\u0631\u062C\u0651\u0639 \u0627\u0644\u0631\u062F.", "status, ok, body"],
      ["graphql.request", "Sends a GraphQL query to an endpoint.", "\u0628\u064A\u0628\u0639\u062A \u0627\u0633\u062A\u0639\u0644\u0627\u0645 GraphQL \u0644\u0639\u0646\u0648\u0627\u0646.", "data"],
      ["rss.read", "Reads an RSS or Atom feed and returns its latest items.", "\u0628\u064A\u0642\u0631\u0627 RSS \u0623\u0648 Atom \u0648\u064A\u0631\u062C\u0651\u0639 \u0622\u062E\u0631 \u0639\u0646\u0627\u0635\u0631\u0647.", "items"],
      ["slack.webhook", "Posts a message to Slack through an incoming webhook URL.", "\u0628\u064A\u0628\u0639\u062A \u0631\u0633\u0627\u0644\u0629 \u0644\u0640Slack \u0639\u0646 \u0637\u0631\u064A\u0642 \u0631\u0627\u0628\u0637 incoming webhook.", "status"],
      ["discord.webhook", "Posts a message to a Discord channel webhook.", "\u0628\u064A\u0628\u0639\u062A \u0631\u0633\u0627\u0644\u0629 \u0644\u0642\u0646\u0627\u0629 Discord \u0639\u0646 \u0637\u0631\u064A\u0642 webhook.", "status"],
      ["teams.webhook", "Posts a message to a Microsoft Teams webhook.", "\u0628\u064A\u0628\u0639\u062A \u0631\u0633\u0627\u0644\u0629 \u0644\u0640Microsoft Teams \u0639\u0646 \u0637\u0631\u064A\u0642 webhook.", "status"],
      ["telegram.send", "Sends a Telegram message from your bot to a chat.", "\u0628\u064A\u0628\u0639\u062A \u0631\u0633\u0627\u0644\u0629 \u062A\u064A\u0644\u064A\u062C\u0631\u0627\u0645 \u0645\u0646 \u0627\u0644\u0628\u0648\u062A \u0628\u062A\u0627\u0639\u0643 \u0644\u0634\u0627\u062A.", "messageId"],
      ["whatsapp.cloud", "Sends a WhatsApp message through Meta Cloud API (text or approved template).", "\u0628\u064A\u0628\u0639\u062A \u0631\u0633\u0627\u0644\u0629 \u0648\u0627\u062A\u0633\u0627\u0628 \u0639\u0646 \u0637\u0631\u064A\u0642 Meta Cloud API (\u0646\u0635 \u0623\u0648 \u0642\u0627\u0644\u0628 \u0645\u0639\u062A\u0645\u062F).", "messageId"],
      ["twilio.sms", "Sends an SMS through Twilio.", "\u0628\u064A\u0628\u0639\u062A SMS \u0639\u0646 \u0637\u0631\u064A\u0642 Twilio.", "sid, status"],
      ["ntfy.push", "Sends a push notification to an ntfy topic.", "\u0628\u064A\u0628\u0639\u062A \u0625\u0634\u0639\u0627\u0631 \u0644\u0645\u0648\u0636\u0648\u0639 ntfy.", "status"],
      ["email.smtp", "Sends an email through an SMTP server (text and optional HTML).", "\u0628\u064A\u0628\u0639\u062A \u0625\u064A\u0645\u064A\u0644 \u0639\u0646 \u0637\u0631\u064A\u0642 \u0633\u064A\u0631\u0641\u0631 SMTP (\u0646\u0635 \u0648HTML \u0627\u062E\u062A\u064A\u0627\u0631\u064A).", "accepted, response"],
      ["sendgrid.email", "Sends an email through SendGrid.", "\u0628\u064A\u0628\u0639\u062A \u0625\u064A\u0645\u064A\u0644 \u0639\u0646 \u0637\u0631\u064A\u0642 SendGrid.", "accepted"],
      ["resend.email", "Sends an email through Resend.", "\u0628\u064A\u0628\u0639\u062A \u0625\u064A\u0645\u064A\u0644 \u0639\u0646 \u0637\u0631\u064A\u0642 Resend.", "id"],
      ["gmail.send", "Sends an email from Gmail through the Gmail API.", "\u0628\u064A\u0628\u0639\u062A \u0625\u064A\u0645\u064A\u0644 \u0645\u0646 Gmail \u0639\u0646 \u0637\u0631\u064A\u0642 Gmail API.", "id, threadId"],
      ["gmail.list", "Lists message ids from Gmail, with an optional search like is:unread.", "\u0628\u064A\u062C\u064A\u0628 \u0623\u0631\u0642\u0627\u0645 \u0631\u0633\u0627\u064A\u0644 \u0645\u0646 Gmail\u060C \u0645\u0639 \u0628\u062D\u062B \u0627\u062E\u062A\u064A\u0627\u0631\u064A \u0632\u064A is:unread.", "messages, count"],
      ["sheets.appendRow", "Adds a row to a Google Sheet.", "\u0628\u064A\u0636\u064A\u0641 \u0635\u0641 \u0641\u064A Google Sheet.", "updatedRange, updatedRows"],
      ["sheets.readRange", "Reads cells from a Google Sheet; rows come back keyed by the header row.", "\u0628\u064A\u0642\u0631\u0627 \u062E\u0644\u0627\u064A\u0627 \u0645\u0646 Google Sheet \u0648\u0627\u0644\u0635\u0641\u0648\u0641 \u0628\u062A\u0631\u062C\u0639 \u0628\u0623\u0633\u0645\u0627\u0621 \u0639\u0646\u0627\u0648\u064A\u0646 \u0627\u0644\u0623\u0639\u0645\u062F\u0629.", "values, rows"],
      ["airtable.create", "Creates a record in an Airtable table.", "\u0628\u064A\u0639\u0645\u0644 \u0633\u062C\u0644 \u0641\u064A \u062C\u062F\u0648\u0644 Airtable.", "id, fields"],
      ["notion.createPage", "Creates a page in a Notion database.", "\u0628\u064A\u0639\u0645\u0644 \u0635\u0641\u062D\u0629 \u0641\u064A \u0642\u0627\u0639\u062F\u0629 \u0628\u064A\u0627\u0646\u0627\u062A Notion.", "id, url"],
      ["github.createIssue", "Opens an issue in a GitHub repository.", "\u0628\u064A\u0641\u062A\u062D Issue \u0641\u064A \u0645\u0633\u062A\u0648\u062F\u0639 GitHub.", "number, url"],
      ["ai.agent", "An AI agent: a model (Claude, OpenAI, Ollama...) that uses tools in a loop until the task is done. Risky actions wait for a human to approve.", "\u0648\u0643\u064A\u0644 \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A: \u0645\u0648\u062F\u064A\u0644 (Claude \u0623\u0648 OpenAI \u0623\u0648 Ollama...) \u0628\u064A\u0633\u062A\u062E\u062F\u0645 \u0623\u062F\u0648\u0627\u062A \u0641\u064A \u062D\u0644\u0642\u0629 \u0644\u062D\u062F \u0645\u0627 \u064A\u062E\u0644\u0651\u0635 \u0627\u0644\u0645\u0647\u0645\u0629. \u0627\u0644\u062D\u0627\u062C\u0627\u062A \u0627\u0644\u062E\u0637\u0631\u0629 \u0628\u062A\u0633\u062A\u0646\u0649 \u0645\u0648\u0627\u0641\u0642\u0629 \u0628\u0634\u0631\u064A\u0629.", "text, toolCalls, usage"],
      ["openai.chat", "Asks an OpenAI chat model a question and returns the answer.", "\u0628\u064A\u0633\u0623\u0644 \u0645\u0648\u062F\u064A\u0644 \u0634\u0627\u062A \u0645\u0646 OpenAI \u0648\u064A\u0631\u062C\u0651\u0639 \u0627\u0644\u0625\u062C\u0627\u0628\u0629.", "text"],
      ["anthropic.chat", "Asks a Claude model a question and returns the answer.", "\u0628\u064A\u0633\u0623\u0644 \u0645\u0648\u062F\u064A\u0644 Claude \u0648\u064A\u0631\u062C\u0651\u0639 \u0627\u0644\u0625\u062C\u0627\u0628\u0629.", "text"],
      ["review.approval", "Pauses the run until a person approves or rejects it.", "\u0628\u064A\u0648\u0642\u0641 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0644\u062D\u062F \u0645\u0627 \u0634\u062E\u0635 \u064A\u0648\u0627\u0641\u0642 \u0623\u0648 \u064A\u0631\u0641\u0636.", "approved or rejected path"],
      ["wait.webhook", "Pauses the run until another system posts to a one-time URL.", "\u0628\u064A\u0648\u0642\u0641 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0644\u062D\u062F \u0645\u0627 \u0633\u064A\u0633\u062A\u0645 \u062A\u0627\u0646\u064A \u064A\u0628\u0639\u062A \u0644\u0631\u0627\u0628\u0637 \u0644\u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629.", "what was posted"],
      ["flow.call", "Runs another workflow (by name or id) with a payload and returns its result.", "\u0628\u064A\u0634\u063A\u0651\u0644 \u0623\u062A\u0645\u062A\u0629 \u062A\u0627\u0646\u064A\u0629 (\u0628\u0627\u0644\u0627\u0633\u0645 \u0623\u0648 \u0627\u0644\u0640ID) \u0628\u0628\u064A\u0627\u0646\u0627\u062A \u0648\u064A\u0631\u062C\u0651\u0639 \u0646\u062A\u064A\u062C\u062A\u0647\u0627.", "result of the other workflow"]
    ];
    var HELP = Object.fromEntries(D.map(([type, en, ar, out]) => [type, { type, en, ar, out }]));
    module.exports = { HELP, list: /* @__PURE__ */ __name(() => D.map(([type]) => HELP[type]), "list") };
  }
});
var require_api = __commonJS({
  "src/api.js"(exports, module) {
    "use strict";
    async function handleApi2(engine, m, seg, query, readJson, actor = "api") {
      const wait = query.get("wait") !== "0";
      const finish2 = /* @__PURE__ */ __name2(async (run, done) => {
        if (wait)
          await done;
        return { status: wait ? 200 : 202, body: run };
      }, "finish2");
      if (seg[0] === "templates") {
        const tpl = require_templates();
        if (!seg[1] && m === "GET")
          return { status: 200, body: { templates: tpl.list() } };
        if (seg[1] && !seg[2] && m === "GET") {
          const t = tpl.get(seg[1]);
          return t ? { status: 200, body: t } : { status: 404, body: { error: "template not found" } };
        }
        if (seg[1] && seg[2] === "use" && m === "POST") {
          const t = tpl.get(seg[1]);
          if (!t)
            return { status: 404, body: { error: "template not found" } };
          const taken = new Set(engine.listWorkflows().map((w) => w.name));
          let name = t.name, n = 1;
          while (taken.has(name))
            name = `${t.name} (${++n})`;
          const wf = engine.createWorkflow({ name, graph: JSON.parse(JSON.stringify(t.graph)) }, actor);
          engine.audit("workflow.from_template", wf.id, { template: t.id }, actor);
          return { status: 201, body: engine.getWorkflow(wf.id) };
        }
      }
      if (seg[0] === "db" && engine.records) {
        if (m !== "GET")
          return { status: 405, body: { error: "method not allowed" } };
        return seg[1] ? { status: 200, body: { records: await engine.records.find(seg[1], {}, Number(query.get("limit")) || 50) } } : { status: 200, body: { collections: await engine.records.collections() } };
      }
      if (seg[0] === "workflows") {
        if (seg[1] === "import" && m === "POST") {
          const b = await readJson();
          const src = b && b.sentrix ? b : { name: b && b.name, graph: b && b.graph };
          if (!src.graph || typeof src.graph !== "object")
            return { status: 400, body: { error: "not a Sentrix workflow file: it needs a graph" } };
          const taken = new Set(engine.listWorkflows().map((w) => w.name));
          let name = String(src.name || "Imported workflow").slice(0, 120), n = 1;
          const base = name;
          while (taken.has(name))
            name = `${base} (${++n})`;
          const wf = engine.createWorkflow({ name, graph: src.graph }, actor);
          if (Array.isArray(src.tags)) {
            try {
              engine.updateWorkflow(wf.id, { tags: src.tags }, actor);
            } catch {
            }
          }
          if (src.alert) {
            try {
              engine.updateWorkflow(wf.id, { alert: src.alert }, actor);
            } catch (e) {
              engine.audit("workflow.import_alert_skipped", wf.id, { reason: e.message }, actor);
            }
          }
          engine.audit("workflow.imported", wf.id, { name }, actor);
          return { status: 201, body: engine.getWorkflow(wf.id) };
        }
        if (seg[1] && seg[2] === "export" && m === "GET") {
          const w = engine.getWorkflow(seg[1]);
          return { status: 200, body: { sentrix: 1, name: w.name, exportedAt: (/* @__PURE__ */ new Date()).toISOString(), graph: w.graph, ...w.tags && w.tags.length ? { tags: w.tags } : {}, ...w.alert ? { alert: w.alert } : {} } };
        }
        if (!seg[1]) {
          if (m === "GET")
            return { status: 200, body: { workflows: engine.listWorkflows() } };
          if (m === "POST")
            return { status: 201, body: engine.createWorkflow(await readJson(), actor) };
        } else {
          const id = seg[1];
          if (!seg[2]) {
            if (m === "GET")
              return { status: 200, body: engine.getWorkflow(id) };
            if (m === "PUT")
              return { status: 200, body: engine.updateWorkflow(id, await readJson(), actor) };
            if (m === "DELETE") {
              engine.deleteWorkflow(id, actor);
              return { status: 200, body: { deleted: id } };
            }
          } else if (m === "GET" && seg[2] === "versions" && seg[3])
            return { status: 200, body: engine.getVersion(id, seg[3]) };
          else if (m === "GET" && seg[2] === "diff")
            return { status: 200, body: engine.diffVersions(id, query.get("from"), query.get("to") || void 0) };
          else if (m === "POST" && seg[2] === "restore") {
            const b = await readJson();
            return { status: 200, body: engine.restoreVersion(id, b.version, actor) };
          } else if (m === "POST" && seg[2] === "duplicate")
            return { status: 201, body: engine.duplicateWorkflow(id, actor) };
          else if (m === "POST" && seg[2] === "archive")
            return { status: 200, body: engine.setArchived(id, true, actor) };
          else if (m === "POST" && seg[2] === "unarchive")
            return { status: 200, body: engine.setArchived(id, false, actor) };
          else if (m === "POST" && seg[2] === "activate")
            return { status: 200, body: engine.setActive(id, true, actor) };
          else if (m === "POST" && seg[2] === "deactivate")
            return { status: 200, body: engine.setActive(id, false, actor) };
          else if (m === "POST" && seg[2] === "run") {
            const body = await readJson();
            const { run, done } = engine.startRun(id, { triggerNodeId: body.triggerNodeId, payload: body.payload || {}, source: "manual", version: body.version, dryRun: body.dryRun === true });
            return finish2(run, done);
          }
        }
      }
      if (seg[0] === "runs") {
        if (!seg[1] && m === "GET")
          return { status: 200, body: { runs: engine.listRuns({ workflowId: query.get("workflowId") || void 0, status: query.get("status") || void 0, source: query.get("source") || void 0, q: query.get("q") || void 0, since: query.get("since") || void 0, limit: Number(query.get("limit")) || 50 }) } };
        if (seg[1] === "export" && m === "GET")
          return { status: 200, body: engine.runsCsv({ workflowId: query.get("workflowId") || void 0, status: query.get("status") || void 0, source: query.get("source") || void 0, q: query.get("q") || void 0 }) };
        if (!seg[1] && m === "DELETE")
          return { status: 200, body: engine.purgeRuns({ olderThanDays: query.get("olderThanDays"), status: query.get("status") || void 0 }, actor) };
        if (seg[1] && !seg[2] && m === "GET") {
          const r = engine.getRun(seg[1]);
          const ex = require_explain().explainRun(r);
          return { status: 200, body: ex ? { ...r, explain: ex } : r };
        }
        if (seg[1] && seg[2] === "cancel" && m === "POST")
          return { status: 200, body: engine.cancelWaiting(seg[1], actor) };
        if (seg[1] && seg[2] === "resume" && m === "POST") {
          const body = await readJson();
          const { run, done } = engine.resumeRun(seg[1], { fromStart: !!body.fromStart }, actor);
          return finish2(run, done);
        }
        if (seg[1] && seg[2] === "decision" && m === "POST") {
          const { run, done } = engine.decide(seg[1], await readJson(), actor);
          return finish2(run, done);
        }
      }
      if (seg[0] === "stats" && m === "GET")
        return { status: 200, body: engine.stats({ days: Math.min(90, Number(query.get("days")) || 7), workflowId: query.get("workflowId") || void 0 }) };
      if (seg[0] === "approvals" && m === "GET")
        return { status: 200, body: { approvals: engine.listApprovals() } };
      if (seg[0] === "audit" && m === "GET")
        return { status: 200, body: { entries: engine.listAudit({ action: query.get("action") || void 0, target: query.get("target") || void 0, limit: Number(query.get("limit")) || 100 }) } };
      if (seg[0] === "node-help" && m === "GET")
        return { status: 200, body: { nodes: require_nodehelp().list() } };
      if (seg[0] === "node-types" && m === "GET")
        return { status: 200, body: { types: [...engine.registry.keys()] } };
      return null;
    }
    __name(handleApi2, "handleApi2");
    __name2(handleApi2, "handleApi2");
    module.exports = { handleApi: handleApi2 };
  }
});
var import_buffer = __toESM(require_buffer());
var import_engine = __toESM(require_engine());
var import_scheduler = __toESM(require_scheduler());
var import_api = __toESM(require_api());
var import_template = __toESM(require_template());
var console_default = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Sentrix console</title><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#06070d"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2"><meta name="mobile-web-app-capable" content="yes"><link rel="icon" href="data:image/webp;base64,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">
<style>
:root{--bg:#06070d;--bg2:#0b0e1a;--fg:#eef1fa;--mut:#9aa4bd;--card:rgba(255,255,255,.05);--bd:rgba(255,255,255,.12);--c1:#9cc4ff;--c2:#5b7cfa;--ok:#34d399;--bad:#fb7185;--warn:#fbbf24}
*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,sans-serif;color:var(--fg);background:radial-gradient(60% 40% at 10% 0,rgba(91,124,250,.25),transparent),var(--bg);min-height:100vh;min-height:100dvh;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)}
header{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 18px;border-bottom:1px solid var(--bd)}
.br{display:flex;gap:10px;align-items:center;font-weight:800;letter-spacing:.16em}.br img{width:34px;height:34px;border-radius:0}
main{display:grid;grid-template-columns:280px 1fr;gap:14px;padding:14px 18px}@media(max-width:800px){main{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--bd);border-radius:14px;padding:12px}h2,h3{margin:0 0 8px;font-size:15px}
button{border:0;border-radius:99px;padding:7px 14px;font-weight:700;cursor:pointer;color:#070a14;background:linear-gradient(110deg,var(--c1),var(--c2))}button.g{background:var(--card);border:1px solid var(--bd);color:var(--fg)}
input,textarea{width:100%;padding:8px 10px;border-radius:10px;border:1px solid var(--bd);background:var(--bg2);color:var(--fg);font:12px ui-monospace,Menlo,monospace}textarea{min-height:150px;resize:vertical}
.wf{padding:9px 10px;border-radius:10px;border:1px solid var(--bd);margin-bottom:6px;cursor:pointer}.wf.sel{border-color:var(--c1);background:rgba(156,196,255,.1)}
.pill{font-size:11px;padding:1px 8px;border-radius:99px;border:1px solid var(--bd)}.succeeded,.ok{color:var(--ok)}.failed,.interrupted{color:var(--bad)}.running,.queued{color:var(--warn)}.skipped{color:var(--mut)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.mut{color:var(--mut)}pre{margin:4px 0;padding:8px;background:var(--bg2);border-radius:8px;overflow:auto;max-height:200px;font-size:11px;white-space:pre-wrap;word-break:break-word}
.step{border-left:3px solid var(--bd);padding:2px 0 2px 10px;margin:8px 0}svg{width:100%;background:var(--bg2);border-radius:10px}
.tabs{display:flex;gap:6px;padding:10px 18px 0;flex-wrap:wrap}.tabs button{background:var(--card);border:1px solid var(--bd);color:var(--fg)}.tabs button.on{background:linear-gradient(110deg,var(--c1),var(--c2));color:#070a14}#view{padding:14px 18px;display:none}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}.big{font-size:24px;font-weight:800}.bars{display:flex;gap:4px;align-items:flex-end;height:90px}.bars div{flex:1;background:var(--c2);border-radius:4px 4px 0 0;min-height:2px;position:relative}.bars div i{position:absolute;bottom:0;left:0;right:0;background:var(--bad);display:block}table{width:100%;border-collapse:collapse;font-size:12px}td,th{text-align:left;padding:5px 6px;border-bottom:1px solid var(--bd)}.waiting{color:var(--warn)}.resolved{color:var(--mut)}
.ed{display:grid;grid-template-columns:1fr 260px;gap:10px}@media(max-width:800px){.ed{grid-template-columns:1fr}}
#cv{width:100%;height:auto;min-height:200px;touch-action:none;cursor:default;border:1px solid var(--bd)}.nd{cursor:grab}.port{cursor:crosshair}.insp{display:grid;gap:6px;align-content:start}label{display:grid;gap:3px;font-size:12px;color:var(--mut)}select{padding:7px;border-radius:10px;border:1px solid var(--bd);background:var(--bg2);color:var(--fg)}
@media(max-width:800px){header{padding:10px}main,#view{padding:10px}.tabs{padding:8px 10px 0;overflow-x:auto;flex-wrap:nowrap}.tabs button{flex:none}input,textarea,select{font-size:16px}button{padding:10px 14px;min-height:42px}table{display:block;overflow-x:auto;white-space:nowrap}header .row,header .row input{width:100%!important}.row input,.row select{flex:1 1 140px;min-width:0}#cv{min-height:260px}.ed{grid-template-columns:1fr}.cards{grid-template-columns:repeat(2,1fr)}.big{font-size:20px}.nd{touch-action:none}h2{word-break:break-word}.card{padding:10px}}
html,body{max-width:100%;overflow-x:hidden}pre{max-width:100%}
html[dir=rtl] body{text-align:right}html[dir=rtl] td,html[dir=rtl] th{text-align:right}html[dir=rtl] svg,html[dir=rtl] #cv{direction:ltr}html[dir=rtl] pre,html[dir=rtl] textarea,html[dir=rtl] input[type=text],html[dir=rtl] input:not([type]),html[dir=rtl] input[type=password],html[dir=rtl] input[type=number]{direction:ltr;text-align:left}html[dir=rtl] .pill{direction:rtl}html[dir=rtl] .tabs{direction:rtl}html[dir=rtl] .bars{direction:ltr}
a{color:#8fb4ff;font-weight:600}
</style><script src="/sentrix-open.js" data-mark="/sentrix-mark.png" data-bg="#06070d"><\/script></head><body><div id="sx-open" aria-hidden="true"><style>#sx-open{position:fixed;inset:0;z-index:2147483000;background:#06070d;overflow:hidden;opacity:1;pointer-events:none;isolation:isolate;contain:paint}#sx-open .sx-fill{position:absolute;inset:0;background:#06070d}#sx-open .sx-box{position:absolute;left:50%;top:50%;width:29.6vmin;height:calc(29.6vmin*311/451);margin:calc(-10.2vmin) 0 0 calc(-14.8vmin)}#sx-open .sx-mk{position:absolute;inset:0;background:url(data:image/webp;base64,UklGRqwuAABXRUJQVlA4WAoAAAAQAAAA/wAAsAAAQUxQSAAYAAAB/yckSPD/eGtEpO4TEBtJDtvc/W0IMhD7L5gvQu4gov8ToNatbrd32iN+5S22zUsuTJcOjtwxJe3OzXNnQFovhmjdYBu0clpA1dNl2x5gM5JkHZP5shPbBtxWYmlWdc/TGWj2fmsvDNjeXd13Vh3wWdXhH+w0BqS1PnhS3gYYdlKlZkCTpPyICdh2leasqgJJyjGXxMvaUrXY9pG9JQHYf4mkpo6zGg3LSQN3u5N1CRfJ2/0Yo/vP+YHkXj/8Dr6wbVvkNtq246xqELNMkjGGcOxkngkNM7zMzMzMzMyrDzNTJsMTejMTeBI7ThwwgyywZbHUWHUutKzuvqulrEbEBJBRgYF4uDffNTKeS51W65WllbVytWwAmQ+zwoBU2PXwo/uGh4eHGmq10tLywsL81Hpt/saC1eAPKxD39IwdHZt46N49vcWIu9tJrbRSrs6/+WtvrTeA3PnU4G1EeafFBx46tG/vkdHebmGzVYHAXjv9/CtXyqVStQLqZBJbVWOnkzT86UeidO/TR3uLsWSDaBRuANMo1qZnVhdm5y+/cw3UqQREuXyhoKRccUrnFzDyF158MFZXHmMQgBrubja3BEmtvHDm148WkDqRIL9777H7j46NRrXpqdJqnJOo1lHHEhp56G/8VjUPNghAtNhgAKHqlZ/8PYOApE5D155Hnjr5wPFDXQWllbXSxoG9wyMjuj2NOhUDX/qP356pJ4BAtN9gQKXf+ucfHYoAqYOI/OEnnzyyb6xgGgWM792zZ9fenhsFkDqNJPLjv/dPH+uRtVmgDYblC2fPvn21B7tjmK5jH3tisrc7AhCYRjmtLL7z7DcupQh3Etvs/71PPz2BEYiQDSDStdkLf+JUL+oQYvjQPQeHYzbfQqOShVe/8fKFdaQOosFdfUc/P6xUACJwgyGCT3z+wQKd0cQHD/RFoAZxdzeAWLnw4q++VnHHkPf+xb/zYKwUIbJpMLh3JDFW5gSl1d4CCETzBiPVz/7Sd4c6hGA2+tInB40gM2CANPGBI0UyLpHf1VMxAkRLDYZo/fIfPYTVAVDPykqUWiCybaTc5Cc+ezyXKcH4kaODEiBabsDSvcdGQVkTw1+8r5dG0RkHTn76S/ksMfDUvzrWL9N2g63Dj4+ScdH3186MCNE5Tf9znwBlJTrxd74z10WYBueOnhrDypAprkZdKZ3TgKktJzmsbPSdODYUoTAwIo0nD2FlJzdxf1cddRDAAKOPnsjj8JRupL05E64AtP+hXlBG6v3Hd8cA6iQYlL//Kw/3ELyYu75uBCiQRsHgoXHSTIjZpSKd2GANHSiUUWCULs7RKAJPux8+NYAzgJfW3JE2NQvTBQLX1FQZE7oA4kMP16TARP5I1aJDC0Sl+sdHghK731oQ2ZSTwdlS7LAofOFH63R2FT74qz0oHHj6vSrgLADxze+RBqXup58pGVAHw37zswpHDP69OZkMr/QTsDx2eC0Rnd5UXz1jKRByTz9eBZwNARzYE45Z0mjNAncyA9HN12qkDkLs+vyEya7BLJ0PBm+UIwDR0QUklQc+eygXyJEnCllCIJbWFMjazXIVsy0qOvy7ftcj3ah95B6+F+PsgATfnI3SAMS5V0tmWzSYwuSRA6btYvQzQybrZuUaQejVGwDeBhplp5NR2jbipx5zijMGsW6gtom9r5fEdikAT548ELer8PiXSUX2U869jtv3hcvytgECek9+dn+bip/4Hb2pcfYQv74SuT1KBx9ZEdupAXIrM45ap2Tgo0eLdEZTukibHT8xJONtZFMtvL1E2jLm18YKqDOQRq/+ZuS2xI+cLLMdJ/MeoNViplpEoM6g9f9Tac/EJxcM3n5gfF/UKrjdmwdEh4yWutWOiUfW05TtOReVa6gVov9OHhBt91bUDsNwv1Fr5IHPD28YvO0YcLoxs4Rb8qDziLZ7SzJSG5ycn8ZpS2D/fdXUbMcClM4tF2jl2N/vjUDtMYAaLMAokVBrAM1e7N8Xt2gyT8o2nnSPRagJ0fun3uxBtNcAaXnl5tRyUh84sWc0rnWRRKg1htpq4dSTPagFV99NBNq2TN4XlvDWqHfdM0aI6fqVZ/7f+9PrlHjoD/yfP/qxf37DSR27FUD+YHL27TJuSr6+mGP7NsDGb75sbUks5MZj43ZZrG5cfKPOpnsKwOPfTQyoFYau/ufO12heG5freaTsuAkFhwB9+0dK8paqU+4ixKi/pzeHNjNRHNHzB14Bt0oH9hA1J0pJgawaDCCwwNxdgEIBHF366Wm2xJ2pOAqhdmu+WMRsLgERTK4QtwTJB//s7lRNQX1vL8qEAUeAU5Ah0l1sRMCG2ge38mxRvj6TA7fLtdnXzpRoWjnWv7GIWwEUfvfvyFlNFRYGIrJprHRj8c6t6RV3uUquf6S3VqnEo5O7emQUlGpdu4TuQlJWDrVDDbA4V6WVYnFKtNjjj/bQrJjYKCAUnsGsn/7muZk7i2VypESF3q56tRoP3/PQRz+yOzI4kEYXubIF9x8eF22Wugd7hVoCMUS4BYLoQH9T5H5nITIidIPh9jd/5LUSrew68MXf+0M9GOwgDI6Wny0gNWj06GRRaoeA7iP39tByGwx2M43HTjR33yN9iNANJuLmsy8aqRWm+9Qf/OJgziBw+xCQnPuVa3VA1NJyanB7oq5CRa1DINNCiYGedbQ1He3Pm9AFqH7x7dfPCJlWCjP2VN9AXx4Eat+mtbnVtFwyPVeqhvYg5fsKJat1GLCaA8cThQpbz+0qCxQY2JXrP/b6Gu3V2mouV+gmUGPFQ+O5m7d49FyNNgvU112umLaK3pyFmpH7eletLcjx0AaIoA2Kyh9cuUybZdYWr62NjucBtw+QVSxMTU/8sWm7TeDciBetNjmu5FKaFURFj3oLEPfURNimcf12Dak9IFhfSk8cFwYHAJh1n/p9VYHaI7rHcjXaHaXH7k2jZpCUH/jyENrCWK8dlkH1mfkaMgFK1IYfXrVEiALh4sQRg2mjgKjHa1abRPwHT1Qj0NaAXPdnPpLzXRyfrBK4IU6uLBKsoHD6/DoGtW1TEUe0CUQxt7BOu+WP/uFkllaq56EH+9Am8uiDG1ZgjsZ2E/jsmcs1RLCizQLEwgIBfOXU1dfWci1w7uChfjZ3/mSUpigkQ3KyPzBRXe/vczhtNzB03yhqH8dv/NwvzfbhJoTo3zewmbz/5HIqQjaOZp4i/Nz9D+cMuAMY0z26OzYB6sVnf3C9ECNvqTEaHpcbYP9wmhK6LzxuBceeT01IgLIHSg6OEKp8a71LNCmIBgbY1NFQSliG+ndemDTBO9pfWEjojNbsiR4UCJRz413NgKLBseImkDOgcIx57UfnRCanX5vrCIbkzAHCFd0Tw8JNWCNHBxHI+YEyiICtja9dIaPprTvexNnCKp0dsAKqD43laVYevH8SA4xObBB4dO0lKSMirZQSTLYNun02NgGXF9TdFOTve2KATUadxgEZrX/tGlnBJOsLFQTKEJBc/ACF5FvLvbK3JMSuR/cgYKCACdnR+TdQmhXAy9UcmTZm/rnbYZEU9qfCW2nsmpzAQG9K6NMm2x4ciTHYGQHSi6frBC0G76tgmnR+4t5BBFEc3EYhW6Iw0oMAlAkDK5cuosAKx0ti64Joz2P7AFIJhZXE2cLkc4vLiUxWnVx/63Zw+ftqbgLk/hOHI4MRAVuk+biaLaB+6aWL9QaHZ9Dqm6+L4A+s07zi8T05oJAS+Ep9LM0cpfffWWnIoCGdfuEWwSeD81YTwlEhNtBXDaz2ymov2RelSj3Nysa59wle9C2apkUUARQTFI6Jbn+rAM5cY+X2igGFZczsc3NZ6C/RvBXHwspHhH1zEZkOaNKZ63UBDgpI3nuNLJZXkuag0BOBinFYvtVNp1RSG+4VgMMxZu31qygD9VIKbkLu2dMFFGIHVV/r7RgQjU10GUDBAPUb7y1nIsK0MDeYh7gvR7gmKq8OdhBHg+t3jMEBLb532WQxKSe4CUHcHUNhNB8QaHG2iDsGaPrKWpVGh1K79vYMysLGrTWrCXDUFUO+P3JIzC+hTkJt9cKZZTDBVmfOLZFBU55atJtCsUARYa+bzirm3pwp1aVg6muzt63woHZjpk4rTfi1qMNgatXz760aUBCk+dnbWRArC3U1ZwuivMKK407T2P3Ej6/IhJlbnXvlOg4P0mqNFqaGuCewvhG58xD9gQuEGmn52ZetLEg0L+oNMYGN5+m8EZ94Ixi08LVvbJCJXAuMU8KP8upA0idPByNKF6bycgZabAMKy2nUieB3XAhEYDR+fH8/Di5J1YpN7aCUrtc70d5/eycQBFJx90OPjSk4x3ErBFRXwiKqpx1H9P65t+tWGJuavonxXimwfDHXnARQnq8rJBfGih2HwmefKaWEKgBhaS0NyhrqpnkTRVCdLuOA6NnbhTpM9JE/8mgBUBggGr0xu4EDIjc2GDUnp0CyVBbBSnSPFOisYvyLnx4DRLgCSJK4oHBEYWwwdlM4NbhUA4cCxEo6jHXvE3tjkcFcIZ9aoUDU0xvRtBUJeaVM0LVShxEDTz5QABSWAbxyeQEHo2IBNQUCKJXCsqPOAoP3jSOCF0BpJukl2PxgF25BJKC86qByQ12dJt8XAwpt82j/0SIKpDBUQE3JNM7frCuk/MHjsTtLrighwjeYnr4bcShRTqBmUNpw8+y67HCio58cQx1E9AxEJqty8sY9KJBIpmkTg1m/sAQ4nD2PTtJJ/f5PXI3sbAgc3X51DgeglVduRmoOIoHSqTkTctcDp4pWpxBdd25URUY29excd4TaxuKVauRWSAA33t6QQxHyvk9O0jnzX5RNdg3U9dh9edqf7y6iFigfg5l9YVqEXDwx0THE8T8YAc7MpvHhE+M9uC2ieGh/gZbmIkCVS7MOR6CB/o5B7rMPRibzUWFsPE87RTJ2sI+WOklpXF8PqDGX7xRi/FO9IvtyrN7+dlBLdg1FAjVh8EZ1k3otJGEKkTsD0WOP2DhzmGRod05qlSgVhvOAaFr1+comyXqicIDiaJ6OKMY/M2rTCUWxOy0ZtUSqFff0Ilpo1q9tbFJaT8EBde/uRp3AuUe668adoPHmM6crSE3JTs68vi7T2rl3K5us3y5jgpX7Tx2hM9537LZT2u672G6dGiqX3l9aqwHyFmSinu6pqZRWGjx9zQKzcX2ZoPOnnuqxOsDBx5fqltti7mpE25W6V5WkWgNhQJjinkf/yON9qcDNYUrXFtm0fHU+KDH+ySe6nL2Bz+frqWnPpgaD3DaT6xvetav78vXZOiBDbvLpTz/5pckcLRZz7y5tIt+Yc0hQPPnVk3HW5EP31FObtttprVytq38Ttc4giPtGd98499zphUqaxoX+R770qRM9EW6NoXrhjTVM4/pqonAE7H30yV0oW+gIpKC2GNK1W6XSwgo9+yoWbRUgULG2evnM5dnV0tCefQ8/NJLDArUCq3TugsWmteU6AQt67jvWT9bj4Tog2mlg9c3/P50sLxV3PbRSs9sCEkgGl8vrpbTYX+zKyQLR6jtn5/Fm63dq4GAAj50YyZgc91ZAtNnpmWeeXyGpq+vwXDkXt2mLlozAtDm9eLbKpqLrb87IBKX5Z87gDFmVn/jZilLa7HjmhT7uulLbPbyJ2yLRaBrVoFbZKr9zDW0C0VffNDgcA9ferSlL3P6Z08Ltsai/uYo2E137+6qIDrpwcR1vJg78v2WMHUpjevl8kiGiW2+t0S4cLV/ovxuOCjPvzFRtUGfwjQtVthh9+s06JlxjLb+3kqGug7k1tQ/urOTYqm9+79vXEkRnVPXqTetuov/n308IvbJcyUxuz/F+mzZbcKcqbQUvXSztiumIhtUrC2xV/MYvzckBGdDS9QrOglamKApwe4DqTIGtSUx8soA6gLEXb5a2hGa/cz4lZAHJ7Tt1ZYGzL66ZtluOFm4M0az7PtMd4+yBkoW5Ct4Ss9fKCgkDnp1yFlbPXjVtN1CdWo5wE+iBfGrUAbw+v1pny4LJg3mHBFjlqdUMaPFGDVCbACnZsGhSDN8/XK/h7MX5KzfQlqA2dKwXKShQtZQGZhJFFcC011i1O9NrtDK/MrsRk/koX/qtCk3KxXuGEaHbPYM4JAqu5uT2gfLLF27R2pVphmIEOCNC5KKVS6gZyj3DEWEboHtvPygUkds1aBOiGdi4naolIp2cTGo2oGwAcXd5XjRfWS0WpKAQQG5wbxcoCFMu9eQJdX+uKlo90jWznAjAWRCi0LWySPNisVSUQQFt6tyhyTxWACJdWRaA2mZU249bZtbO31itJgDKABDlN+6kag5VF+oxGRRR7+EH+0BqF8lKJSFEG7Oyr07LgI0bl2eXU5FFIxXixQ1au3RzXQgFBnj8c588kQfUBlmDA5VEQWx6bTftFOnq7Y1CzqDQDI4LpRVa3feXLslksufwC795+tatVLhV9D72hSMxAgeRzP7gEmoDiGT0wLBE6AI8cHICtUic+PkamZSdTL/3yjfPlEBbsO5mdh39xL1dGETbjbX4ze/HtFmMP3y4C8BBgaJi156iaVn331iM7OAkQKrPvf7MK1Mr3sKWJ/9ofxcWodbe+e4ybXfu+L3DEY0Oyt0TedN68blZwA4MEBhV5y6eefXsYqpcd2+c5vJJTT2Koor2fuorNoEa6+o352i/6B5QrQ4mXAHRoeNdqB1HL9TIqMFEVOfOXdxQ73BPPqeikqhbubgSje0qoEAEVF/+Pmofpj57+sVrNSucxvSx3bRT9L86jcEZwICRKFcd5yNFSGwxBRSIo9sv3QkCKL/ziy/cIVg3+OKhnNsBeum5qdRk1hiEDKZJIcK9+KrkMPDydKkQYcBuk9l09lt52v3Wj/3mlMEZAUxrRcjJW+8jApUoTIyCaDZNmzFgVLv6re/T/tzD/2MmTdLsZN+6/epiOCAde2J3Vy5CgADbSWonFkJ3aZQXryyIIJ94fvsyqPzqacKO+7rTXF8hRiBwmtjnXjGNTiNAYNVnT3/39AYhij0/XEtTb09gX/7mcmC4ssTI+EQeBCT2i39i98hfeXTfgxMRkNqAfes7z18qEUjXP1xME+xtycy/8D4KTFQrhT1P3jciIPX83xugMX/g/uLuo19WSmOydKOMwgB95Q2nBm8/huTccwnBSySc/PzHD/bFaXT7d0AcKSKl8ZEPlChd28hFiHDH/u6ZJbMtW+svn0fBNTp34KmnDvd2p18lFo2SsJKTH+jOOy9eATsgxr/0Hy57W4LbL6+TTZmuXSOFnhtEbD168NSrZ59/c5ng9zxbAXubMSSX3kLZAJlG0ezZ3/lfpxZTQpf46Je7U7ZfLb9+MzughhZGgIJD7PvChLW9GOyZN9fpvBKZ1KGJarq9NFavnq92oMzmo9n1Bm0XBnvh4hTaMVCvDA1HgLcJMEuvnGYHIbrvPVJg2zT2/EvfXWYnaXr6qst1bQ/GrD/3TMpOs/7+s+/VAHU8A8n5Z1fYeap/arTH20Djre9cQTsORUz+nuOpsDvf4guvsBOVRv7Ix2O2wXTlWy/HOxLQIw/WqxjUqdygdP6liJ1qMT17NZHo4IbuPqMdC+ULtd1dNrhTQdo/hLxzwQceGkAA7kiqLC46NjtY0TVYurVSw3RiJXNnz80n7HSLD/3x1a7hojZRxzDY6cqZN+bZCecXjz62J0IA6hQgyPt2Ge2E4OSXH+rTJoA6BFHPYC8yO+Oe+x8eI40kC1D2nKYk1SjPDjrXn1u+vVJTTghAWbIcx1FardfxDopkbfr99zaivqGcLBqVEYO19q9+dG5K7LTL89Nr9bFd+WIOI0BZMGBWLv3V3/7yFDttCVyOl67n+hVFtlOH5zS1SYvfo/pejR25QF0P/Kn/fuL4oTxAEimoFNuee/ZfnVTjjgwEFPbuu+/RU0OL8b27DCgM24p45yf+2T/5ByfY6YvGXYVbuv8f/AGjTdQemwi48l/GgDzSDg+E2bTnV78AKSBSFLXE2IrgztR7rzx7AcUR4kOhGpQ+8ds+enIkEnYEqWwEAgxYRDTWXvn1712/A5EE4sOkzOjHP3Ni3+Bo/tzQyAB3t9g8veXLs2df+cEqKHLKh09hcrt2d5/s+pnC5LH6vvtzD/ZpX1HrM8TTl+ffWX43mV0FImw+pEopWx/OR8d6tHgFra+xeYTNh1khMELYmC1KwhizcwVWUDgghhYAAFBsAJ0BKgABsQA+YSqRRaQipCWstNtgsAwJTdwYAAx6VDXX6F/wvOzt3+44ctG8OrzEPGV9hX7i+r/9ovVy/3P6d/AH0AP156zH+zf7L2Cf4n/ivTp/bf4LP23/ab4DP5R/gf//7AHoAcCR+J3h//j/ta7Uv2t7dZy38mRv8BT2HvyYBv0fvA9aq9e8XLxlaAv5X/6v96/Kr6Vv73/5eXT85/0f7WfAP/KP63/1f8H7XXsD/br2IP1s/7aI3GYcw02a3pP2WwKA5D32nytTZBR+Loy90wTDGsUlKDY+flPuqa941ysb/8excoxkgZL62/9G6GxWyPcUnamhkNWHJVmYbTyoGecBpsQ2mxOrlP8ug3iVU9Wrj6ycOZZP44hG5bh6p5FLHU9dVSXRrosTTrZc4r4ZMrcUewkVdaeAQWKBJ8ArtTnme2hhOqISrUOjV7a1lxJK7QoDjFD93c7HU7aS5hMtvNHyJx22zOdZrN9EVM4JGsctKhPCfQ3AodHu/j0EihX7oFLVXwLRPIIajuM0BW7vjKEfDWuvGFKIFUmfej1gwsHyZFfXcqBhq0N+K1z2xppZNOMSF/giOueoO8GqnfsoFGpRpvu0jrwz+WfhGipoOjgwTc1oEu0kaAwlyJ0nsQOI3J/159rQsUxrOS47MfZPgEnRlxPjmBez032OjT9ZicE+iaXsorca/amZya+/GmQgTs9GJ3Pry6Dy8jAVAYG+tKYOu2X9FFftCk7pYWcOfe7Ick6mmX/1l5XCG6hhrxI35V+2ONKbn6Rn2XX+hleW/BDPHdTexzZEen+Hzy/Ht+MthWg79PTGn+ueB/DqW8MTerY/v+lNUM5QUm6FYFoJoP0cZbcuh68gLJB44aN4e4uUiXgK8z7a492rc9nRC1zfXD/niQKs6rzuq8Jd3g0KvrtAPyHzlUQZVNH3h1o5wjX0TRrk+HCEIbILXNR8yX2npvBFdVf9ykyv/mPXRq53McHL7EIVXYtDMfotyKA1nnpetwHypKtbJOnn4PbG6wHmpDjvrvuO6XUtJr3ZjEYDCn2oax6FBsHE7rHl62UeBIZsDBRo+mtQgxN540/EKQvVrZj1N2mOa05wHoJmx0/bPYiJ90b08brT0gZns0VEFujTAyXTP0EX/ivye2GscYsaCWRd3m3QAP7cLE/WloZjeBFWz/cINQ7mm9gdom1KYMF4FRZ9x8rcZmfrXiKfkt0iiVp3yV+R6QJfXHhvLR+Z1YEZx4v1DVYSq+KTCx0YtfcmwTrYI4eVaR9khcaW3sh6BKMX5WcE1HPl/OxRUY7JQyxDFVAlZBu2fiO5W5BMBNiY/2LsJOiRObZ00euN9jvyB+AtD5q+CjMgrRvuRkkniQlzZJNxUIugJywkxnGNXzBIzydHLQ1xRvfqyAR4mCVj8MwWVjDVfY3zm58qbuJRKMva/Ib9zc03fifN33J98MhP73pwII7TVi8KWx3omHiYoTiv1EjXcwaNceZrUPW04K/MORLt/mBID0F3oGa33pmmBHVb7gmT004F14GhThAtedm9Z/RuVg47HhRidQrcRQ0HTm9WDI8bSJQAH+rjrQEr+5SM5TmJQyV7y6/u3CI4MWW6vbD5clP95E+8cPFgDQ4LGI9Pd4CsAk4ztTDU5+RoT+zez90Ofd97VA+0LYjrHafTi9T6uLLUkb6C7ko7AHZ/iDbX7UZEPslCNAwhJf/BYxopwb/F+rhH8d4Nvj/PQsUmO1W3L+wcrG0eFi2Po62rAB6NQc3kbzGPgH1i4WTVeSCLl5mfi78cG+dfGOfBo8X4DMZn/hevHvh/lR85Vzbv3SpymnPEKAG8sHIN1PJBR/C7S2JY2byysyB5ajl+8TKRKy/Rs7p1yiZcLm2J//8MV//w1l//8MaATBRkmDzGPZGkoeIlXgMTWWQW6Iub9QHnZysdlo78CvOqvqxJ99eEeCivLJg9Hs+EVr6NHLW26GvcUmmUujPjGJ6aHLMhYGsHYteiwcW09+Cv/5kQ/IbgEJMvFluJVBnlLpBi6ZnidqtGySLjv7jRuWbO4kx2J+Yia4w20PdKAv3WydQrNPNcp5ZVkU3XnfDZRYpS/1Aqe/iu9gm6cqS27n3VT7Tuqa9XTPw7TJyDj3uQiZvR3M4PyCDoIPhoaVC6Jq3RsAF2zV8EEUCuAH2mZpe/glClKmeDD3ozT6mIqdn4dn4U4fqXljMoRAHiTNYOaGFoqcpTuJ+8XMN6iEW9U0xegYsgk5pSb039pDE6zOHPTX/PJIjJOQFOX+YduZJxSQGr4V7kNDpl0Ie3tgNAm9w4f02Q+s/hAEElj3dC6RxoGSKDeTIPeynSIhSTig/+5cdu+S3D7s2Y0pJICMm3v/yTb9IXYirdvjl+raLoeN0ZsHbmlztF+YEXbzCvOgJ9pQAMtR5Kl8TwTAnqBniX20bf7G0eJ2CQSaTzzLSiXmb5KGr53hiwem+UV6ctGValM8vVQ+l2pnqb7qJtZftiMubkAlwky0TQ4aampwMCGfGaOhTS6f6LV/khIILh41TsFmAvymQ029/vWnVD25KKjfw7+nHWISk8NWYO4EMHsuzzDRn3dujMY8CKTZdbbxzAvv6wIlOk6zOXF9DSjzgOzrhGm5iteZp/hpzkT6w4wzymGURhgqebKBpYCuNExxVv+gU4e4bWvrljSR6fE6AdFKDoAt/R3ED6xytgky4+A3J5RzvuISVe06zrcK3vMsrIi1LqYwHyHPxC5xJYXI3tSctCR8K221T96SevxDDSlE7TnB8OlJH5D3Tx+ZsaYyh17VMPjCuEo2NALmtA96NdKUUYTUoLnTcoROtzDz+B0Bng1J8/B8HrtsEh1zd5AEJpg3UGdlbwYGOvHHe2k/7CxqM81MWmTw8RtKfDDRVmY4GlV/PTWv9pkasZhXAk3+CBBjlxq270h0IYJxhZmtoIQfivsXmqVSmMhfl0fTRZzaS5zyEGNC5Oos89PmIR/MhhuyyaNKNg62wvLegt5hQa/VK/+vwu2T6QG57hfjhz2ucDGYnUB//GKXYmlt9CxeOPe/F0j0bC78sKdyI2+0z1j2TKA1qH/+atUttlRXYCBkzWelqVdSdbiQYM4AES9xr2E9XdTQqodzW5Blgx5pA9WRLT1cVEdcgj9XtK2iPQ+m30ofFPeeYe7QAjIiNCXpyClM1XKSOMVcF9EBfUiP0d2cAbXMGBXjvAUmVOkyjdQzDb9SeJCIhgwZtO7O2wr7Pv37eyqZDAE8VC+ywbceG/g2by/w86axncOtsf0LWdE7TViYTyPN4bPVVrpN/vNEwDRSO6YSjv/DDzx5yleLerNpsTJ9YZRDpG2raK91pYsedLpQL0VbpiWtEG8F/Ka6JR09y+0aEoHaClT3x3Voe3jAukyKX7RYoZPWX672p01Ome1N2Vow1uJy6Qyvp0f62wrfrYHYNiNfF5AXWMX8RDrxHkeIFo081gvWNmx4bOIDQbhHiRqyAKm50bEoungjCpe9XhQrBrwFz1BQ6c2/MgjuwQ8No8x6LN2xEPKg537/3i/t5v57G4Sd6ge4zU1LwkVYNgFOL/FJOqldpg52Bm/TP0K/KnPjZRWVrwoQRNJF+1KCDlXLG2acMDJhcLoDLnqKvJD+B//GuiPo9af2IEJB3rZH7P9swxUOXF4nIA0hGR/9JOO+I8iDjGZKnGBY+FGzSF4gm5AV9lPqnUmXvuW2csXPVwG/1u4VPLxx4iGUB8IxcIitcRqBBpkVEhvxsNlZteiUZ5hVTW+rRBunDf2rVCmfCJjnm2/kKAMymhKOuedX9zyLetm6wG49904lwQJirZjdJJbhKXtviRSJ97In0YzRg+7mu2bhdoB/wlA+XMir+rDGNSPiGVwNutNF1uqzTFsQS3I6zT0Be9jzGyqOaj+hE/9S2KO155XSkOrIhyG1F2NLJvPFhyI8Yxn6+S5cFD9MgPPuBfRvQ+vCt5dCjDOGtoC0dQVU6C9Al6Ly83BWbFF83u+nwog57FCgQ5hN86E4/7RHbL97GS6VzUAcLQ7tQbc8QOcqEcD0zcCbGBMjEPEIT8DqwsiTrU33UxDmOxFlwAAAgoNLQZqkAliOw+i92+s+r852nRVbv4Ra+VKME3+e88S8WfJBDIhqS55vi47I9BapAZyvmsYOGkCQ0fW1XBx/DT4ehRvy3+X7YnLztrrI9rKB8poK8z0bDtgXqPneVMoR2vGbrqfynewOWzHwrPUWn79xTe0C89WOS1m49inXa5qtNh6xPOi9Q/AJxDppx39pPUuzh/CnabXFomAE5Q4pPV9/A69RUQADbjr8wDqRHPFRT1Tehj4CMl4L8V4+FA7KIWT/4ToatQHMabnpTKIlne1XcUwXRYSaiI8+DmOWDNNQC+S8Q0B2fTu/mWk2uru5IMz5FV+4V4l0FoXhYrVvCtZYaBj71y9UHQjqDZJK7uOZL1pRLS8Tz+2NDMCXE0VzG5F0PyUpyp5XXKn9aucApTYX9XKUKKjRodRDym01bZ0k1pyYsMOd61AyzsM7odwrNGtb7T61sR/ozJVVj39pM9HEfRQs9+XU6CQCWsixitNOVJuAc6FiHnHWG2xEgDinT9ATKJ7SxLbcIxYOfYCPBLbkPMwkd86l4TYWCqQMgUKfKaVqKFpfwCzwLaIE22lR+DBbkjiszluqaqccb853WwIWYsf6lG0lu7egbfMciKSOlvDD4sj6AsLx5KBXrDjlRrzuicoNbS4KXnPkfrHNRsvaFpw/taVHB/Jrs9VzWMBkn9FQz5Ne//9VAaIPLtJptj10S9nLgVF7vV1B++cFAjhcmcJYznc0KW2LL8TuaHV5gSsMNVlhJBv3VGVXQexPYcUCCy+EWAbizJ4FjJu2XUlau7XLtwN1leHMQsOjdM0UILNemOZn29FHfLH3UQDwure+CoATIs+zdDeir8DnR7qe1+ayTt+Pxp7vZ+nvdhR5CpPCKEbhwO4T9pLDziXGl6gQGmKg9zjYMEqPocXwaGN3U6FIP8OXNUPHIh2ofp3TiJDu8HRfXIwRdA+wW+C+RuwCivMHpkeKMx5QaXHXeej0k0Ty3d8nYbTD7WEg3sAfzmy6VGI/MSQyUGwretmxP3zj3U6Hfy0ffXoc/hf3nWTU+3+2Aij8zsjAp1i48b1zZNKM762ypMbatl0IjWrRxw+2yUYmyWx2udUDutSaFRGuNmtSBi8Y7XOQVpQbIxTngpK3B5stWcduetXaHXAnLkJIuooPZo+QVJHmR6CKpfTxKGisxJjUODLxtnB2CLh4kCMYyd2AO7Dn/JonZwTMCA/p/2QmrIY/LYvW2z7+BzObcCdoev3ktFO9qx8CGjHfa8rIA0bDQMBG3D/A0NmKA2SH3mQAUBq5KlBqLkS5IpcAQFY1P217y6mCb8UwID9guTLg5B22pGCmLWdlyWQy++BI36/KOymb0aE+nBRnqTnudXvFnNusyfkL3CpyKMRyHsjhNvUOJ18H59mAeyMSntOdiJI2FDl697MTIo+di3yrySDpL/knkOOcv7uFRNUpdHdhCiDiOSlNe6vO95Kch9Pagw7q4H3i+Ao3yiavSVM9brPKlp25Xe0e/Ww8/5jntvF9l9l8sdodi8lIZTTe7OIbB/n3sDyyzaux3Ji1U7q3FY0aCX9rCmiMKI7cKRyCrgtYkMLAw20uPKGmP6mmL6Y6U1GnAfoEiQ8f3zr/GKc5cO1HJyYo9jFiqA2kQ9eHWpsrZMskcaU3w108deTKq5+yB6IluU6ZPoR+zmCO8L7mHLPN/5qI+CdA3ItjuoyGmWadDi9knpzCf255NRizg9eDxnVvmJx4JPlhkdI7UMl5Oo5jbRFcDEksjfdb7TKRaGRd5537K/V+Yz5NvFgxdQk9xHJt/tTuAlOtRoMd3hLnrFTwhupUdIDP8+IOLOoibgo9lSEKDuxkWnbe8wIbc5/9WTrjTHvcE8eI4OB2mbok7AAmCqKJbfeX4o/mQiejh2GlOYaDwyBmHNiPhiVhu6Vx7C9sPx0T27YpzyFsGxaglCv58m8Iujg2GELD2hWI3nwyd6JDy9VrfCPu0DETgWsptsXHquVbA8JCrcYN5d0pbssXJXfjkGG36+Nr/9Ow+2sBjhymuxwENJ+pbPIObdZ30oD+W3Yrx0MhWph8DIDTVzQ2icvdO1uhcd3TqMt6NNRfHaKxS81zdYuyaCKjtYL0SASQgVwm/gEx4YQxscd4+BL1f2d93f01+Bef/UWJh/ETmBl1gXW87SzRxpE/lFCTW05biGH9uwCgv94g7/3tupYmWCTw6gxB8gePNa43AR+/gY9AjJc7FZDpMwg69j4G9qnCUUj/Wr2om/4xnOQzmgbfaXb5mbjN0Ih2NWiCiBJjSOwSbt3tl1F4PJZI5XTb345/4fYyaED8LK4VVbZcOR9sEQj9igzudnkCq8ywT9Wx4iS5uhN1q88ZtkzGwot3Z8xfdSmH8AmrYn+HK97lfqdEqLp3UH6TwYu0+dR6Suw3lEC41ZTFsQ6N98DGG+jk8VBd4XH1/y+x9u/xC8dRsFfs2KlLwWwo3BQL4GW/e3HSmU3TkTGP2zG+syGPsu4phg3sQmOSUBxza90Yl+y+wPGkE05sKrYGjfla8tCEWi+Te909dk4N1nIg+f4UDBVTailxCBzbhjzEyloPqJ2+YtyjLSuA9Og/QzZY4tdR1wKhRNDIxvjLt0xehfqJU56qT/HMboP4ZNMUkWHjA7cMZFmu/PC94zSC8lrSdp9B925oP92rn6K7cN8876kgWyNXAYO6gx8DUkAzuHfXkvZ8PStOi8mJAKWsCRMqr2rQSQ/LYanwMgbs4Fb2VyLADcVAhbesa6A5YoWpkWZrMyPB61ThDctnUj5p4m0hRdYMlzuqyd6loCGwF3dcbaR4SVi7fOd0ybnhXp+10skb9vEAvD3YJZFwNboIoP4idCjVp3xgAYsW0EV50DiaFUNcJSN6JMcep0BrXJRkqp+vwneYJfE4kNE0WDoYqedUwRgA1SoeG/cEVRPT4UiccBeKOmAzUubnlCkrBr7dmXVWNZwPmSeQisU/jbI+cnDEnDYINOcoEuYtaHfILF6vMAAASP0CbZYefIW8AAg/4SR6eF31tOFSAgqKubFnJGiFKmYtlII2X1xsmQvxrlvWtI0wk0+Mn4bZA8FsqVirkpfI16YdxetMKyYnNn1GkEfVmrczkmF+2UQ418cZjX/uw197UUpgibUqG+YhXIm5X+qjGl/fgD+YESMRhCKjBLiq0yq3Ajqku/n6ym8rClxdADGMLXmb4AYM1rdqJW6+cjhjpRR56zh4+bms7jS5x5Dtx8ZVEDqdZnGdylf5GlbPKEM/iJxVH0WCvbPA9nfjv+QVI0qIsLSDYZDbiqhyOnq1vRazZ0P8XxJ/skUvz0lAw8N8qQz8JuLHV64zGzrO+Uwvtmy2kFw65lVDGl1KW/+2nKg9G5dtrkLT4MQ0xFj6ZlZLRhAuJ4uDVOVDkLGVp2Kj8HeLFiWSw/lt4nE2e/H6diCX65r2PnrQ1XWb+aDukCSJURbooAAAAAAdO+/8cTftgZzH/B/f9XfLqJF+ejAKy60OJBNIYznrR1IKXKMr2oB+fx9gGlDx5lc9mmeD80xamjqP+yGzV4XuPikMH/89/+bmf+yog7pSHjh9b78koBmJOQN3pTP1GgQAAAAAAAAA==) center/contain no-repeat}#sx-open.sxo-out{animation:ae-splash-out .2s linear forwards}@keyframes ae-splash-out{0%{opacity:1}100%{opacity:0;visibility:hidden;pointer-events:none}}</style><div class="sx-fill"></div><div class="sx-box"><div class="sx-mk"></div></div></div>
<header><div class="br"><img src="data:image/webp;base64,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" alt="">SENTRIX <span class="mut" style="font-weight:400;letter-spacing:0">console</span></div>
<div class="row" id="authbox" style="display:none"></div><div class="row" id="keyrow"><input id="key" type="password" placeholder="Sign-in link, code or API key" style="width:230px" autocomplete="off"><button id="go">Connect</button></div></header>
<nav class="tabs" id="tabs"></nav><section id="view"></section>
<main><aside class="card"><div class="row" style="justify-content:space-between"><h2>Workflows</h2><div class="row"><button class="g" id="imp">Import</button><button class="g" id="new">New</button></div><input type="file" id="impf" accept=".json,application/json" style="display:none"></div><div id="list" class="mut">Connect first.</div></aside>
<section id="detail" class="card mut">Pick a workflow.</section></main>
<footer style="text-align:center;padding:18px;font-size:12px"><p style="margin:4px 0 12px"><a href="/dl" style="display:inline-block;padding:12px 28px;border-radius:99px;background:linear-gradient(110deg,#9cc4ff,#5b7cfa);color:#070a14;font-weight:700;font-size:15px;text-decoration:none">Download the app</a></p><a href="/get" style="color:#94a0bd">All platforms (Android, Windows, Mac, Linux, iPhone)</a> &middot; <a href="https://datum-legal.pages.dev/sentrix/privacy" target="_blank" rel="noopener" style="color:#94a0bd" data-ar="سياسة الخصوصية">Privacy policy</a> &middot; <a href="https://datum-legal.pages.dev/sentrix/terms" target="_blank" rel="noopener" style="color:#94a0bd" data-ar="شروط الاستخدام">Terms of use</a></footer>
<script>
const LANG=(function(){try{var st=localStorage.getItem(\'sx-lang\');if(st===\'ar\'||st===\'en\')return st;}catch(e){}try{var ls=navigator.languages||[navigator.language||\'en\'];for(var i=0;i<ls.length;i++){var b=String(ls[i]||\'\').toLowerCase().split(\'-\')[0];if(b===\'ar\')return \'ar\';if(b===\'en\')return \'en\';}}catch(e){}return \'en\';})();if(LANG==='en'&&!localStorage.getItem('sx-tl')){const m=document.createElement('meta');m.name='google';m.content='notranslate';document.head.append(m)}
const AR={'Webhook to Slack':'Webhook \u0639\u0644\u0649 Slack','Post a Slack message whenever a webhook is called.':'\u0628\u064A\u0628\u0639\u062A \u0631\u0633\u0627\u0644\u0629 \u0639\u0644\u0649 Slack \u0643\u0644 \u0645\u0627 \u062D\u062F \u064A\u0646\u0627\u062F\u064A \u0627\u0644\u0640 webhook.','Lead router (hot or cold)':'\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u0639\u0645\u0644\u0627\u0621 (\u0633\u062E\u0646 \u0648\u0644\u0627 \u0628\u0627\u0631\u062F)','A webhook gets a lead. Big deals are marked hot, others cold. Add a Slack or email node after each branch.':'\u0627\u0644\u0640 webhook \u0628\u064A\u0633\u062A\u0642\u0628\u0644 \u0639\u0645\u064A\u0644. \u0627\u0644\u0635\u0641\u0642\u0627\u062A \u0627\u0644\u0643\u0628\u064A\u0631\u0629 \u0628\u062A\u062A\u0639\u0644\u0651\u0645 \u0633\u062E\u0646\u060C \u0648\u0627\u0644\u0628\u0627\u0642\u064A \u0628\u0627\u0631\u062F. \u0636\u064A\u0641 \u0639\u0646\u0635\u0631 Slack \u0623\u0648 \u0625\u064A\u0645\u064A\u0644 \u0628\u0639\u062F \u0643\u0644 \u0641\u0631\u0639.','Approval gate':'\u0628\u0648\u0627\u0628\u0629 \u0645\u0648\u0627\u0641\u0642\u0629','Pause until a person approves or rejects, then take the matching branch.':'\u0628\u064A\u0633\u062A\u0646\u0649 \u0644\u062D\u062F \u0645\u0627 \u062D\u062F \u064A\u0648\u0627\u0641\u0642 \u0623\u0648 \u064A\u0631\u0641\u0636\u060C \u0648\u0628\u0639\u062F\u0647\u0627 \u064A\u0645\u0634\u064A \u0641\u064A \u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0645\u0646\u0627\u0633\u0628.','Website uptime monitor':'\u0645\u0631\u0627\u0642\u0628\u0629 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0645\u0648\u0642\u0639','Every 5 minutes, check a URL. If it fails or is not 200, send a push notification (ntfy).':'\u0643\u0644 5 \u062F\u0642\u0627\u064A\u0642 \u0628\u064A\u062A\u0623\u0643\u062F \u0645\u0646 \u0631\u0627\u0628\u0637. \u0644\u0648 \u0641\u0634\u0644 \u0623\u0648 \u0645\u0634 200\u060C \u0628\u064A\u0628\u0639\u062A \u0625\u0634\u0639\u0627\u0631 (ntfy).','Daily digest to Telegram':'\u0645\u0644\u062E\u0635 \u064A\u0648\u0645\u064A \u0639\u0644\u0649 Telegram','Every morning at 9, read an RSS feed and send the top items to a Telegram chat.':'\u0643\u0644 \u064A\u0648\u0645 \u0627\u0644\u0635\u0628\u062D \u0627\u0644\u0633\u0627\u0639\u0629 9\u060C \u0628\u064A\u0642\u0631\u0627 RSS \u0648\u0628\u064A\u0628\u0639\u062A \u0623\u0647\u0645 \u0627\u0644\u0639\u0646\u0627\u0635\u0631 \u0639\u0644\u0649 \u0634\u0627\u062A Telegram.','WhatsApp welcome message':'\u0631\u0633\u0627\u0644\u0629 \u062A\u0631\u062D\u064A\u0628 \u0639\u0644\u0649 WhatsApp','When a form posts a new customer, send a WhatsApp message (Meta WhatsApp Cloud API).':'\u0644\u0645\u0627 \u0641\u0648\u0631\u0645 \u064A\u0628\u0639\u062A \u0639\u0645\u064A\u0644 \u062C\u062F\u064A\u062F\u060C \u0628\u064A\u0628\u0639\u062A \u0631\u0633\u0627\u0644\u0629 WhatsApp (Meta WhatsApp Cloud API).','Filter, sort and total a list':'\u0641\u0644\u062A\u0631\u0629 \u0648\u062A\u0631\u062A\u064A\u0628 \u0648\u062C\u0645\u0639 \u0642\u0627\u0626\u0645\u0629','Keep orders of 100 or more, sort them high to low, and add them up.':'\u0628\u064A\u062D\u062A\u0641\u0638 \u0628\u0627\u0644\u0637\u0644\u0628\u0627\u062A 100 \u0623\u0648 \u0623\u0643\u062A\u0631\u060C \u0648\u064A\u0631\u062A\u0628\u0647\u0627 \u0645\u0646 \u0627\u0644\u0643\u0628\u064A\u0631 \u0644\u0644\u0635\u063A\u064A\u0631\u060C \u0648\u064A\u062C\u0645\u0639\u0647\u0627.','Email each person in a list':'\u0625\u064A\u0645\u064A\u0644 \u0644\u0643\u0644 \u0648\u0627\u062D\u062F \u0641\u064A \u0627\u0644\u0642\u0627\u0626\u0645\u0629','Send one personalised email per item in a list (needs SMTP settings on the server).':'\u0628\u064A\u0628\u0639\u062A \u0625\u064A\u0645\u064A\u0644 \u0645\u062E\u0635\u0635 \u0644\u0643\u0644 \u0639\u0646\u0635\u0631 \u0641\u064A \u0627\u0644\u0642\u0627\u0626\u0645\u0629 (\u0645\u062D\u062A\u0627\u062C \u0625\u0639\u062F\u0627\u062F\u0627\u062A SMTP \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631).','Scheduled email report':'\u062A\u0642\u0631\u064A\u0631 \u0625\u064A\u0645\u064A\u0644 \u0645\u062C\u062F\u0648\u0644','Every weekday at 8, fetch a JSON list from a URL, turn it into an HTML table and email it (needs SMTP settings on the server).':'\u0643\u0644 \u064A\u0648\u0645 \u0634\u063A\u0644 \u0627\u0644\u0633\u0627\u0639\u0629 8\u060C \u0628\u064A\u062C\u064A\u0628 \u0642\u0627\u0626\u0645\u0629 JSON \u0645\u0646 \u0631\u0627\u0628\u0637\u060C \u064A\u062D\u0648\u0651\u0644\u0647\u0627 \u062C\u062F\u0648\u0644 HTML \u0648\u064A\u0628\u0639\u062A\u0647\u0627 \u0625\u064A\u0645\u064A\u0644 (\u0645\u062D\u062A\u0627\u062C \u0625\u0639\u062F\u0627\u062F\u0627\u062A SMTP \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631).','Webhook to GitHub issue':'Webhook \u0639\u0644\u0649 \u0645\u0634\u0643\u0644\u0629 \u0641\u064A GitHub','Turn a posted bug report into a GitHub issue.':'\u0628\u064A\u062D\u0648\u0651\u0644 \u0628\u0644\u0627\u063A \u0627\u0644\u0639\u0637\u0644 \u0627\u0644\u0644\u064A \u0627\u062A\u0628\u0639\u062A \u0644\u0645\u0634\u0643\u0644\u0629 \u0639\u0644\u0649 GitHub.','AI support agent':'\u0645\u0648\u0638\u0641 \u062F\u0639\u0645 \u0628\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A','A webhook gets a customer question. An AI agent searches the web, saves the question in a tickets collection, and the answer goes to Slack. Risky actions wait in Approvals.':'\u0627\u0644\u0640 webhook \u0628\u064A\u0633\u062A\u0642\u0628\u0644 \u0633\u0624\u0627\u0644 \u0639\u0645\u064A\u0644. \u0648\u0643\u064A\u0644 \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0628\u064A\u062F\u0648\u0651\u0631 \u0639\u0644\u0649 \u0627\u0644\u0646\u062A\u060C \u0648\u064A\u062D\u0641\u0638 \u0627\u0644\u0633\u0624\u0627\u0644 \u0641\u064A \u0645\u062C\u0645\u0648\u0639\u0629 tickets\u060C \u0648\u0627\u0644\u0625\u062C\u0627\u0628\u0629 \u0628\u062A\u0631\u0648\u062D \u0639\u0644\u0649 Slack. \u0627\u0644\u062E\u0637\u0648\u0627\u062A \u0627\u0644\u062E\u0637\u064A\u0631\u0629 \u0628\u062A\u0633\u062A\u0646\u0649 \u0641\u064A \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0627\u062A.','Morning research brief':'\u0645\u0644\u062E\u0635 \u0628\u062D\u062B \u0627\u0644\u0635\u0628\u062D','Every weekday at 7:00 an AI agent searches the web for the news that matters to you and emails a short brief. Change the topic in the prompt.':'\u0643\u0644 \u064A\u0648\u0645 \u0634\u063A\u0644 \u0627\u0644\u0633\u0627\u0639\u0629 7 \u0627\u0644\u0635\u0628\u062D\u060C \u0648\u0643\u064A\u0644 \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0628\u064A\u062F\u0648\u0651\u0631 \u0639\u0644\u0649 \u0627\u0644\u0646\u062A \u0639\u0644\u0649 \u0627\u0644\u0623\u062E\u0628\u0627\u0631 \u0627\u0644\u0644\u064A \u062A\u0647\u0645\u0643 \u0648\u0628\u064A\u0628\u0639\u062A \u0645\u0644\u062E\u0635 \u0642\u0635\u064A\u0631 \u0625\u064A\u0645\u064A\u0644. \u063A\u064A\u0651\u0631 \u0627\u0644\u0645\u0648\u0636\u0648\u0639 \u0641\u064A \u0627\u0644\u0637\u0644\u0628.','AI agent that asks before acting':'\u0648\u0643\u064A\u0644 \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0628\u064A\u0633\u0623\u0644 \u0642\u0628\u0644 \u0645\u0627 \u064A\u0646\u0641\u0651\u0630','A webhook gets a lead. The model scores it from 1 to 10. Scores of 7 or more are sent to Slack as hot leads.':'\u0627\u0644\u0640 webhook \u0628\u064A\u0633\u062A\u0642\u0628\u0644 \u0639\u0645\u064A\u0644. \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u0628\u064A\u0642\u064A\u0651\u0645\u0647 \u0645\u0646 1 \u0644\u0640 10. \u0627\u0644\u062A\u0642\u064A\u064A\u0645 7 \u0623\u0648 \u0623\u0643\u062A\u0631 \u0628\u064A\u062A\u0628\u0639\u062A \u0639\u0644\u0649 Slack \u0643\u0639\u0645\u064A\u0644 \u0633\u062E\u0646.','Unhappy customer alert':'\u062A\u0646\u0628\u064A\u0647 \u0639\u0645\u064A\u0644 \u0645\u0634 \u0631\u0627\u0636\u064A','A webhook gets customer feedback. The model labels the mood. Negative feedback is sent to Slack right away.':'\u0627\u0644\u0640 webhook \u0628\u064A\u0633\u062A\u0642\u0628\u0644 \u0631\u0623\u064A \u0639\u0645\u064A\u0644. \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u0628\u064A\u062D\u062F\u062F \u0627\u0644\u0645\u0632\u0627\u062C. \u0627\u0644\u0631\u0623\u064A \u0627\u0644\u0633\u0644\u0628\u064A \u0628\u064A\u062A\u0628\u0639\u062A \u0639\u0644\u0649 Slack \u0639\u0644\u0649 \u0637\u0648\u0644.','AI email reply with approval':'\u0631\u062F \u0625\u064A\u0645\u064A\u0644 \u0628\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0628\u0639\u062F \u0645\u0648\u0627\u0641\u0642\u0629','A webhook gets an email. The model drafts a reply and a person approves or rejects it. Only approved replies are sent.':'\u0627\u0644\u0640 webhook \u0628\u064A\u0633\u062A\u0642\u0628\u0644 \u0625\u064A\u0645\u064A\u0644. \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u0628\u064A\u0643\u062A\u0628 \u0631\u062F \u0648\u062D\u062F \u0628\u064A\u0648\u0627\u0641\u0642 \u0623\u0648 \u064A\u0631\u0641\u0636. \u0627\u0644\u0631\u062F\u0648\u062F \u0627\u0644\u0645\u0648\u0627\u0641\u0642 \u0639\u0644\u064A\u0647\u0627 \u0628\u0633 \u0627\u0644\u0644\u064A \u0628\u062A\u062A\u0628\u0639\u062A.','Meeting notes to GitHub tasks':'\u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0627\u0644\u0627\u062C\u062A\u0645\u0627\u0639 \u0644\u0645\u0647\u0627\u0645 GitHub','Send meeting notes to the webhook. The model pulls out the action items and each one becomes a GitHub issue.':'\u0627\u0628\u0639\u062A \u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0627\u0644\u0627\u062C\u062A\u0645\u0627\u0639 \u0639\u0644\u0649 \u0627\u0644\u0640 webhook. \u0627\u0644\u0645\u0648\u062F\u064A\u0644 \u0628\u064A\u0637\u0644\u0639 \u0627\u0644\u0645\u0647\u0627\u0645\u060C \u0648\u0643\u0644 \u0645\u0647\u0645\u0629 \u0628\u062A\u062A\u062D\u0648\u0651\u0644 \u0645\u0634\u0643\u0644\u0629 \u0639\u0644\u0649 GitHub.','Web form to Airtable and Slack':'\u0641\u0648\u0631\u0645 \u0648\u064A\u0628 \u0639\u0644\u0649 Airtable \u0648 Slack','A form posts to the webhook. The answer is saved as an Airtable record and a Slack message tells your team.':'\u0641\u0648\u0631\u0645 \u0628\u064A\u0628\u0639\u062A \u0639\u0644\u0649 \u0627\u0644\u0640 webhook. \u0627\u0644\u0625\u062C\u0627\u0628\u0629 \u0628\u062A\u062A\u062D\u0641\u0638 \u0643\u0633\u062C\u0644 \u0641\u064A Airtable \u0648\u0631\u0633\u0627\u0644\u0629 Slack \u0628\u062A\u0642\u0648\u0644 \u0644\u0641\u0631\u064A\u0642\u0643.','Web form to Google Sheet':'\u0641\u0648\u0631\u0645 \u0648\u064A\u0628 \u0639\u0644\u0649 Google Sheet','A form posts to the webhook and each answer becomes a new row in a Google Sheet.':'\u0641\u0648\u0631\u0645 \u0628\u064A\u0628\u0639\u062A \u0639\u0644\u0649 \u0627\u0644\u0640 webhook \u0648\u0643\u0644 \u0625\u062C\u0627\u0628\u0629 \u0628\u062A\u0628\u0642\u0649 \u0635\u0641 \u062C\u062F\u064A\u062F \u0641\u064A Google Sheet.','Overdue invoice reminders':'\u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0627\u0644\u0641\u0648\u0627\u062A\u064A\u0631 \u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0629','Every day at 9:00 read your invoices, keep the overdue ones and email each customer a reminder.':'\u0643\u0644 \u064A\u0648\u0645 \u0627\u0644\u0633\u0627\u0639\u0629 9 \u0628\u064A\u0642\u0631\u0627 \u0641\u0648\u0627\u062A\u064A\u0631\u0643\u060C \u0648\u064A\u062D\u062A\u0641\u0638 \u0628\u0627\u0644\u0645\u062A\u0623\u062E\u0631\u0629\u060C \u0648\u064A\u0628\u0639\u062A \u0644\u0643\u0644 \u0639\u0645\u064A\u0644 \u062A\u0646\u0628\u064A\u0647.','Finance':'\u0645\u0627\u0644\u064A\u0629','RSS to Discord':'RSS \u0639\u0644\u0649 Discord','Every hour read an RSS feed and post the newest items to a Discord channel.':'\u0643\u0644 \u0633\u0627\u0639\u0629 \u0628\u064A\u0642\u0631\u0627 RSS \u0648\u0628\u064A\u0628\u0639\u062A \u0623\u062D\u062F\u062B \u0627\u0644\u0639\u0646\u0627\u0635\u0631 \u0639\u0644\u0649 \u0642\u0646\u0627\u0629 Discord.','Error notifier (critical vs normal)':'\u062A\u0628\u0644\u064A\u063A \u0627\u0644\u0623\u062E\u0637\u0627\u0621 (\u062E\u0637\u064A\u0631 \u0648\u0644\u0627 \u0639\u0627\u062F\u064A)','Your apps post errors to the webhook. Critical ones go to Telegram, the rest to a quiet ntfy topic.':'\u062A\u0637\u0628\u064A\u0642\u0627\u062A\u0643 \u0628\u062A\u0628\u0639\u062A \u0627\u0644\u0623\u062E\u0637\u0627\u0621 \u0639\u0644\u0649 \u0627\u0644\u0640 webhook. \u0627\u0644\u062E\u0637\u064A\u0631 \u0628\u064A\u0631\u0648\u062D \u0639\u0644\u0649 Telegram\u060C \u0648\u0627\u0644\u0628\u0627\u0642\u064A \u0639\u0644\u0649 \u0645\u0648\u0636\u0648\u0639 ntfy \u0647\u0627\u062F\u064A.','Company login':'\u062F\u062E\u0648\u0644 \u0627\u0644\u0634\u0631\u0643\u0629','Language':'\u0627\u0644\u0644\u063A\u0629','No records yet. The AI agent writes here when you give it the "db" tool.':'\u0645\u0641\u064A\u0634 \u0633\u062C\u0644\u0627\u062A \u0644\u0633\u0647. \u0648\u0643\u064A\u0644 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0628\u064A\u0643\u062A\u0628 \u0647\u0646\u0627 \u0644\u0645\u0627 \u062A\u062F\u064A\u0647 \u0623\u062F\u0627\u0629 "db".','Records saved by AI agents in this workspace (read only).':'\u0633\u062C\u0644\u0627\u062A \u062D\u0641\u0638\u0647\u0627 \u0648\u0643\u0644\u0627\u0621 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0641\u064A \u0645\u0633\u0627\u062D\u0629 \u0627\u0644\u0639\u0645\u0644 \u062F\u064A (\u0642\u0631\u0627\u0621\u0629 \u0641\u0642\u0637).','Issuer, e.g. https://login.example.com':'\u0627\u0644\u0645\u064F\u0635\u062F\u0650\u0631\u060C \u0645\u062B\u0627\u0644 https://login.example.com','Client ID':'Client ID','Client secret':'Client secret','Client secret (leave empty to keep)':'Client secret (\u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A \u0639\u0634\u0627\u0646 \u064A\u0641\u0636\u0644 \u0632\u064A \u0645\u0627 \u0647\u0648)','Domains, e.g. acme.com':'\u0627\u0644\u062F\u0648\u0645\u064A\u0646\u0627\u062A\u060C \u0645\u062B\u0627\u0644 acme.com','Nothing is waiting for approval.':'\u0645\u0641\u064A\u0634 \u062D\u0627\u062C\u0629 \u0645\u0633\u062A\u0646\u064A\u0629 \u0645\u0648\u0627\u0641\u0642\u0629.','Create account':'\u0625\u0646\u0634\u0627\u0621 \u062D\u0633\u0627\u0628','Owner code':'\u0643\u0648\u062F \u0627\u0644\u0645\u0627\u0644\u0643','Install app':'\u062B\u0628\u0651\u062A \u0627\u0644\u062A\u0637\u0628\u064A\u0642','Sign up':'\u0627\u0639\u0645\u0644 \u062D\u0633\u0627\u0628','Back to log in':'\u0631\u062C\u0648\u0639 \u0644\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644','Password: 8 characters or more':'\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631: 8 \u062D\u0631\u0648\u0641 \u0623\u0648 \u0623\u0643\u062A\u0631','Sign-in link, code or API key':'\u0631\u0627\u0628\u0637 \u0627\u0644\u062F\u062E\u0648\u0644 \u0623\u0648 \u0627\u0644\u0643\u0648\u062F \u0623\u0648 \u0645\u0641\u062A\u0627\u062D API','Privacy policy':'\u0633\u064A\u0627\u0633\u0629 \u0627\u0644\u062E\u0635\u0648\u0635\u064A\u0629','Welcome to Sentrix':'\u0623\u0647\u0644\u0627\u064B \u0628\u064A\u0643 \u0641\u064A Sentrix','Sentrix runs your automations for you: something happens (a webhook, a schedule), then it does the steps.':'Sentrix \u0628\u064A\u0634\u063A\u0651\u0644 \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0628\u062F\u0627\u0644\u0643: \u064A\u062D\u0635\u0644 \u062D\u0627\u062C\u0629 (webhook \u0623\u0648 \u0645\u064A\u0639\u0627\u062F)\u060C \u0648\u0628\u0639\u062F\u0647\u0627 \u064A\u0646\u0641\u0651\u0630 \u0627\u0644\u062E\u0637\u0648\u0627\u062A.','Secrets':'\u0627\u0644\u0623\u0633\u0631\u0627\u0631','NAME (UPPER_CASE)':'\u0627\u0644\u0627\u0633\u0645 (\u062D\u0631\u0648\u0641 \u0643\u0628\u064A\u0631\u0629)','Value':'\u0627\u0644\u0642\u064A\u0645\u0629','Keys your workflows use as {{secrets.NAME}}. Stored encrypted. A saved value is never shown again.':'\u0627\u0644\u0645\u0641\u0627\u062A\u064A\u062D \u0627\u0644\u0644\u064A \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0628\u062A\u0633\u062A\u062E\u062F\u0645\u0647\u0627 \u0643\u0640 {{secrets.NAME}}. \u0645\u062A\u062E\u0632\u0646\u0629 \u0645\u0634\u0641\u0651\u0631\u0629\u060C \u0648\u0627\u0644\u0642\u064A\u0645\u0629 \u0627\u0644\u0645\u062D\u0641\u0648\u0638\u0629 \u0645\u0634 \u0628\u062A\u0638\u0647\u0631 \u062A\u0627\u0646\u064A.','Add a secret':'\u0636\u064A\u0641 \u0633\u0631','Save':'\u0627\u062D\u0641\u0638','+ New workspace':'+ \u0645\u0633\u0627\u062D\u0629 \u0639\u0645\u0644 \u062C\u062F\u064A\u062F\u0629','Workspace name':'\u0627\u0633\u0645 \u0645\u0633\u0627\u062D\u0629 \u0627\u0644\u0639\u0645\u0644','AI':'\u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A','Ask Claude (AI reply)':'\u0627\u0633\u0623\u0644 Claude (\u0631\u062F \u0628\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A)','A webhook posts a question. Claude answers and the answer is returned to the caller.':'webhook \u0628\u064A\u0628\u0639\u062A \u0633\u0624\u0627\u0644. Claude \u0628\u064A\u062C\u0627\u0648\u0628 \u0648\u0627\u0644\u0625\u062C\u0627\u0628\u0629 \u0628\u062A\u0631\u062C\u0639 \u0644\u0644\u0644\u064A \u0628\u0639\u062A.','New lead alert on your phone':'\u062A\u0646\u0628\u064A\u0647 \u0639\u0645\u064A\u0644 \u062C\u062F\u064A\u062F \u0639\u0644\u0649 \u0645\u0648\u0628\u0627\u064A\u0644\u0643','A form posts a new lead and you get a push notification (free ntfy app). Change the topic to your own private name.':'\u0641\u0648\u0631\u0645 \u0628\u064A\u0628\u0639\u062A \u0639\u0645\u064A\u0644 \u062C\u062F\u064A\u062F \u0648\u0628\u064A\u0648\u0635\u0644\u0643 \u0625\u0634\u0639\u0627\u0631 \u0639\u0644\u0649 \u0645\u0648\u0628\u0627\u064A\u0644\u0643 (\u062A\u0637\u0628\u064A\u0642 ntfy \u0627\u0644\u0645\u062C\u0627\u0646\u064A). \u063A\u064A\u0651\u0631 \u0627\u0644\u0640 topic \u0644\u0627\u0633\u0645 \u062E\u0627\u0635 \u0628\u064A\u0643.','Approve, then tell Slack':'\u0648\u0627\u0641\u0642\u060C \u0648\u0628\u0639\u062F\u0647\u0627 \u0628\u0644\u0651\u063A Slack','A webhook asks for approval. Approved requests are posted to Slack, rejected ones are dropped.':'webhook \u0628\u064A\u0637\u0644\u0628 \u0645\u0648\u0627\u0641\u0642\u0629. \u0627\u0644\u0644\u064A \u0627\u062A\u0648\u0627\u0641\u0642 \u0639\u0644\u064A\u0647 \u0628\u064A\u062A\u0628\u0639\u062A \u0644\u0640 Slack \u0648\u0627\u0644\u0644\u064A \u0627\u062A\u0631\u0641\u0636 \u0628\u064A\u062A\u0648\u0642\u0641.','Hourly API check to Slack':'\u0641\u062D\u0635 API \u0643\u0644 \u0633\u0627\u0639\u0629 \u0639\u0644\u0649 Slack','Every hour, call an API and post its answer to Slack. Change the URL.':'\u0643\u0644 \u0633\u0627\u0639\u0629 \u0628\u064A\u0646\u0627\u062F\u064A API \u0648\u064A\u0628\u0639\u062A \u0627\u0644\u0631\u062F \u0639\u0644\u0649 Slack. \u063A\u064A\u0651\u0631 \u0627\u0644\u0631\u0627\u0628\u0637.','Workflows':'\u0627\u0644\u0623\u062A\u0645\u062A\u0629','Templates':'\u0627\u0644\u0642\u0648\u0627\u0644\u0628','Dashboard':'\u0644\u0648\u062D\u0629 \u0627\u0644\u0645\u062A\u0627\u0628\u0639\u0629','Runs':'\u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0627\u062A','Approvals':'\u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0627\u062A','Data':'\u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A','Audit':'\u0633\u062C\u0644 \u0627\u0644\u062A\u063A\u064A\u064A\u0631\u0627\u062A','Users':'\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646',
'Connect':'\u0627\u062A\u0635\u0627\u0644','Connect first.':'\u0627\u062A\u0635\u0644 \u0627\u0644\u0623\u0648\u0644.','Import':'\u0627\u0633\u062A\u064A\u0631\u0627\u062F','New':'\u062C\u062F\u064A\u062F','Pick a workflow.':'\u0627\u062E\u062A\u0627\u0631 \u0623\u062A\u0645\u062A\u0629.','Sentrix console':'\u0643\u0648\u0646\u0633\u0648\u0644 \u0633\u0646\u062A\u0631\u064A\u0643\u0633','console':'\u0643\u0648\u0646\u0633\u0648\u0644','in-browser demo':'\u0646\u0633\u062E\u0629 \u062A\u062C\u0631\u064A\u0628\u064A\u0629 \u062C\u0648\u0647 \u0627\u0644\u0645\u062A\u0635\u0641\u062D',
'API key (if the engine has one)':'\u0645\u0641\u062A\u0627\u062D API (\u0644\u0648 \u0627\u0644\u0645\u062D\u0631\u0643 \u0639\u0644\u064A\u0647 \u0645\u0641\u062A\u0627\u062D)','No workflows yet.':'\u0645\u0641\u064A\u0634 \u0623\u062A\u0645\u062A\u0629 \u0644\u0633\u0647.','Loading...':'\u0628\u064A\u062D\u0645\u0651\u0644...',
'Activate':'\u062A\u0641\u0639\u064A\u0644','Deactivate':'\u0625\u064A\u0642\u0627\u0641','Delete':'\u062D\u0630\u0641','Export':'\u062A\u0635\u062F\u064A\u0631','Editor':'\u0627\u0644\u0645\u062D\u0631\u0631','Save as new version':'\u0627\u062D\u0641\u0638 \u0643\u0646\u0633\u062E\u0629 \u062C\u062F\u064A\u062F\u0629','Run now (trigger payload)':'\u0634\u063A\u0651\u0644 \u062F\u0644\u0648\u0642\u062A\u064A (\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u0634\u063A\u064A\u0644)','Run':'\u0634\u063A\u0651\u0644','Dry run':'\u062A\u062C\u0631\u0628\u0629 \u0628\u062F\u0648\u0646 \u0625\u0631\u0633\u0627\u0644',
'Recent runs':'\u0622\u062E\u0631 \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0627\u062A','No runs yet.':'\u0645\u0641\u064A\u0634 \u062A\u0634\u063A\u064A\u0644\u0627\u062A \u0644\u0633\u0647.','Resume from the failed step':'\u0643\u0645\u0651\u0644 \u0645\u0646 \u0627\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u0644\u064A \u0641\u0634\u0644\u062A','Failure alert':'\u062A\u0646\u0628\u064A\u0647 \u0627\u0644\u0641\u0634\u0644','Save alert':'\u0627\u062D\u0641\u0638 \u0627\u0644\u062A\u0646\u0628\u064A\u0647','Remove alert':'\u0634\u064A\u0644 \u0627\u0644\u062A\u0646\u0628\u064A\u0647','Alert saved':'\u0627\u0644\u062A\u0646\u0628\u064A\u0647 \u0627\u062A\u062D\u0641\u0638','Alert removed':'\u0627\u0644\u062A\u0646\u0628\u064A\u0647 \u0627\u062A\u0634\u0627\u0644',
'cooldown (min)':'\u0641\u062A\u0631\u0629 \u0627\u0644\u0647\u062F\u0648\u0621 (\u062F\u0642\u064A\u0642\u0629)','Edit as JSON':'\u062A\u0639\u062F\u064A\u0644 \u0643\u0640 JSON','+ Add node':'+ \u0625\u0636\u0627\u0641\u0629 \u0646\u0648\u062F','+ field':'+ \u062D\u0642\u0644','new field name':'\u0627\u0633\u0645 \u0627\u0644\u062D\u0642\u0644 \u0627\u0644\u062C\u062F\u064A\u062F','Undo':'\u062A\u0631\u0627\u062C\u0639','Undone':'\u0627\u062A\u0631\u0627\u062C\u0639','Nothing to undo':'\u0645\u0641\u064A\u0634 \u062D\u0627\u062C\u0629 \u0644\u0644\u062A\u0631\u0627\u062C\u0639','remove':'\u0634\u064A\u0644',
'Delete node':'\u0627\u062D\u0630\u0641 \u0627\u0644\u0640node','Delete connection':'\u0627\u062D\u0630\u0641 \u0627\u0644\u0648\u0635\u0644\u0629','Connection':'\u0648\u0635\u0644\u0629','Retries (max)':'\u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 (\u0623\u0642\u0635\u0649)','Backoff ms':'\u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0628\u064A\u0646 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A (ms)','Continue on fail (error port)':'\u0643\u0645\u0651\u0644 \u0644\u0648 \u0641\u0634\u0644 (\u0645\u062E\u0631\u062C \u0627\u0644\u062E\u0637\u0623)',
'Status':'\u0627\u0644\u062D\u0627\u0644\u0629','Source':'\u0627\u0644\u0645\u0635\u062F\u0631','Started':'\u0627\u0644\u0628\u062F\u0621','Time':'\u0627\u0644\u0648\u0642\u062A','Alert':'\u0627\u0644\u062A\u0646\u0628\u064A\u0647','Workflow':'\u0627\u0644\u0623\u062A\u0645\u062A\u0629','Name':'\u0627\u0644\u0627\u0633\u0645','Email':'\u0627\u0644\u0625\u064A\u0645\u064A\u0644','Password':'\u0627\u0644\u0628\u0627\u0633\u0648\u0631\u062F','Role':'\u0627\u0644\u062F\u0648\u0631','When':'\u0627\u0645\u062A\u0649','Who':'\u0645\u064A\u0646','Action':'\u0627\u0644\u0625\u062C\u0631\u0627\u0621','Target':'\u0627\u0644\u0647\u062F\u0641','Detail':'\u0627\u0644\u062A\u0641\u0627\u0635\u064A\u0644',
'any status':'\u0623\u064A \u062D\u0627\u0644\u0629','any source':'\u0623\u064A \u0645\u0635\u062F\u0631','Search workflow name, error or run id':'\u0627\u0628\u062D\u062B \u0628\u0627\u0633\u0645 \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0623\u0648 \u0627\u0644\u062E\u0637\u0623 \u0623\u0648 \u0631\u0642\u0645 \u0627\u0644\u062A\u0634\u063A\u064A\u0644','Download CSV':'\u062A\u0646\u0632\u064A\u0644 CSV','Cleanup':'\u0627\u0644\u062A\u0646\u0636\u064A\u0641','older than (days)':'\u0623\u0642\u062F\u0645 \u0645\u0646 (\u0623\u064A\u0627\u0645)','Delete old runs':'\u0627\u062D\u0630\u0641 \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0627\u062A \u0627\u0644\u0642\u062F\u064A\u0645\u0629',
'No runs match.':'\u0645\u0641\u064A\u0634 \u062A\u0634\u063A\u064A\u0644\u0627\u062A \u0645\u0637\u0627\u0628\u0642\u0629.','No failures.':'\u0645\u0641\u064A\u0634 \u0623\u062E\u0637\u0627\u0621.','Recent failures':'\u0622\u062E\u0631 \u0627\u0644\u0623\u062E\u0637\u0627\u0621','By workflow':'\u062D\u0633\u0628 \u0627\u0644\u0623\u062A\u0645\u062A\u0629','Runs per day (red = failed)':'\u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0627\u062A \u0641\u064A \u0627\u0644\u064A\u0648\u0645 (\u0627\u0644\u0623\u062D\u0645\u0631 = \u0641\u0634\u0644)',
'Runs (7 days)':'\u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0627\u062A (7 \u0623\u064A\u0627\u0645)','Succeeded':'\u0646\u062C\u062D\u062A','Failed':'\u0641\u0634\u0644\u062A','Success rate':'\u0646\u0633\u0628\u0629 \u0627\u0644\u0646\u062C\u0627\u062D','Avg time':'\u0645\u062A\u0648\u0633\u0637 \u0627\u0644\u0648\u0642\u062A','p95 time':'\u0648\u0642\u062A p95','Waiting for approval':'\u0645\u0633\u062A\u0646\u064A\u0629 \u0645\u0648\u0627\u0641\u0642\u0629','Alerts failed':'\u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0641\u0634\u0644\u062A','Runs ':'\u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0627\u062A','Success':'\u0627\u0644\u0646\u062C\u0627\u062D','Avg':'\u0627\u0644\u0645\u062A\u0648\u0633\u0637',
'Approve':'\u0648\u0627\u0641\u0642','Nodes':'\u0627\u0644\u0646\u0648\u062F\u0627\u062A','Search nodes':'\u062F\u0648\u0651\u0631 \u0641\u064A \u0627\u0644\u0646\u0648\u062F\u0627\u062A','Gives the next node: ':'\u0628\u064A\u062F\u0651\u064A \u0627\u0644\u0646\u0648\u062F \u0627\u0644\u0644\u064A \u0628\u0639\u062F\u0647: ','No nodes match.':'\u0645\u0641\u064A\u0634 \u0646\u0648\u062F\u0627\u062A \u0645\u0637\u0627\u0628\u0642\u0629.','Example settings are shown under each one.':'\u062A\u062D\u062A \u0643\u0644 \u0646\u0648\u062F \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0645\u062B\u0627\u0644.','Duplicate':'\u0627\u0646\u0633\u062E','Last run: ':'\u0622\u062E\u0631 \u062A\u0634\u063A\u064A\u0644: ','just now':'\u062F\u0644\u0648\u0642\u062A\u064A',' failed in 24h':' \u0641\u0634\u0644 \u0641\u064A 24 \u0633\u0627\u0639\u0629','Getting started':'\u0627\u0628\u062F\u0623 \u0645\u0646 \u0647\u0646\u0627','Start from a ':'\u0627\u0628\u062F\u0623 \u0645\u0646 ','template':'\u0642\u0627\u0644\u0628',' or press New for an empty workflow.':' \u0623\u0648 \u062F\u0648\u0633 New \u0644\u0623\u062A\u0645\u062A\u0629 \u0641\u0627\u0636\u064A\u0629.','Look up any node in the ':'\u062F\u0648\u0651\u0631 \u0639\u0644\u0649 \u0623\u064A \u0646\u0648\u062F \u0641\u064A \u062A\u0627\u0628 ',' tab.':'.','Pick a workflow on the left to see it here.':'\u0627\u062E\u062A\u0627\u0631 \u0623\u062A\u0645\u062A\u0629 \u0645\u0646 \u0627\u0644\u0634\u0645\u0627\u0644 \u0639\u0634\u0627\u0646 \u062A\u0638\u0647\u0631 \u0647\u0646\u0627.','Open a failed run and read "Why it failed".':'\u0627\u0641\u062A\u062D \u062A\u0634\u063A\u064A\u0644 \u0641\u0627\u0634\u0644 \u0648\u0627\u0642\u0631\u0627 "\u0644\u064A\u0647 \u0641\u0634\u0644".','Switch a workflow on only when you are happy with it.':'\u0634\u063A\u0651\u0644 \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0628\u0633 \u0644\u0645\u0627 \u062A\u0628\u0642\u0649 \u0631\u0627\u0636\u064A \u0639\u0646\u0647\u0627.','Press Run with sample data. It runs without sending anything real (dry run).':'\u062F\u0648\u0633 \u062A\u0634\u063A\u064A\u0644 \u0628\u0628\u064A\u0627\u0646\u0627\u062A \u062A\u062C\u0631\u064A\u0628\u064A\u0629. \u0628\u064A\u0634\u062A\u063A\u0644 \u0645\u0646 \u063A\u064A\u0631 \u0645\u0627 \u064A\u0628\u0639\u062A \u062D\u0627\u062C\u0629 \u062D\u0642\u064A\u0642\u064A\u0629 (\u062A\u062C\u0631\u0628\u0629).','Redo':'\u0625\u0639\u0627\u062F\u0629','Nothing to redo':'\u0645\u0641\u064A\u0634 \u062D\u0627\u062C\u0629 \u062A\u062A\u0639\u0627\u062F','Redone':'\u0627\u062A\u0639\u0627\u062F\u062A','Node duplicated (links are not copied)':'\u0627\u0644\u0646\u0648\u062F \u0627\u062A\u0646\u0633\u062E (\u0627\u0644\u0631\u0648\u0627\u0628\u0637 \u0645\u0627 \u0627\u062A\u0646\u0633\u062E\u062A\u0634)','Archive':'\u0623\u0631\u0634\u0641','Unarchive':'\u0631\u062C\u0651\u0639 \u0645\u0646 \u0627\u0644\u0623\u0631\u0634\u064A\u0641','Back to workflows':'\u0631\u062C\u0648\u0639 \u0644\u0644\u0623\u062A\u0645\u062A\u0629','Archived (':'\u0627\u0644\u0645\u0624\u0631\u0634\u0641 (','Nothing archived.':'\u0645\u0641\u064A\u0634 \u062D\u0627\u062C\u0629 \u0645\u0624\u0631\u0634\u0641\u0629.','Archived and switched off. Find it under Archived.':'\u0627\u062A\u0623\u0631\u0634\u0641 \u0648\u0627\u062A\u0642\u0641\u0644. \u0647\u062A\u0644\u0627\u0642\u064A\u0647 \u0641\u064A \u0627\u0644\u0645\u0624\u0631\u0634\u0641.','Why it failed':'\u0644\u064A\u0647 \u0641\u0634\u0644','Search workflows (name, tag or node type)':'\u062F\u0648\u0651\u0631 \u0641\u064A \u0627\u0644\u0623\u062A\u0645\u062A\u0629 (\u0627\u0633\u0645 \u0623\u0648 \u062A\u0627\u062C \u0623\u0648 \u0646\u0648\u0639 \u0646\u0648\u062F)','Fill sample data':'\u0627\u0645\u0644\u0627 \u0628\u064A\u0627\u0646\u0627\u062A \u062A\u062C\u0631\u064A\u0628\u064A\u0629','Format':'\u0646\u0633\u0651\u0642','Sample built from the {{trigger...}} fields this workflow uses. Edit it as you like.':'\u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A\u0629 \u0627\u062A\u0628\u0646\u062A \u0645\u0646 \u062D\u0642\u0648\u0644 {{trigger...}} \u0627\u0644\u0644\u064A \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0628\u062A\u0633\u062A\u062E\u062F\u0645\u0647\u0627. \u0639\u062F\u0651\u0644 \u0639\u0644\u064A\u0647\u0627 \u0632\u064A \u0645\u0627 \u062A\u062D\u0628.','Version history':'\u0633\u062C\u0644 \u0627\u0644\u0646\u0633\u062E','Compare with current':'\u0642\u0627\u0631\u0646 \u0628\u0627\u0644\u062D\u0627\u0644\u064A\u0629','Restore':'\u0631\u062C\u0651\u0639','No difference.':'\u0645\u0641\u064A\u0634 \u0641\u0631\u0642.','(current)':'(\u0627\u0644\u062D\u0627\u0644\u064A\u0629)','Cancel run':'\u0627\u0644\u063A\u064A \u0627\u0644\u062A\u0634\u063A\u064A\u0644','Cancel this run?':'\u062A\u0644\u063A\u064A \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u062F\u0647\u061F','Waiting for an event. POST to this URL to continue:':'\u0645\u0633\u062A\u0646\u064A \u062D\u062F\u062B. \u0627\u0628\u0639\u062A POST \u0639\u0644\u0649 \u0627\u0644\u0644\u064A\u0646\u0643 \u062F\u0647 \u0639\u0634\u0627\u0646 \u064A\u0643\u0645\u0644:','Reject':'\u0627\u0631\u0641\u0636','Comment (optional)':'\u062A\u0639\u0644\u064A\u0642 (\u0627\u062E\u062A\u064A\u0627\u0631\u064A)','Your name':'\u0627\u0633\u0645\u0643','Nothing is waiting for a decision.':'\u0645\u0641\u064A\u0634 \u062D\u0627\u062C\u0629 \u0645\u0633\u062A\u0646\u064A\u0629 \u0642\u0631\u0627\u0631.','The audit log is empty.':'\u0633\u062C\u0644 \u0627\u0644\u062A\u063A\u064A\u064A\u0631\u0627\u062A \u0641\u0627\u0636\u064A.',
'Log in':'\u062F\u062E\u0648\u0644','Log out':'\u062E\u0631\u0648\u062C','Log in first.':'\u0633\u062C\u0651\u0644 \u062F\u062E\u0648\u0644 \u0627\u0644\u0623\u0648\u0644.','Create admin':'\u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0623\u062F\u0645\u0646','No users yet. Create the admin:':'\u0645\u0641\u064A\u0634 \u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646 \u0644\u0633\u0647. \u0627\u0639\u0645\u0644 \u0627\u0644\u0623\u062F\u0645\u0646:','Connect or create the admin.':'\u0627\u062A\u0635\u0644 \u0623\u0648 \u0627\u0639\u0645\u0644 \u0627\u0644\u0623\u062F\u0645\u0646.',
'Add a user':'\u0625\u0636\u0627\u0641\u0629 \u0645\u0633\u062A\u062E\u062F\u0645','Add':'\u0625\u0636\u0627\u0641\u0629','Disable':'\u062A\u0639\u0637\u064A\u0644','Enable':'\u062A\u0641\u0639\u064A\u0644','Set password':'\u063A\u064A\u0651\u0631 \u0627\u0644\u0628\u0627\u0633\u0648\u0631\u062F','Password changed':'\u0627\u0644\u0628\u0627\u0633\u0648\u0631\u062F \u0627\u062A\u063A\u064A\u0631','disabled':'\u0645\u0639\u0637\u0651\u0644','active':'\u0634\u063A\u0651\u0627\u0644','off':'\u0645\u0642\u0641\u0648\u0644',
'Password (8+ characters)':'\u0627\u0644\u0628\u0627\u0633\u0648\u0631\u062F (8 \u062D\u0631\u0648\u0641 \u0623\u0648 \u0623\u0643\u062A\u0631)','admin: everything. editor: change workflows, run, approve. viewer: read only.':'admin: \u0643\u0644 \u062D\u0627\u062C\u0629. editor: \u064A\u0639\u062F\u0651\u0644 \u0648\u064A\u0634\u063A\u0651\u0644 \u0648\u064A\u0648\u0627\u0641\u0642. viewer: \u0642\u0631\u0627\u0621\u0629 \u0628\u0633.',
'Use this template':'\u0627\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0642\u0627\u0644\u0628','Pick one, it is added to your workflows. Then change the placeholders (URLs, chat ids) and add keys as secrets on the server.':'\u0627\u062E\u062A\u0627\u0631 \u0642\u0627\u0644\u0628 \u0648\u0647\u064A\u062A\u0636\u0627\u0641 \u0644\u0623\u062A\u0645\u062A\u062A\u0643. \u0628\u0639\u062F\u0647\u0627 \u063A\u064A\u0651\u0631 \u0627\u0644\u0642\u064A\u0645 \u0627\u0644\u0645\u0624\u0642\u062A\u0629 (\u0627\u0644\u0631\u0648\u0627\u0628\u0637\u060C \u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u0634\u0627\u062A) \u0648\u062D\u0637 \u0627\u0644\u0645\u0641\u0627\u062A\u064A\u062D \u0643\u0623\u0633\u0631\u0627\u0631 \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631.',
'Only finished runs are deleted, never running or waiting ones. Set SENTRIX_RETENTION_DAYS to do it automatically.':'\u0628\u064A\u062A\u0645\u0633\u062D \u0628\u0633 \u0627\u0644\u0644\u064A \u062E\u0644\u0635\u060C \u0645\u0634 \u0627\u0644\u0634\u063A\u0651\u0627\u0644 \u0648\u0644\u0627 \u0627\u0644\u0645\u0633\u062A\u0646\u064A \u0645\u0648\u0627\u0641\u0642\u0629. \u062D\u062F\u062F SENTRIX_RETENTION_DAYS \u0639\u0634\u0627\u0646 \u064A\u062A\u0639\u0645\u0644 \u062A\u0644\u0642\u0627\u0626\u064A.',
'Delete this workflow and keep its runs?':'\u062A\u062D\u0630\u0641 \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u062F\u064A \u0648\u062A\u0633\u064A\u0628 \u062A\u0634\u063A\u064A\u0644\u0627\u062A\u0647\u0627\u061F','Deleted.':'\u0627\u062A\u062D\u0630\u0641\u062A.','Workflow name':'\u0627\u0633\u0645 \u0627\u0644\u0623\u062A\u0645\u062A\u0629','Succeeded ':'\u0646\u062C\u062D',
'Parameters are not valid JSON':'\u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0645\u0634 JSON \u0635\u062D\u064A\u062D','Exported (keep the file private if it has raw keys inside)':'\u0627\u062A\u0635\u062F\u0651\u0631 (\u062E\u0644\u064A \u0627\u0644\u0645\u0644\u0641 \u0633\u0631\u064A \u0644\u0648 \u0641\u064A\u0647 \u0645\u0641\u0627\u062A\u064A\u062D \u0645\u0643\u062A\u0648\u0628\u0629 \u062C\u0648\u0627\u0647)',
'Fields ({{templates}} allowed)':'\u0627\u0644\u062D\u0642\u0648\u0644 (\u0645\u0633\u0645\u0648\u062D \u0628\u0640 {{templates}})','Webhook URLs: ':'\u0631\u0648\u0627\u0628\u0637 Webhook: ','Select a node or a connection. ':'\u0627\u062E\u062A\u0627\u0631 node \u0623\u0648 \u0648\u0635\u0644\u0629. ','Drag nodes to move. Drag from the dot on a node\\'s right edge to another node to connect. Click a line or node to select.':'\u0627\u0633\u062D\u0628 \u0627\u0644\u0646\u0648\u062F\u0627\u062A \u0639\u0634\u0627\u0646 \u062A\u062D\u0631\u0643\u0647\u0627. \u0627\u0633\u062D\u0628 \u0645\u0646 \u0627\u0644\u0646\u0642\u0637\u0629 \u0639\u0644\u0649 \u0627\u0644\u062D\u0627\u0641\u0629 \u0627\u0644\u064A\u0645\u064A\u0646 \u0644\u0640\u0646\u0648\u062F \u062A\u0627\u0646\u064A\u0629 \u0639\u0634\u0627\u0646 \u062A\u0648\u0635\u0644. \u0627\u0636\u063A\u0637 \u0639\u0644\u0649 \u062E\u0637 \u0623\u0648 \u0646\u0648\u062F \u0639\u0634\u0627\u0646 \u062A\u062E\u062A\u0627\u0631\u0647\u0627.',
'Demo: the real Sentrix engine runs inside this page. Your workflows stay in this browser only. Webhook URLs, email (SMTP) and Slack need the server version; HTTP calls only work to sites that allow browsers (CORS).':'\u062A\u062C\u0631\u0628\u0629: \u0645\u062D\u0631\u0643 \u0633\u0646\u062A\u0631\u064A\u0643\u0633 \u0627\u0644\u062D\u0642\u064A\u0642\u064A \u0634\u063A\u0627\u0644 \u062C\u0648\u0647 \u0627\u0644\u0635\u0641\u062D\u0629 \u062F\u064A. \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0628\u062A\u0641\u0636\u0644 \u0641\u064A \u0627\u0644\u0645\u062A\u0635\u0641\u062D \u062F\u0647 \u0628\u0633. \u0631\u0648\u0627\u0628\u0637 Webhook \u0648\u0627\u0644\u0625\u064A\u0645\u064A\u0644 (SMTP) \u0648Slack \u0645\u062D\u062A\u0627\u062C\u0629 \u0646\u0633\u062E\u0629 \u0627\u0644\u0633\u064A\u0631\u0641\u0631\u060C \u0648\u0637\u0644\u0628\u0627\u062A HTTP \u0628\u062A\u0634\u062A\u063A\u0644 \u0628\u0633 \u0645\u0639 \u0645\u0648\u0627\u0642\u0639 \u0628\u062A\u0633\u0645\u062D \u0644\u0644\u0645\u062A\u0635\u0641\u062D\u0627\u062A (CORS).',
'Review':'\u0645\u0631\u0627\u062C\u0639\u0629','Triggers':'\u0627\u0644\u0645\u0634\u063A\u0651\u0644\u0627\u062A','Logic':'\u0645\u0646\u0637\u0642','Data':'\u0628\u064A\u0627\u0646\u0627\u062A','Web':'\u0648\u064A\u0628','Messaging':'\u0631\u0633\u0627\u0626\u0644','Apps':'\u062A\u0637\u0628\u064A\u0642\u0627\u062A','Sales':'\u0645\u0628\u064A\u0639\u0627\u062A','Monitoring':'\u0645\u0631\u0627\u0642\u0628\u0629',
'succeeded':'\u0646\u062C\u062D','failed':'\u0641\u0634\u0644','waiting':'\u0645\u0633\u062A\u0646\u064A','resolved':'\u0627\u062A\u062D\u0644','canceled':'\u0627\u062A\u0644\u063A\u0649','running':'\u0634\u063A\u0651\u0627\u0644','skipped':'\u0627\u062A\u062E\u0637\u0649','ok':'\u062A\u0645\u0627\u0645','interrupted':'\u0627\u062A\u0642\u0637\u0639','queued':'\u0641\u064A \u0627\u0644\u0637\u0627\u0628\u0648\u0631','failed-continued':'\u0641\u0634\u0644 \u0648\u0643\u0645\u0644','dry':'\u062A\u062C\u0631\u0628\u0629','All':'\u0627\u0644\u0643\u0644','Open mode: no login. ':'\u0648\u0636\u0639 \u0645\u0641\u062A\u0648\u062D: \u0645\u0646 \u063A\u064A\u0631 \u062A\u0633\u062C\u064A\u0644 \u062F\u062E\u0648\u0644. ','Turn on logins (create admin)':'\u0634\u063A\u0651\u0644 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 (\u0627\u0639\u0645\u0644 \u0623\u062F\u0645\u0646)','Save tags':'\u0627\u062D\u0641\u0638 \u0627\u0644\u0648\u0633\u0648\u0645','Tags saved':'\u0627\u0644\u0648\u0633\u0648\u0645 \u0627\u062A\u062D\u0641\u0638\u062A','tags, separated by commas (sales, urgent)':'\u0648\u0633\u0648\u0645\u060C \u0645\u0641\u0635\u0648\u0644\u0629 \u0628\u0641\u0627\u0635\u0644\u0629 (sales, urgent)','Webhook test':'\u062A\u062C\u0631\u0628\u0629 Webhook','Send test':'\u0627\u0628\u0639\u062A \u062A\u062C\u0631\u0628\u0629','Copy curl':'\u0627\u0646\u0633\u062E curl','Active: this URL accepts calls.':'\u0634\u063A\u0651\u0627\u0644: \u0627\u0644\u0631\u0627\u0628\u0637 \u062F\u0647 \u0628\u064A\u0633\u062A\u0642\u0628\u0644 \u0627\u0644\u0637\u0644\u0628\u0627\u062A.','Not active yet: press Activate first, otherwise the URL answers 404.':'\u0644\u0633\u0647 \u0645\u0634 \u0634\u063A\u0651\u0627\u0644: \u0627\u0636\u063A\u0637 \u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0623\u0648\u0644\u060C \u0648\u0625\u0644\u0627 \u0627\u0644\u0631\u0627\u0628\u0637 \u0647\u064A\u0631\u062F 404.','(dry)':'(\u062A\u062C\u0631\u0628\u0629)','not sent (dry run)':'\u0645\u0627\u0627\u062A\u0628\u0639\u062A\u0634 (\u062A\u062C\u0631\u0628\u0629)','Download the app':'\u062D\u0645\u0651\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642','Latest version for your device, always.':'\u0623\u062D\u062F\u062B \u0646\u0633\u062E\u0629 \u0644\u062C\u0647\u0627\u0632\u0643\u060C \u062F\u0627\u064A\u0645\u0627\u064B.','All platforms (Android, Windows, Mac, Linux, iPhone)':'\u0643\u0644 \u0627\u0644\u0645\u0646\u0635\u0627\u062A (\u0623\u0646\u062F\u0631\u0648\u064A\u062F\u060C \u0648\u064A\u0646\u062F\u0648\u0632\u060C \u0645\u0627\u0643\u060C \u0644\u064A\u0646\u0643\u0633\u060C \u0622\u064A\u0641\u0648\u0646)'};
const PRE={' \xB7 assigned to ':' \xB7 \u0645\u0639\u064A\u0651\u0646 \u0644\u0640 ',' \xB7 needs: ':' \xB7 \u0645\u062D\u062A\u0627\u062C: ',' \xB7 no keys needed':' \xB7 \u0645\u0646 \u063A\u064A\u0631 \u0645\u0641\u0627\u062A\u064A\u062D',' \xB7 waiting since ':' \xB7 \u0645\u0633\u062A\u0646\u064A \u0645\u0646 ','Connected ':'\u0627\u062A\u0648\u0635\u0644 ','Saved, now v':'\u0627\u062A\u062D\u0641\u0638\u060C \u062F\u0644\u0648\u0642\u062A\u064A v','Updated ':'\u0627\u062A\u062D\u062F\u0651\u062B ','Parameters updated for ':'\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u062A\u062D\u062F\u0651\u062B\u062A \u0644\u0640 ','Import failed: ':'\u0627\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F \u0641\u0634\u0644: ','Run ':'\u062A\u0634\u063A\u064A\u0644 ','New password for ':'\u0628\u0627\u0633\u0648\u0631\u062F \u062C\u062F\u064A\u062F \u0644\u0640 ','Delete ':'\u0627\u062D\u0630\u0641 ','Let your team sign in with your own identity provider (Okta, Entra ID, Auth0, Keycloak...). Register this redirect URL there: ':'\u062E\u0644\u064A \u0641\u0631\u064A\u0642\u0643 \u064A\u0633\u062C\u0651\u0644 \u062F\u062E\u0648\u0644 \u0628\u0645\u0632\u0648\u0651\u062F \u0627\u0644\u0647\u0648\u064A\u0629 \u0628\u062A\u0627\u0639\u0643 (Okta \u0623\u0648 Entra ID \u0623\u0648 Auth0 \u0623\u0648 Keycloak...). \u0633\u062C\u0651\u0644 \u0631\u0627\u0628\u0637 \u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u062F\u0647 \u0639\u0646\u062F\u0647\u0645: ',};
const RX=[[/^(\\d+) node types\\. Example settings are shown under each one\\.$/,'$1 \u0646\u0648\u0639 \u0639\u0646\u0635\u0631. \u0623\u0645\u062B\u0644\u0629 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0638\u0627\u0647\u0631\u0629 \u062A\u062D\u062A \u0643\u0644 \u0648\u0627\u062D\u062F.'],[/^(\\d+) nodes \\xB7 needs: (.+)$/,'$1 \u0639\u0646\u0635\u0631 \xB7 \u0645\u062D\u062A\u0627\u062C: $2'],[/^(\\d+) nodes \\xB7 no keys needed$/,'$1 \u0639\u0646\u0635\u0631 \xB7 \u0645\u0646 \u063A\u064A\u0631 \u0645\u0641\u0627\u062A\u064A\u062D'],[/^(\\d+) failed in 24h$/,'$1 \u0641\u0634\u0644 \u0641\u064A 24 \u0633\u0627\u0639\u0629'],[/^\\s*(\\d+) (min|h|d) ago$/,(m,n,u)=>' \u0645\u0646 '+n+' '+({min:'\u062F\u0642\u064A\u0642\u0629',h:'\u0633\u0627\u0639\u0629',d:'\u064A\u0648\u0645'})[u]],[/^\\s*just now$/,' \u062F\u0644\u0648\u0642\u062A\u064A'],[/^(\\d+) nodes, v(\\d+)$/,'$1 \u0639\u0646\u0635\u0631\u060C \u0646\u0633\u062E\u0629 $2'],[/^(\\d+) nodes$/,'$1 \u0639\u0646\u0635\u0631'],[/^(\\d+) runs deleted$/,'\u0627\u062A\u0645\u0633\u062D $1 \u062A\u0634\u063A\u064A\u0644'],[/^(\\d+) nodes, (\\d+) connections\\.$/,'$1 nodes\u060C $2 \u0648\u0635\u0644\u0629.'],[/^(.*) \xB7 (\\d+) steps$/,'$1 \xB7 $2 \u062E\u0637\u0648\u0629'],[/^Webhook URLs: (.*)$/,'\u0631\u0648\u0627\u0628\u0637 Webhook: $1'],[/^Delete finished runs older than (\\d+) days\\? This cannot be undone\\.$/,'\u062A\u0645\u0633\u062D \u0627\u0644\u062A\u0634\u063A\u064A\u0644\u0627\u062A \u0627\u0644\u062E\u0644\u0635\u0627\u0646\u0629 \u0627\u0644\u0623\u0642\u062F\u0645 \u0645\u0646 $1 \u064A\u0648\u0645\u061F \u0645\u064A\u0646\u0641\u0639\u0634 \u062A\u0631\u062C\u0639.'],[/^Run (\\w+) (\\w+)$/,'\u062A\u0634\u063A\u064A\u0644 $1 $2'],[/^Delete (.+)\\?$/,'\u062A\u062D\u0630\u0641 $1\u061F'],[/^(.*) is not valid JSON$/,'$1 \u0645\u0634 JSON \u0635\u062D\u064A\u062D'],[/^(.*?) \\((\\w+)\\)$/,(m,a,b)=>T(a)+' ('+(AR[b]||b)+')'],[/^Dry run (\\w+): nothing was sent$/,(m,a)=>'\u062A\u062C\u0631\u0628\u0629 '+(AR[a]||a)+': \u0645\u0641\u064A\u0634 \u062D\u0627\u062C\u0629 \u0627\u062A\u0628\u0639\u062A\u062A'],[/^Run (\\w+)$/,(m,a)=>'\u0627\u0644\u062A\u0634\u063A\u064A\u0644 '+(AR[a]||a)]];
function T(s){if(LANG!=='ar'||typeof s!=='string'||!s)return s;if(AR[s]!==undefined)return AR[s];for(const[r,t]of RX){if(r.test(s))return s.replace(r,t)}for(const k in PRE){if(s.startsWith(k))return PRE[k]+s.slice(k.length)}return s}
Object.assign(AR,{'Sent when a run of this workflow fails. Use {{workflow.name}}, {{run.error}}, {{run.failedNode}}, {{run.id}}. Keep keys in {{secrets.NAME}}.':'\u0628\u064A\u062A\u0628\u0639\u062A \u0644\u0645\u0627 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u062F\u064A \u064A\u0641\u0634\u0644. \u0627\u0633\u062A\u062E\u062F\u0645 {{workflow.name}} \u0648{{run.error}} \u0648{{run.failedNode}} \u0648{{run.id}}. \u0633\u064A\u0628 \u0627\u0644\u0645\u0641\u0627\u062A\u064A\u062D \u0641\u064A {{secrets.NAME}}.'});
if(LANG==='ar'){document.documentElement.lang='ar';document.documentElement.dir='rtl';
 const _a=window.alert,_c=window.confirm,_p=window.prompt;window.alert=m=>_a(T(String(m)));window.confirm=m=>_c(T(String(m)));window.prompt=(m,d)=>_p(T(String(m)),d)}
function trNode(root){if(LANG!=='ar'||!root)return;const apply=n=>{if(n.nodeType===3){const raw=n.nodeValue;const t=raw.trim();if(!t)return;if(raw.indexOf('\u2066')>=0)return;const tr=T(t);if(tr!==t){n.nodeValue=raw.replace(t,tr)}else if(/[A-Za-z]/.test(t)&&n.parentElement&&!n.parentElement.closest('[dir="ltr"]')){n.nodeValue=raw.replace(t,'\u2066'+t+'\u2069')}}};if(root.nodeType===3){apply(root);return}const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const l=[];while(w.nextNode())l.push(w.currentNode);l.forEach(apply);if(root.querySelectorAll){root.querySelectorAll('[placeholder]').forEach(e=>{const v=e.getAttribute('placeholder');if(v&&v.indexOf('\u2066')<0){const tv=T(v);e.setAttribute('placeholder',tv!==v?tv:'\u2066'+v+'\u2069')}});root.querySelectorAll('[title]').forEach(e=>{const v=e.getAttribute('title');if(v&&v.indexOf('\u2066')<0){const tv=T(v);e.setAttribute('title',tv!==v?tv:'\u2066'+v+'\u2069')}});root.querySelectorAll('[aria-label]').forEach(e=>{const v=e.getAttribute('aria-label');if(v&&v.indexOf('\u2066')<0){const tv=T(v);e.setAttribute('aria-label',tv!==v?tv:'\u2066'+v+'\u2069')}});root.querySelectorAll('input[type=button],input[type=submit],input[type=reset]').forEach(e=>{const v=e.getAttribute('value');if(v&&v.indexOf('\u2066')<0){const tv=T(v);e.setAttribute('value',tv!==v?tv:'\u2066'+v+'\u2069')}});root.querySelectorAll('option').forEach(e=>{const raw=e.textContent;const t=raw.trim();if(t&&t.indexOf('\u2066')<0){const tv=T(t);if(tv!==t)e.textContent=raw.replace(t,tv)}})}}
let __busy=false;const __obs=new MutationObserver(ms=>{if(LANG!=='ar'||__busy)return;__busy=true;try{for(const m of ms){if(m.type==='childList'){m.addedNodes.forEach(n=>{if(n.nodeType===1)trNode(n);else if(n.nodeType===3&&n.parentElement)trNode(n.parentElement)})}else if(m.type==='characterData'&&m.target.parentElement){trNode(m.target.parentElement)}}}finally{__busy=false}});
function trStatic(root){if(LANG!=='ar')return;trNode(root);if(!__obs.__on){__obs.__on=1;__obs.observe(document.body,{childList:true,subtree:true,characterData:true})}}
const $=s=>document.querySelector(s);let KEY=(()=>{const m=location.hash.match(/sso=([^&]+)/);if(m){sessionStorage.setItem('sx-key',decodeURIComponent(m[1]));history.replaceState(null,'',location.pathname)}return sessionStorage.getItem('sx-key')||''})(),WS=localStorage.getItem('sx-ws')||'',cur=null;$('#key').value=KEY;
const el=(t,a={},...k)=>{const e=document.createElement(t);for(const[x,v]of Object.entries(a)){if(x==='class')e.className=v;else if(x.startsWith('on'))e.addEventListener(x.slice(2),v);else e.setAttribute(x,(x==='placeholder'||x==='title')?T(v):v)}for(const c of k.flat())e.append(c&&c.nodeType?c:T(String(c??'')));return e};
async function api(m,p,b){const r=await fetch(p,{method:m,headers:{'content-type':'application/json',...(KEY?{authorization:'Bearer '+KEY}:{}),...(WS&&WS!=='main'?{'x-workspace':WS}:{})},body:b===undefined?undefined:JSON.stringify(b)});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error||r.status)+(j.details?': '+j.details.join('; '):''));return j}
const fmt=v=>JSON.stringify(v,null,2);
let TAGF='',QF='',SHOWARC=false;
async function loadList(){try{const{workflows:every}=await api('GET','/api/workflows');const narc=every.filter(w=>w.archived).length;const all=every.filter(w=>!!w.archived===SHOWARC);const l=$('#list');l.replaceChildren();if(narc||SHOWARC)l.append(el('button',{class:'g',style:'padding:3px 10px;min-height:0;font-size:12px;margin-bottom:8px',onclick:()=>{SHOWARC=!SHOWARC;loadList()}},SHOWARC?'Back to workflows':'Archived ('+narc+')'));if(!all.length)l.append(el('div',{class:'mut'},SHOWARC?'Nothing archived.':'No workflows yet.'));
 const tg=[...new Set(all.flatMap(w=>w.tags||[]))].sort();if(TAGF&&!tg.includes(TAGF))TAGF='';if(tg.length)l.append(el('div',{class:'row',style:'margin-bottom:8px'},...['',...tg].map(t=>el('button',{class:t===TAGF?'':'g',style:'padding:3px 10px;min-height:0;font-size:12px',onclick:()=>{TAGF=t;loadList()}},t||'All'))));const ql=QF.trim().toLowerCase();const hay=w=>[w.name,...(w.tags||[]),...(w.nodeTypes||[])].join(' ').toLowerCase();
 if(all.length>3||QF){const si=el('input',{placeholder:'Search workflows (name, tag or node type)',value:QF,style:'margin-bottom:8px'});si.oninput=()=>{QF=si.value;const p=si.selectionStart;loadList().then(()=>{const n=$('#list input');if(n){n.focus();n.setSelectionRange(p,p)}})};l.prepend(si)}
 const workflows=all.filter(w=>(!TAGF||(w.tags||[]).includes(TAGF))&&(!ql||ql.split(/\\s+/).every(t=>hay(w).includes(t))));if(all.length&&!workflows.length)l.append(el('div',{class:'mut'},'No workflows match.'));
 for(const w of workflows)l.append(el('div',{class:'wf'+(cur===w.id?' sel':''),onclick:()=>open(w.id)},el('b',{},w.name),' ',el('span',{class:'pill '+(w.active?'ok':'skipped')},w.active?'active':'off'),el('div',{class:'mut'},w.nodes+' nodes, v'+w.version),w.lastRun?el('div',{class:'mut'},'Last run: ',el('span',{class:'pill '+w.lastRun.status},w.lastRun.status),w.lastRun.at?' '+ago(w.lastRun.at):'',w.failed24h?el('span',{class:'pill failed',style:'margin-inline-start:6px'},w.failed24h+' failed in 24h'):''):'',(w.tags||[]).length?el('div',{class:'row'},...w.tags.map(t=>el('span',{class:'pill'},t))):''));guide()}catch(e){$('#list').textContent=e.message}}
const ago=t=>{const m=Math.max(0,Math.round((Date.now()-Date.parse(t))/60000));return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
function guide(){const d=$('#detail');if(cur||!d||d.dataset.open)return;d.classList.remove('mut');
 const go=n=>()=>{tab=n;show()};
 const LGS=[['en','English'],['ar','\u0627\u0644\u0639\u0631\u0628\u064A\u0629'],['fr','Fran\xE7ais'],['es','Espa\xF1ol'],['de','Deutsch'],['tr','T\xFCrk\xE7e'],['pt','Portugu\xEAs'],['ru','\u0420\u0443\u0441\u0441\u043A\u0438\u0439'],['hi','\u0939\u093F\u0928\u094D\u0926\u0940'],['zh-CN','\u4E2D\u6587'],['ur','\u0627\u0631\u062F\u0648'],['id','Bahasa Indonesia']];
 const curL=localStorage.getItem('sx-tl')||LANG;
 const lg=el('select',{translate:'no','aria-label':'Language',style:'min-width:10rem',onchange:e=>{const c=e.target.value;if(c==='en'||c==='ar'){localStorage.setItem('sx-lang',c);localStorage.removeItem('sx-tl')}else{localStorage.setItem('sx-lang','en');localStorage.setItem('sx-tl',c)}location.reload()}},...LGS.map(([c,n])=>{const o=el('option',{value:c},n);if(c===curL)o.selected=true;return o}));
 d.replaceChildren(el('div',{class:'row',style:'margin-bottom:8px;align-items:center;gap:8px'},el('span',{class:'mut',translate:'no'},'Language'),lg),el('h2',{},'Welcome to Sentrix'),el('div',{class:'mut'},'Sentrix runs your automations for you: something happens (a webhook, a schedule), then it does the steps.'),el('div',{style:'margin:14px 0 4px'},el('a',{href:'/dl',style:'display:inline-block;padding:13px 26px;border-radius:99px;background:linear-gradient(110deg,#9cc4ff,#5b7cfa);color:#070a14;font-weight:700;text-decoration:none'},'Download the app'),el('div',{class:'mut',style:'font-size:12px;margin-top:6px'},'Latest version for your device, always.')),el('h3',{},'Getting started'),el('ol',{style:'line-height:1.8;padding-inline-start:20px'},
  el('li',{},'Start from a ',el('a',{href:'#',onclick:e=>{e.preventDefault();go('Templates')()}},'template'),' or press New for an empty workflow.'),
  el('li',{},'Press Run with sample data. It runs without sending anything real (dry run).'),
  el('li',{},'Open a failed run and read "Why it failed".'),
  el('li',{},'Look up any node in the ',el('a',{href:'#',onclick:e=>{e.preventDefault();go('Nodes')()}},'Nodes'),' tab.'),
  el('li',{},'Switch a workflow on only when you are happy with it.')),el('div',{class:'mut'},'Pick a workflow on the left to see it here.'))}
function layout(g){const d={};const inc={};g.nodes.forEach(n=>{d[n.id]=0;inc[n.id]=[]});g.edges.forEach(e=>inc[e.to]&&inc[e.to].push(e.from));
 for(let i=0;i<g.nodes.length;i++)g.nodes.forEach(n=>{for(const f of inc[n.id])d[n.id]=Math.max(d[n.id],d[f]+1)});const cols={};g.nodes.forEach(n=>(cols[d[n.id]]??=[]).push(n));return{d,cols}}
function graphSvg(g,steps){const{d,cols}=layout(g),W=150,H=44,P={};Object.entries(cols).forEach(([c,ns])=>ns.forEach((n,i)=>P[n.id]={x:10+c*190,y:10+i*70}));
 const S={};(steps||[]).forEach(s=>S[s.nodeId]=s.status);const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');const mx=Math.max(...Object.values(P).map(p=>p.x))+W+10,my=Math.max(...Object.values(P).map(p=>p.y))+H+10;svg.setAttribute('viewBox','0 0 '+mx+' '+my);
 const mk=(t,a,tx)=>{const e=document.createElementNS(ns,t);for(const[k,v]of Object.entries(a))e.setAttribute(k,v);if(tx!==undefined)e.textContent=tx;return e};
 for(const e of g.edges){const a=P[e.from],b=P[e.to];if(!a||!b)continue;svg.append(mk('path',{d:\`M\${a.x+W},\${a.y+H/2} C\${a.x+W+40},\${a.y+H/2} \${b.x-40},\${b.y+H/2} \${b.x},\${b.y+H/2}\`,fill:'none',stroke:'#5b7cfa','stroke-width':1.5}));if(e.port&&e.port!=='main')svg.append(mk('text',{x:(a.x+W+b.x)/2,y:(a.y+b.y)/2+H/2-4,fill:'#9aa4bd','font-size':10},e.port))}
 const col={ok:'#34d399',failed:'#fb7185','failed-continued':'#fbbf24',skipped:'#555b70'};
 for(const n of g.nodes){const p=P[n.id];svg.append(mk('rect',{x:p.x,y:p.y,width:W,height:H,rx:10,fill:'#10152a',stroke:col[S[n.id]]||'#3a4468','stroke-width':S[n.id]?2:1}));svg.append(mk('text',{x:p.x+10,y:p.y+19,fill:'#eef1fa','font-size':12,'font-weight':700},n.id.slice(0,20)));svg.append(mk('text',{x:p.x+10,y:p.y+35,fill:'#9aa4bd','font-size':10},n.type))}
 return svg}

const GROUPS={"Triggers": ["trigger.manual", "trigger.webhook", "trigger.cron"], "Logic": ["logic.if", "logic.switch", "logic.foreach", "logic.set", "logic.delay", "logic.stop", "logic.noop"], "Data": ["data.filter", "data.map", "data.sort", "data.limit", "data.unique", "data.aggregate", "data.pick", "data.merge", "data.split", "data.text", "data.regex", "data.math", "data.json", "data.datetime", "data.encode", "data.random", "data.template", "data.htmlTable", "data.csv", "data.lookup"], "Web": ["http.request", "graphql.request", "rss.read"], "Messaging": ["slack.webhook", "discord.webhook", "teams.webhook", "telegram.send", "whatsapp.cloud", "twilio.sms", "ntfy.push"], "Email": ["email.smtp", "sendgrid.email", "resend.email"], "Review": ["review.approval"], "Flow": ["flow.call", "wait.webhook"], "Apps": ["sheets.appendRow", "sheets.readRange", "gmail.send", "gmail.list", "airtable.create", "notion.createPage", "github.createIssue", "openai.chat"]};const DEF={"trigger.manual": {}, "trigger.webhook": {"path": "/hook"}, "trigger.cron": {"cron": "*/5 * * * *"}, "logic.if": {"left": "{{last.value}}", "op": "eq", "right": ""}, "logic.switch": {"value": "{{trigger.kind}}", "cases": [{"value": "a", "port": "A"}, {"value": "b", "port": "B"}], "default": "other"}, "logic.foreach": {"items": "{{trigger.body.items}}", "do": {"type": "logic.set", "params": {"values": {"item": "{{item}}"}}}}, "logic.set": {"values": {}}, "logic.delay": {"ms": 1000}, "logic.stop": {"message": "stopped"}, "logic.noop": {}, "flow.call": {"workflow": "", "payload": {}}, "wait.webhook": {"title": "Waiting for an event", "message": "", "timeoutMinutes": 60}, "review.approval": {"title": "Approve this?", "message": "{{trigger}}", "assignee": ""}, "data.filter": {"items": "{{trigger.items}}", "condition": {"left": "{{item.value}}", "op": "gte", "right": 10}}, "data.map": {"items": "{{trigger.items}}", "value": {"label": "{{item.name}}"}}, "data.sort": {"items": "{{trigger.items}}", "by": "name", "order": "asc"}, "data.limit": {"items": "{{trigger.items}}", "max": 10}, "data.unique": {"items": "{{trigger.items}}", "by": "id"}, "data.aggregate": {"items": "{{trigger.items}}", "field": "value"}, "data.pick": {"from": "{{trigger}}", "keys": "name,email"}, "data.merge": {"objects": ["{{trigger}}", {"extra": 1}]}, "data.split": {"items": "{{trigger.items}}", "size": 10}, "data.text": {"op": "upper", "text": "{{trigger.text}}"}, "data.regex": {"pattern": "(\\\\d+)", "text": "{{trigger.text}}"}, "data.math": {"op": "add", "a": 1, "b": 2}, "data.json": {"op": "parse", "text": "{{trigger.raw}}"}, "data.datetime": {"op": "now", "format": "YYYY-MM-DD HH:mm"}, "data.encode": {"op": "base64", "text": "{{trigger.text}}"}, "data.random": {"min": 1, "max": 100}, "data.htmlTable": {"items": "{{trigger.items}}", "columns": "name,total", "title": "Report"}, "data.csv": {"op": "parse", "text": "{{trigger.csv}}"}, "data.lookup": {"items": "{{trigger.items}}", "key": "id", "value": "", "field": "", "default": null}, "data.template": {"text": "Hello {{trigger.name}}"}, "http.request": {"method": "GET", "url": "https://"}, "graphql.request": {"url": "https://", "query": "{ __typename }"}, "rss.read": {"url": "https://", "max": 10}, "slack.webhook": {"url": "{{secrets.SLACK_URL}}", "text": "Hello"}, "discord.webhook": {"url": "{{secrets.DISCORD_URL}}", "content": "Hello"}, "teams.webhook": {"url": "{{secrets.TEAMS_URL}}", "text": "Hello"}, "telegram.send": {"token": "{{secrets.TELEGRAM_TOKEN}}", "chatId": "", "text": "Hello"}, "whatsapp.cloud": {"token": "{{secrets.WHATSAPP_TOKEN}}", "phoneNumberId": "", "to": "", "text": "Hello"}, "twilio.sms": {"accountSid": "{{secrets.TWILIO_SID}}", "authToken": "{{secrets.TWILIO_TOKEN}}", "from": "", "to": "", "body": "Hello"}, "ntfy.push": {"topic": "my-topic", "message": "Hello"}, "email.smtp": {"to": "", "subject": "", "text": ""}, "sendgrid.email": {"apiKey": "{{secrets.SENDGRID_KEY}}", "from": "", "to": "", "subject": "", "text": ""}, "resend.email": {"apiKey": "{{secrets.RESEND_KEY}}", "from": "", "to": "", "subject": "", "text": ""}, "sheets.appendRow": {"clientId": "{{secrets.GOOGLE_CLIENT_ID}}", "clientSecret": "{{secrets.GOOGLE_CLIENT_SECRET}}", "refreshToken": "{{secrets.GOOGLE_REFRESH_TOKEN}}", "spreadsheetId": "", "range": "Sheet1!A1", "values": ["{{trigger.name}}", "{{trigger.email}}"]}, "sheets.readRange": {"clientId": "{{secrets.GOOGLE_CLIENT_ID}}", "clientSecret": "{{secrets.GOOGLE_CLIENT_SECRET}}", "refreshToken": "{{secrets.GOOGLE_REFRESH_TOKEN}}", "spreadsheetId": "", "range": "Sheet1!A1:D100"}, "gmail.send": {"clientId": "{{secrets.GOOGLE_CLIENT_ID}}", "clientSecret": "{{secrets.GOOGLE_CLIENT_SECRET}}", "refreshToken": "{{secrets.GOOGLE_REFRESH_TOKEN}}", "to": "", "subject": "", "text": ""}, "gmail.list": {"clientId": "{{secrets.GOOGLE_CLIENT_ID}}", "clientSecret": "{{secrets.GOOGLE_CLIENT_SECRET}}", "refreshToken": "{{secrets.GOOGLE_REFRESH_TOKEN}}", "query": "is:unread", "max": 10}, "airtable.create": {"token": "{{secrets.AIRTABLE_TOKEN}}", "baseId": "", "table": "", "fields": {}}, "notion.createPage": {"token": "{{secrets.NOTION_TOKEN}}", "databaseId": "", "properties": {}}, "github.createIssue": {"token": "{{secrets.GITHUB_TOKEN}}", "repo": "owner/name", "title": ""}, "openai.chat": {"apiKey": "{{secrets.OPENAI_KEY}}", "prompt": "", "system": ""}};
function visualEditor(graph,box,say){
 const g=JSON.parse(JSON.stringify(graph));const L=layout(g);const NW=150,NH=48;
 g.nodes.forEach(n=>{if(!n.ui){const i=L.cols[L.d[n.id]].indexOf(g.nodes.find(x=>x.id===n.id));n.ui={x:20+L.d[n.id]*200,y:20+Math.max(0,i)*80}}});
 let sel=null,selE=-1,drag=null,zoom=1;const hist=[],redoS=[];const snap=()=>{redoS.length=0;hist.push(JSON.stringify(g));if(hist.length>60)hist.shift()};const undo=()=>{if(!hist.length){say('Nothing to undo');return}redoS.push(JSON.stringify(g));const o=JSON.parse(hist.pop());g.nodes=o.nodes;g.edges=o.edges;sel=null;selE=-1;draw();panel();say('Undone')};const redo=()=>{if(!redoS.length){say('Nothing to redo');return}hist.push(JSON.stringify(g));const o=JSON.parse(redoS.pop());g.nodes=o.nodes;g.edges=o.edges;sel=null;selE=-1;draw();panel();say('Redone')};const ns='http://www.w3.org/2000/svg';
 const mk=(t,a={},tx)=>{const e=document.createElementNS(ns,t);for(const[k,v]of Object.entries(a))e.setAttribute(k,v);if(tx!==undefined)e.textContent=tx;return e};
 const svg=mk('svg',{id:'cv'});const wrap=el('div',{style:'overflow:auto;max-height:520px'},svg);const setZ=z=>{zoom=Math.min(3,Math.max(.4,z));svg.style.width=(100*zoom)+'%'};const insp=el('div',{class:'insp card'});
 const types=el('select',{});for(const[gn,list]of Object.entries(GROUPS)){const og=el('optgroup',{label:gn});list.forEach(t=>og.append(el('option',{value:t},t)));types.append(og)}
 const add=el('button',{class:'g',onclick:()=>{snap();const t=types.value;let i=1,id;const base=t.split('.')[1];do id=base+(i>1?'-'+i:'');while(g.nodes.some(n=>n.id===id)&&++i);
   const mx=Math.max(20,...g.nodes.map(n=>n.ui.x+200));g.nodes.push({id,type:t,params:JSON.parse(JSON.stringify(DEF[t])),ui:{x:Math.min(mx,640),y:20+(g.nodes.length%4)*80}});sel=id;selE=-1;draw()}},'+ Add node');
 box.replaceChildren(el('div',{class:'row',style:'margin-bottom:6px'},types,add,el('button',{class:'g',onclick:undo},'Undo'),el('button',{class:'g',onclick:redo},'Redo'),el('button',{class:'g',onclick:()=>setZ(zoom/1.25)},'-'),el('button',{class:'g',onclick:()=>setZ(1)},'100%'),el('button',{class:'g',onclick:()=>setZ(zoom*1.25)},'+'),el('span',{class:'mut'},'Drag nodes to move. Drag from the dot on a node\\'s right edge to another node to connect. Click a line or node to select.')),el('div',{class:'ed'},wrap,insp));
 const pt=(e)=>{const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse())};
 const outs=n=>{let ps=null;if(n.type==='logic.if')ps=['true','false'];else if(n.type==='review.approval')ps=['approved','rejected'];else if(n.type==='logic.switch'){const pp=n.params||{};ps=[...(Array.isArray(pp.cases)?pp.cases.map(c=>String(c.port||c.value)):[]),String(pp.default||'default')];ps=[...new Set(ps)]}if(!ps)return[['main',NH/2]];return ps.map((x,i)=>[x,NH*(i+1)/(ps.length+1)])};
 const outPos=(n,port)=>{const o=outs(n).find(x=>x[0]===(port||'main'))||outs(n)[0];return{x:n.ui.x+NW,y:n.ui.y+o[1]}};
 function draw(){svg.replaceChildren();const mx=Math.max(560,...g.nodes.map(n=>n.ui.x+NW+30)),my=Math.max(240,...g.nodes.map(n=>n.ui.y+NH+30));svg.setAttribute('viewBox',\`0 0 \${mx} \${my}\`);
  g.edges.forEach((e,i)=>{const a=g.nodes.find(n=>n.id===e.from),b=g.nodes.find(n=>n.id===e.to);if(!a||!b)return;const s=outPos(a,e.port),t={x:b.ui.x,y:b.ui.y+NH/2};
   const d=\`M\${s.x},\${s.y} C\${s.x+50},\${s.y} \${t.x-50},\${t.y} \${t.x},\${t.y}\`;
   svg.append(mk('path',{d,fill:'none',stroke:'transparent','stroke-width':14,style:'cursor:pointer','data-edge':i}));svg.append(mk('path',{d,fill:'none',stroke:i===selE?'#fbbf24':'#5b7cfa','stroke-width':2,'pointer-events':'none'}));
   if(e.port&&e.port!=='main')svg.append(mk('text',{x:s.x+8,y:s.y-4,fill:'#9aa4bd','font-size':10,'pointer-events':'none'},e.port))});
  svg.querySelectorAll('[data-edge]').forEach(p=>p.addEventListener('pointerdown',ev=>{ev.stopPropagation();selE=+p.dataset.edge;sel=null;draw();panel()}));
  if(drag&&drag.kind==='wire'){const a=g.nodes.find(n=>n.id===drag.from),s=outPos(a,drag.port);svg.append(mk('line',{x1:s.x,y1:s.y,x2:drag.x,y2:drag.y,stroke:'#9cc4ff','stroke-dasharray':'4 3','pointer-events':'none'}))}
  for(const n of g.nodes){const G=mk('g',{class:'nd','data-id':n.id});const trig=n.type.startsWith('trigger.');
   G.append(mk('rect',{x:n.ui.x,y:n.ui.y,width:NW,height:NH,rx:10,fill:trig?'#14224a':'#10152a',stroke:n.id===sel?'#fbbf24':'#3a4468','stroke-width':n.id===sel?2:1}));
   G.append(mk('text',{x:n.ui.x+10,y:n.ui.y+20,fill:'#eef1fa','font-size':12,'font-weight':700,'pointer-events':'none'},n.id.slice(0,18)));G.append(mk('text',{x:n.ui.x+10,y:n.ui.y+36,fill:'#9aa4bd','font-size':10,'pointer-events':'none'},n.type));
   if(!trig)G.append(mk('circle',{cx:n.ui.x,cy:n.ui.y+NH/2,r:5,fill:'#5b7cfa','data-in':n.id}));
   for(const[port,y]of outs(n)){G.append(mk('circle',{class:'port',cx:n.ui.x+NW,cy:n.ui.y+y,r:6,fill:(port==='false'||port==='rejected')?'#fb7185':(port==='true'||port==='approved')?'#34d399':'#9cc4ff','data-out':n.id,'data-port':port}));}
   svg.append(G)}
 }
 document.addEventListener('keydown',e=>{if(!box.isConnected||/INPUT|TEXTAREA|SELECT/.test((e.target||{}).tagName||''))return;const k=e.key,mod=e.ctrlKey||e.metaKey,sn=sel&&g.nodes.find(n=>n.id===sel);
  if(mod&&k.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
  else if(mod&&k.toLowerCase()==='y'){e.preventDefault();redo()}
  else if((k==='Delete'||k==='Backspace')&&(sn||selE>=0)){e.preventDefault();snap();if(sn){g.nodes=g.nodes.filter(x=>x.id!==sn.id);g.edges=g.edges.filter(x=>x.from!==sn.id&&x.to!==sn.id);sel=null}else{g.edges.splice(selE,1);selE=-1}draw();panel()}
  else if(mod&&k.toLowerCase()==='d'&&sn){e.preventDefault();snap();let i=2,id;do id=sn.id.replace(/-\\d+$/,'')+'-'+i++;while(g.nodes.some(n=>n.id===id));g.nodes.push({id,type:sn.type,params:JSON.parse(JSON.stringify(sn.params)),ui:{x:sn.ui.x+30,y:sn.ui.y+30}});sel=id;draw();panel();say('Node duplicated (links are not copied)')}
  else if(k==='Escape'&&(sel||selE>=0)){sel=null;selE=-1;draw();panel()}
  else if(sn&&k.startsWith('Arrow')){e.preventDefault();snap();const d=e.shiftKey?50:10;if(k==='ArrowLeft')sn.ui.x=Math.max(0,sn.ui.x-d);if(k==='ArrowRight')sn.ui.x+=d;if(k==='ArrowUp')sn.ui.y=Math.max(0,sn.ui.y-d);if(k==='ArrowDown')sn.ui.y+=d;draw()}
 });
 svg.addEventListener('pointerdown',ev=>{const t=ev.target,p=pt(ev);try{svg.setPointerCapture(ev.pointerId)}catch{}
  if(t.dataset.out){drag={kind:'wire',from:t.dataset.out,port:t.dataset.port,x:p.x,y:p.y};return}
  const G=t.closest&&t.closest('.nd');if(G){const n=g.nodes.find(x=>x.id===G.dataset.id);snap();sel=n.id;selE=-1;drag={kind:'move',n,dx:p.x-n.ui.x,dy:p.y-n.ui.y};draw();panel();return}
  sel=null;selE=-1;draw();panel()});
 svg.addEventListener('pointermove',ev=>{if(!drag)return;const p=pt(ev);if(drag.kind==='move'){drag.n.ui.x=Math.max(0,Math.round(p.x-drag.dx));drag.n.ui.y=Math.max(0,Math.round(p.y-drag.dy))}else{drag.x=p.x;drag.y=p.y}draw()});
 svg.addEventListener('pointerup',ev=>{if(drag&&drag.kind==='wire'){const p=pt(ev);const tn=g.nodes.find(n=>!n.type.startsWith('trigger.')&&n.id!==drag.from&&p.x>=n.ui.x-12&&p.x<=n.ui.x+NW&&p.y>=n.ui.y&&p.y<=n.ui.y+NH);
   if(tn&&!g.edges.some(e=>e.from===drag.from&&e.to===tn.id&&(e.port||'main')===drag.port)){snap();const e={from:drag.from,to:tn.id};if(drag.port!=='main')e.port=drag.port;g.edges.push(e);say('Connected '+drag.from+' to '+tn.id)}}
  drag=null;draw()});
 function panel(){insp.replaceChildren();const n=g.nodes.find(x=>x.id===sel);
  if(selE>=0&&g.edges[selE]){const e=g.edges[selE];insp.append(el('b',{},'Connection'),el('div',{class:'mut'},e.from+' to '+e.to+(e.port?' ('+e.port+')':'')),el('button',{class:'g',onclick:()=>{snap();g.edges.splice(selE,1);selE=-1;draw();panel()}},'Delete connection'));return}
  if(!n){const _c=(n,s,d,p)=>LANG==='ar'?(n===1?s:(n===2?d:(n>=3&&n<=10?p:s))):(n===1?s:p);insp.append(el('div',{class:'mut'},LANG==='ar'?'\u0627\u062E\u062A\u0627\u0631 \u0646\u0648\u062F \u0623\u0648 \u0648\u0635\u0644\u0629. '+_c(g.nodes.length,'\u0646\u0648\u062F','\u0646\u0648\u062F\u064A\u0646','\u0646\u0648\u062F\u0627\u062A')+'\u060C '+_c(g.edges.length,'\u0648\u0635\u0644\u0629','\u0648\u0635\u0644\u062A\u064A\u0646','\u0648\u0635\u0644\u0627\u062A')+'.':'Select a node or a connection. '+_c(g.nodes.length,'node','','nodes')+', '+_c(g.edges.length,'connection','','connections')+'.'));return}
  const pa=el('textarea',{spellcheck:'false',style:'min-height:130px'});pa.value=fmt(n.params||{});

  const P=n.params||(n.params={});const form=el('div',{class:'insp'});
  const keyType=(v)=>typeof v==='boolean'?'b':typeof v==='number'?'n':typeof v==='string'?'s':'j';
  const draw2=()=>{form.replaceChildren();for(const[k,v]of Object.entries(P)){const t=keyType(v);let inp;
    if(t==='b'){inp=el('input',{type:'checkbox'});inp.checked=v;inp.onchange=()=>{snap();P[k]=inp.checked;pa.value=fmt(P)}}
    else if(t==='n'){inp=el('input',{type:'text',value:String(v)});inp.onchange=()=>{snap();const x=inp.value.trim();P[k]=x!==''&&!isNaN(Number(x))?Number(x):x;pa.value=fmt(P)}}
    else if(t==='s'){inp=(v.length>60||v.includes('\\n'))?el('textarea',{style:'min-height:60px'}):el('input',{type:'text'});inp.value=v;inp.onchange=()=>{snap();const x=inp.value;P[k]=x;pa.value=fmt(P)}}
    else{inp=el('textarea',{style:'min-height:60px'});inp.value=fmt(v);inp.onchange=()=>{try{const x=JSON.parse(inp.value);snap();P[k]=x;pa.value=fmt(P);draw();say('Updated '+k)}catch{say(k+' is not valid JSON',1)}}}
    form.append(el('label',{},el('span',{class:'row',style:'justify-content:space-between'},k,el('a',{href:'#',style:'color:var(--bad)',onclick:e=>{e.preventDefault();snap();delete P[k];pa.value=fmt(P);draw2();draw()}},'remove')),inp))}
   const nk=el('input',{placeholder:'new field name'});form.append(el('div',{class:'row'},nk,el('button',{class:'g',onclick:()=>{const k=nk.value.trim();if(!k||k in P)return;snap();P[k]='';pa.value=fmt(P);draw2()}},'+ field')))};
  draw2();
  const num=(k,ph)=>{const i=el('input',{type:'number',min:0,placeholder:ph});i.value=(n.retry&&n.retry[k])??'';i.onchange=()=>{n.retry=n.retry||{max:0};n.retry[k]=i.value===''?undefined:Number(i.value);if(!n.retry.max)n.retry.max=0};return i};
  const co=el('input',{type:'checkbox'});co.checked=!!n.continueOnFail;co.onchange=()=>{n.continueOnFail=co.checked||undefined};
  insp.append(el('b',{},n.id),el('div',{class:'mut'},n.type),el('b',{},'Fields ({{templates}} allowed)'),form,el('details',{},el('summary',{class:'mut'},'Edit as JSON'),el('label',{},pa)),
   el('label',{},'Retries (max)',num('max','0')),el('label',{},'Backoff ms',num('backoffMs','500')),el('label',{style:'display:flex;gap:6px;align-items:center'},co,'Continue on fail (error port)'));
  pa.onchange=()=>{try{snap();n.params=JSON.parse(pa.value);say('Parameters updated for '+n.id);panel();draw()}catch(e){say('Parameters are not valid JSON',1)}};
  insp.append(el('button',{class:'g',onclick:()=>{snap();g.nodes=g.nodes.filter(x=>x.id!==n.id);g.edges=g.edges.filter(e=>e.from!==n.id&&e.to!==n.id);sel=null;draw();panel()}},'Delete node'))}
 draw();panel();
 return()=>{const out=JSON.parse(JSON.stringify(g));out.nodes.forEach(n=>{if(n.retry&&!n.retry.max)delete n.retry});return out}}

function samplePayload(graph){const o={};const num=/amount|total|price|qty|count|age|score|value|number|n$/i;
 const walk=v=>{if(typeof v==='string'){for(const m of v.matchAll(/\\{\\{\\s*trigger\\.([\\w.]+)/g)){const parts=m[1].split('.');let c=o;parts.forEach((k,i)=>{if(i===parts.length-1){if(!(k in c))c[k]=num.test(k)?100:'sample '+k}else{if(typeof c[k]!=='object'||c[k]===null)c[k]={};c=c[k]}})}}else if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')Object.values(v).forEach(walk)};
 (graph.nodes||[]).forEach(n=>walk(n.params));return o}
function payloadOf(pl,id){let v;try{v=JSON.parse(pl.value||'{}')}catch(e){throw new Error('Payload is not valid JSON: '+e.message)}if(v===null||typeof v!=='object'||Array.isArray(v))throw new Error('Payload must be a JSON object, like {"name":"Ana"}');try{localStorage.setItem('sx-pl-'+id,pl.value)}catch{}return v}
function versionsBox(w,id,say,reload){const out=el('div',{});const vs=(w.versions||[]).slice().reverse();
 const pretty=v=>v===undefined?'(none)':typeof v==='string'?JSON.stringify(v):JSON.stringify(v);
 const show=async v=>{try{const d=await api('GET',\`/api/workflows/\${id}/diff?from=\${v}&to=\${w.version}\`);const ch=[];
  d.nodes.added.forEach(n=>ch.push(el('div',{class:'ok'},'+ node '+n.id+' ('+n.type+')')));d.nodes.removed.forEach(n=>ch.push(el('div',{class:'failed'},'- node '+n.id+' ('+n.type+')')));
  d.nodes.changed.forEach(n=>{ch.push(el('div',{},el('b',{},'~ '+n.id),el('span',{class:'mut'},' '+n.type)));n.changes.forEach(c=>ch.push(el('div',{class:'mut',style:'margin-left:14px;word-break:break-all'},c.path+': '+pretty(c.from)+' \u2192 '+pretty(c.to))))});
  if(d.nodes.moved.length)ch.push(el('div',{class:'mut'},'moved: '+d.nodes.moved.join(', ')));
  d.edges.added.forEach(e=>ch.push(el('div',{class:'ok'},'+ link '+e)));d.edges.removed.forEach(e=>ch.push(el('div',{class:'failed'},'- link '+e)));
  out.replaceChildren(el('div',{class:'card'},el('b',{},'v'+d.from+' \u2192 v'+d.to),d.identical&&!d.nodes.moved.length?el('div',{class:'mut'},'No difference.'):'',...ch))}catch(e){say(e.message,1)}};
 const restore=async v=>{if(!confirm('Restore v'+v+' as a new version? History is kept.'))return;try{const u=await api('POST',\`/api/workflows/\${id}/restore\`,{version:v});say('Restored, now v'+u.version);reload()}catch(e){say(e.message,1)}};
 return el('div',{},el('h3',{style:'margin-top:12px'},'Version history'),...vs.map(x=>el('div',{class:'row wf'},el('b',{},LANG==='ar'?('v'+x.v+(x.v===w.version?' (\u0627\u0644\u062D\u0627\u0644\u064A\u0629)':'')):('v'+x.v+(x.v===w.version?' (current)':''))),el('span',{class:'mut'},new Date(x.createdAt).toLocaleString()),x.v===w.version?'':el('button',{class:'g',onclick:()=>show(x.v)},'Compare with current'),x.v===w.version?'':el('button',{class:'g',onclick:()=>restore(x.v)},'Restore'))),out)}
function tagsBox(w,id,say){const i=el('input',{placeholder:'tags, separated by commas (sales, urgent)',value:(w.tags||[]).join(', ')});return el('div',{class:'row',style:'margin-top:8px'},i,el('button',{class:'g',onclick:async()=>{try{await api('PUT','/api/workflows/'+id,{tags:i.value.split(',').map(x=>x.trim()).filter(Boolean)});say('Tags saved');loadList()}catch(e){say(e.message,1)}}},'Save tags'))}
function hookBox(w,id,out){const hs=w.graph.nodes.filter(n=>n.type==='trigger.webhook');if(!hs.length)return '';
 return el('div',{style:'margin-top:10px'},el('h3',{},'Webhook test'),...hs.map(n=>{const url=location.origin+'/hooks/'+id+n.params.path,m=(n.params.method||'POST').toUpperCase();const body=el('textarea',{style:'min-height:60px'});body.value='{"name":"Test","amount":900}';
  const curl=\`curl -X \${m} '\${url}?wait=1' -H 'content-type: application/json' -d '\${body.value.replace(/\\s+/g,' ')}'\`;const cp=el('pre',{},curl);body.onchange=()=>{cp.textContent=\`curl -X \${m} '\${url}?wait=1' -H 'content-type: application/json' -d '\${body.value.replace(/\\s+/g,' ')}'\`};
  const res=el('pre',{style:'display:none'});
  return el('div',{class:'card',style:'margin-bottom:8px'},el('div',{},el('b',{},m+' '),url),el('div',{class:'mut'},w.active?'Active: this URL accepts calls.':'Not active yet: press Activate first, otherwise the URL answers 404.'+(n.params.secret?' ':'')),n.params.secret?el('div',{class:'mut'},'Signed: calls need the x-sentrix-signature header, so the test button below will be rejected. Use your own client.'):'',body,cp,el('div',{class:'row',style:'margin-top:6px'},el('button',{class:'g',onclick:async()=>{res.style.display='';try{const r=await fetch(url+'?wait=1',{method:m,headers:{'content-type':'application/json'},body:m==='GET'?undefined:body.value});res.textContent=r.status+' '+(await r.text())}catch(e){res.textContent='Could not reach the URL: '+e.message}}},'Send test'),el('button',{class:'g',onclick:()=>navigator.clipboard&&navigator.clipboard.writeText(cp.textContent)},'Copy curl')),res)}))}
async function open(id){cur=id;loadList();const w=await api('GET','/api/workflows/'+id);const{runs}=await api('GET','/api/runs?workflowId='+id+'&limit=15');const D=$('#detail');D.className='card';D.replaceChildren();
 const EDW=el('div'),ED={get:null};const pl=el('textarea',{style:'min-height:60px'});pl.value=(()=>{try{return localStorage.getItem('sx-pl-'+id)||'{}'}catch{return'{}'}})();const msg=el('div',{class:'mut'});const out=el('div');
 const say=(t,bad)=>{msg.textContent=T(t);msg.style.color=bad?'var(--bad)':'var(--ok)'};ED.get=visualEditor(w.graph,EDW,say);
 const act=(label,fn,g)=>el('button',{class:g?'g':'',onclick:async()=>{try{await fn()}catch(e){say(e.message,1)}}},label);
 D.append(el('div',{class:'row',style:'justify-content:space-between'},el('h2',{},w.name+' (v'+w.version+')'),el('div',{class:'row'},
  act(w.active?'Deactivate':'Activate',async()=>{await api('POST',\`/api/workflows/\${id}/\${w.active?'deactivate':'activate'}\`);open(id)},1),
  act(w.archived?'Unarchive':'Archive',async()=>{await api('POST',\`/api/workflows/\${id}/\${w.archived?'unarchive':'archive'}\`);if(!w.archived)say('Archived and switched off. Find it under Archived.');await loadList();open(id)},1),act('Duplicate',async()=>{const c=await api('POST',\`/api/workflows/\${id}/duplicate\`);cur=c.id;await loadList();open(c.id)},1),act('Export',async()=>{const f=await api('GET',\`/api/workflows/\${id}/export\`);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(f,null,2)],{type:'application/json'}));a.download=w.name.replace(/[^\\w\\-]+/g,'_')+'.sentrix.json';document.body.append(a);a.click();a.remove();say('Exported (keep the file private if it has raw keys inside)')},1),
  act('Delete',async()=>{if(confirm('Delete this workflow and keep its runs?')){await api('DELETE','/api/workflows/'+id);cur=null;D.textContent='Deleted.';loadList()}},1))),
  el('div',{class:'mut'},'Webhook URLs: '+w.graph.nodes.filter(n=>n.type==='trigger.webhook').map(n=>location.origin+'/hooks/'+id+n.params.path).join(', ')||'none'),tagsBox(w,id,say),hookBox(w,id,out),el('h3',{style:'margin-top:12px'},'Editor'),EDW,el('div',{class:'row',style:'margin-top:6px'},act('Save as new version',async()=>{const u=await api('PUT','/api/workflows/'+id,{graph:ED.get()});say('Saved, now v'+u.version);open(id)})),
  el('h3',{style:'margin-top:12px'},'Run now (trigger payload)'),pl,el('div',{class:'row',style:'margin-top:6px'},act('Run',async()=>{const r=await api('POST',\`/api/workflows/\${id}/run\`,{payload:payloadOf(pl,id)});say('Run '+r.status);showRun(r,out,w.graph)}),act('Dry run',async()=>{const r=await api('POST',\`/api/workflows/\${id}/run\`,{payload:payloadOf(pl,id),dryRun:true});say('Dry run '+r.status+': nothing was sent');showRun(r,out,w.graph)},1),act('Fill sample data',async()=>{pl.value=JSON.stringify(samplePayload(w.graph),null,2);say('Sample built from the {{trigger...}} fields this workflow uses. Edit it as you like.')},1),act('Format',async()=>{pl.value=JSON.stringify(payloadOf(pl,id),null,2)},1)),msg,
  versionsBox(w,id,say,()=>open(id)),alertBox(w,id,say),el('h3',{style:'margin-top:12px'},'Recent runs'),el('div',{id:'runs'},runs.length?runs.map(r=>el('div',{class:'row wf',onclick:async()=>showRun(await api('GET','/api/runs/'+r.id),out,w.graph)},el('span',{class:'pill '+r.status},r.status),r.source,el('span',{class:'mut'},new Date(r.startedAt).toLocaleString()+' \xB7 '+r.steps+' steps'))):'No runs yet.'),out)}
function showRun(r,box,graph){box.replaceChildren(el('h3',{style:'margin-top:12px'},'Run '+r.id.slice(0,8)+' ',el('span',{class:'pill '+r.status},r.status),r.dryRun?el('span',{class:'pill'},'dry'):'',r.resumedFrom?' (resumed from '+r.resumedFrom.slice(0,8)+')':''),graphSvg(graph,r.steps),r.error?el('div',{class:'failed'},r.error):'',r.explain?el('div',{class:'card',style:'margin:8px 0;border-color:var(--bad)'},el('b',{},'Why it failed'),el('div',{},document.documentElement.dir==='rtl'&&r.explain.adviceAr?r.explain.adviceAr:r.explain.advice),el('div',{class:'mut'},r.explain.summary),r.explain.canResume?el('div',{class:'mut'},'Fix it, then press Resume below: the '+r.explain.stepsDone+' finished steps are not repeated.'):''):'',
 ...r.steps.map(s=>el('div',{class:'step'},el('b',{},s.nodeId),' ',el('span',{class:s.status},s.status),s.reused?' (reused)':'',el('span',{class:'mut'},' '+s.type+(s.attempts&&s.attempts.length>1?' \xB7 '+s.attempts.length+' attempts':'')),s.error?el('div',{class:'failed'},s.error):'',s.output&&s.output.dryRun?el('div',{class:'mut'},'not sent (dry run)'):'',
  s.attempts&&s.attempts.length>1?el('div',{class:'mut'},s.attempts.map(a=>'#'+a.n+(a.error?' '+a.error:' ok')+(a.retryInMs?' (retry in '+a.retryInMs+'ms)':'')).join(' | ')):'',s.output!==undefined?el('pre',{},fmt(s.output)):'')),
 ['failed','interrupted'].includes(r.status)?el('button',{onclick:async()=>{const n=await api('POST','/api/runs/'+r.id+'/resume',{});showRun(n,box,graph)}},'Resume from the failed step'):'')}

let TABS=['Workflows','Templates','Nodes','Dashboard','Runs','Approvals','Data','Audit'];let tab='Workflows';
function drawTabs(){const t=$('#tabs');t.replaceChildren(...TABS.map(n=>el('button',{class:n===tab?'on':'',onclick:()=>{tab=n;show()}},n)))}
async function show(){drawTabs();const v=$('#view');$('main').style.display=tab==='Workflows'?'':'none';v.style.display=tab==='Workflows'?'none':'block';if(tab==='Workflows')return;v.replaceChildren(el('div',{class:'mut'},'Loading...'));try{await VIEWS[tab](v)}catch(e){v.replaceChildren(el('div',{class:'failed'},e.message))}}
const when=t=>t?new Date(t).toLocaleString():'';const dur=ms=>ms==null?'':ms<1000?ms+' ms':(ms/1000).toFixed(1)+' s';
const VIEWS={
async Templates(v){const{templates}=await api('GET','/api/templates');const cats=[...new Set(templates.map(t=>t.category))];
 v.replaceChildren(el('div',{class:'mut'},'Pick one, it is added to your workflows. Then change the placeholders (URLs, chat ids) and add keys as secrets on the server.'),...cats.map(c=>el('div',{},el('h3',{style:'margin-top:14px'},c),el('div',{class:'cards',style:'grid-template-columns:repeat(auto-fill,minmax(250px,1fr))'},...templates.filter(t=>t.category===c).map(t=>el('div',{class:'card'},el('b',{},t.name),el('div',{class:'mut',style:'margin:4px 0'},t.description),el('div',{class:'mut',style:'font-size:12px'},t.nodes+' nodes'+(t.needs.length?' \xB7 needs: '+t.needs.join(', '):' \xB7 no keys needed')),el('div',{style:'margin-top:8px'},el('button',{onclick:async()=>{try{const w=await api('POST','/api/templates/'+t.id+'/use',{});tab='Workflows';await show();await loadList();open(w.id)}catch(x){alert(x.message)}}},'Use this template'))))))))},
async Dashboard(v){const d=await api('GET','/api/stats?days=7');const T=d.totals;const mx=Math.max(1,...d.perDay.map(x=>x.runs));
 v.replaceChildren(el('div',{class:'cards'},...[['Runs (7 days)',T.runs],['Succeeded',T.succeeded],['Failed',T.failed],['Success rate',T.successRate==null?'-':T.successRate+'%'],['Avg time',dur(d.avgDurationMs)],['p95 time',dur(d.p95DurationMs)],['Waiting for approval',d.pendingApprovals],['Alerts failed',d.alertsFailed]].map(([a,b])=>el('div',{class:'card'},el('div',{class:'mut'},a),el('div',{class:'big'},b)))),
 el('h3',{style:'margin-top:14px'},'Runs per day (red = failed)'),el('div',{class:'bars'},...d.perDay.map(x=>{const b=el('div',{title:x.day+': '+x.runs+' runs, '+x.failed+' failed',style:'height:'+Math.round(x.runs/mx*100)+'%'});if(x.failed)b.append(el('i',{style:'height:'+Math.round(x.failed/x.runs*100)+'%'}));return b})),
 el('div',{class:'row mut'},...d.perDay.map(x=>el('span',{style:'flex:1;text-align:center;font-size:10px'},x.day.slice(5)))),
 el('h3',{style:'margin-top:14px'},'By workflow'),el('table',{},el('tr',{},...['Workflow','Runs','Failed','Success','Avg'].map(h=>el('th',{},h))),...d.byWorkflow.map(w=>el('tr',{},el('td',{},w.name),el('td',{},w.runs),el('td',{class:w.failed?'failed':''},w.failed),el('td',{},w.successRate+'%'),el('td',{},dur(w.avgDurationMs))))),
 el('h3',{style:'margin-top:14px'},'Recent failures'),d.recentFailures.length?el('table',{},...d.recentFailures.map(f=>el('tr',{style:'cursor:pointer',onclick:()=>{tab='Runs';show()}},el('td',{},when(f.at)),el('td',{},f.workflowName||f.workflowId),el('td',{class:'failed'},f.error)))):el('div',{class:'mut'},'No failures.'))},
async Runs(v){const q=el('input',{placeholder:'Search workflow name, error or run id'}),st=el('select',{},...['','succeeded','failed','waiting','resolved','canceled','interrupted','running'].map(x=>el('option',{value:x},x||'any status'))),so=el('select',{},...['','manual','webhook','cron','resume','replay','decision'].map(x=>el('option',{value:x},x||'any source')));const out=el('div'),det=el('div');
 const load=async()=>{const p=new URLSearchParams({limit:50});if(q.value)p.set('q',q.value);if(st.value)p.set('status',st.value);if(so.value)p.set('source',so.value);const{runs}=await api('GET','/api/runs?'+p);out.replaceChildren(runs.length?el('table',{},el('tr',{},...['Status','Workflow','Source','Started','Time','Alert'].map(h=>el('th',{},h))),...runs.map(r=>el('tr',{style:'cursor:pointer',onclick:async()=>{const f=await api('GET','/api/runs/'+r.id);let g;try{g=(await api('GET','/api/workflows/'+r.workflowId)).graph}catch{g={nodes:[],edges:[]}}showRun(f,det,g)}},el('td',{class:r.status},r.status+(r.dryRun?' (dry)':'')),el('td',{},r.workflowName||r.workflowId),el('td',{},r.source),el('td',{},when(r.startedAt)),el('td',{},dur(r.durationMs)),el('td',{},r.alert?(r.alert.sent?'sent':r.alert.reason||'failed'):'')))):el('div',{class:'mut'},'No runs match.'))};
 q.onchange=load;st.onchange=load;so.onchange=load;const dl=el('button',{class:'g',onclick:async()=>{const p=new URLSearchParams();if(q.value)p.set('q',q.value);if(st.value)p.set('status',st.value);if(so.value)p.set('source',so.value);const r=await api('GET','/api/runs/export?'+p);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([r.csv],{type:'text/csv'}));a.download='sentrix-runs.csv';document.body.append(a);a.click();a.remove()}},'Download CSV');
 const days=el('input',{type:'number',min:0,value:30,style:'width:80px'}),pm=el('span',{class:'mut'});const pg=el('button',{class:'g',onclick:async()=>{if(!confirm('Delete finished runs older than '+days.value+' days? This cannot be undone.'))return;try{const r=await api('DELETE','/api/runs?olderThanDays='+encodeURIComponent(days.value));pm.textContent=r.removed+' runs deleted';load()}catch(x){pm.textContent=x.message}}},'Delete old runs');
 v.replaceChildren(el('div',{class:'row'},q,st,so,dl),out,det,el('h3',{style:'margin-top:14px'},'Cleanup'),el('div',{class:'row'},el('span',{class:'mut'},'older than (days)'),days,pg,pm),el('div',{class:'mut'},'Only finished runs are deleted, never running or waiting ones. Set SENTRIX_RETENTION_DAYS to do it automatically.'));await load()},
async Nodes(v){const{nodes}=await api('GET','/api/node-help');const q=el('input',{placeholder:'Search nodes'}),list=el('div',{});
 const draw=()=>{const t=q.value.trim().toLowerCase();const f=nodes.filter(n=>!t||(n.type+' '+n.en+' '+n.ar).toLowerCase().includes(t));list.replaceChildren(...f.map(n=>el('div',{class:'card',style:'margin-bottom:8px'},el('b',{style:'font-family:monospace'},n.type),el('div',{},LANG==='ar'?n.ar:n.en),el('div',{class:'mut'},T('Gives the next node: ')+n.out),DEF[n.type]&&Object.keys(DEF[n.type]).length?el('pre',{style:'margin-top:6px'},JSON.stringify(DEF[n.type],null,1)):'')));if(!f.length)list.append(el('div',{class:'mut'},'No nodes match.'))};
 q.oninput=draw;draw();v.replaceChildren(el('div',{class:'mut'},nodes.length+' node types. Example settings are shown under each one.'),q,list)},
async Approvals(v){const{approvals}=await api('GET','/api/approvals');if(!approvals.length){v.replaceChildren(el('div',{class:'mut'},'Nothing is waiting for a decision.'));return}
 v.replaceChildren(...approvals.map(a=>{const c=el('input',{placeholder:'Comment (optional)'}),by=el('input',{placeholder:'Your name'}),m=el('div',{class:'mut'});const dec=d=>async()=>{try{await api('POST','/api/runs/'+a.runId+'/decision',{decision:d,comment:c.value,by:by.value||'console'});show()}catch(e){m.textContent=e.message;m.className='failed'}};
  const cx=async()=>{if(!confirm('Cancel this run?'))return;try{await api('POST','/api/runs/'+a.runId+'/cancel',{});show()}catch(e){m.textContent=e.message;m.className='failed'}};
  return el('div',{class:'card',style:'margin-bottom:10px'},el('h3',{},a.title),el('div',{},a.message),el('div',{class:'mut'},(a.workflowName||a.workflowId)+' \xB7 waiting since '+when(a.requestedAt)+(a.assignee?' \xB7 assigned to '+a.assignee:'')),a.kind==='webhook'?el('div',{},el('div',{class:'mut'},'Waiting for an event. POST to this URL to continue:'),el('code',{style:'word-break:break-all;display:block;margin-top:4px'},location.origin+'/hooks/resume/'+a.token),el('div',{class:'row',style:'margin-top:8px'},el('button',{class:'g',onclick:cx},'Cancel run'))):el('div',{class:'row',style:'margin-top:8px'},by,c,el('button',{onclick:dec('approved')},'Approve'),el('button',{class:'g',onclick:dec('rejected')},'Reject'),el('button',{class:'g',onclick:cx},'Cancel run')),m)}))},
async Secrets(v){const{secrets}=await api('GET','/api/secrets');const n=el('input',{placeholder:'NAME (UPPER_CASE)',style:'width:190px'}),val=el('input',{type:'password',placeholder:'Value',autocomplete:'off'}),m=el('div',{class:'mut'});
 v.replaceChildren(el('div',{class:'mut'},'Keys your workflows use as {{secrets.NAME}}. Stored encrypted. A saved value is never shown again.'),el('table',{},el('tr',{},...['Name',''].map(h=>el('th',{},h))),...secrets.map(k=>el('tr',{},el('td',{},k),el('td',{},el('button',{class:'g',onclick:async()=>{if(!confirm('Delete '+k+'?'))return;try{await api('DELETE','/api/secrets/'+k);show()}catch(x){alert(x.message)}}},'Delete'))))),
 el('h3',{style:'margin-top:14px'},'Add a secret'),el('div',{class:'row'},n,val,el('button',{onclick:async()=>{try{await api('PUT','/api/secrets/'+n.value.trim(),{value:val.value});show()}catch(x){m.textContent=x.message;m.className='failed'}}},'Save')),m)},
async Users(v){const{users}=await api('GET','/api/users');const n=el('input',{placeholder:'Name'}),e=el('input',{placeholder:'Email'}),pw=el('input',{type:'password',placeholder:'Password (8+ characters)',autocomplete:'new-password'}),ro=el('select',{},...['editor','viewer','admin'].map(x=>el('option',{value:x},x))),m=el('div',{class:'mut'});
 v.replaceChildren(el('div',{class:'mut'},'admin: everything. editor: change workflows, run, approve. viewer: read only.'),el('table',{},el('tr',{},...['Name','Email','Role','Status',''].map(h=>el('th',{},h))),...users.map(u=>{const r=el('select',{},...['admin','editor','viewer'].map(x=>el('option',{value:x},x)));r.value=u.role;r.onchange=async()=>{try{await api('PUT','/api/users/'+u.id,{role:r.value});show()}catch(x){alert(x.message);show()}};
  return el('tr',{},el('td',{},u.name),el('td',{},u.email),el('td',{},r),el('td',{class:u.disabled?'failed':''},u.disabled?'disabled':'active'),el('td',{class:'row'},el('button',{class:'g',onclick:async()=>{try{await api('PUT','/api/users/'+u.id,{disabled:!u.disabled});show()}catch(x){alert(x.message)}}},u.disabled?'Enable':'Disable'),el('button',{class:'g',onclick:async()=>{const p=prompt('New password for '+u.email+' (8+ characters)');if(!p)return;try{await api('PUT','/api/users/'+u.id,{password:p});alert('Password changed')}catch(x){alert(x.message)}}},'Set password'),el('button',{class:'g',onclick:async()=>{if(!confirm('Delete '+u.email+'?'))return;try{await api('DELETE','/api/users/'+u.id);show()}catch(x){alert(x.message)}}},'Delete')))})),
 el('h3',{style:'margin-top:14px'},'Add a user'),el('div',{class:'row'},n,e,pw,ro,el('button',{onclick:async()=>{try{await api('POST','/api/users',{name:n.value,email:e.value,password:pw.value,role:ro.value});show()}catch(x){m.textContent=x.message;m.className='failed'}}},'Add')),m)},
async Data(v){const{collections}=await api('GET','/api/db');if(!collections.length){v.replaceChildren(el('div',{class:'mut'},'No records yet. The AI agent writes here when you give it the "db" tool.'));return}
 const box=el('div',{});v.replaceChildren(el('div',{class:'mut'},'Records saved by AI agents in this workspace (read only).'),el('div',{class:'row',style:'margin:8px 0;flex-wrap:wrap'},...collections.map(c=>el('button',{class:'g',onclick:async()=>{const{records}=await api('GET','/api/db/'+encodeURIComponent(c.name)+'?limit=50');box.replaceChildren(el('b',{},c.name),...records.map(r=>el('pre',{},JSON.stringify(r,null,1))))}},c.name+' ('+c.count+')'))),box)},
async Audit(v){const{entries}=await api('GET','/api/audit?limit=100');v.replaceChildren(entries.length?el('table',{},el('tr',{},...['When','Who','Action','Target','Detail'].map(h=>el('th',{},h))),...entries.map(e=>el('tr',{},el('td',{},when(e.at)),el('td',{},e.actor),el('td',{},e.action),el('td',{},(e.targetName||e.target||'')),el('td',{class:'mut'},e.detail?JSON.stringify(e.detail):'')))):el('div',{class:'mut'},'The audit log is empty.'))}};
function alertBox(w,id,say){const a=w.alert,ty=el('select',{},...['slack.webhook','discord.webhook','teams.webhook','telegram.send','ntfy.push','email.smtp','http.request'].map(t=>el('option',{value:t},t)));const pa=el('textarea',{style:'min-height:80px'});const cd=el('input',{type:'number',value:a?a.cooldownMinutes:10,style:'width:90px'});
 ty.value=a?a.node.type:'slack.webhook';pa.value=fmt(a?a.node.params:{url:'{{secrets.SLACK_URL}}',text:'Workflow {{workflow.name}} failed: {{run.error}}'});
 return el('div',{},el('h3',{style:'margin-top:12px'},'Failure alert'),el('div',{class:'mut'},'Sent when a run of this workflow fails. Use {{workflow.name}}, {{run.error}}, {{run.failedNode}}, {{run.id}}. Keep keys in {{secrets.NAME}}.'),el('div',{class:'row'},ty,el('span',{class:'mut'},'cooldown (min)'),cd),pa,el('div',{class:'row',style:'margin-top:6px'},
  el('button',{onclick:async()=>{try{await api('PUT','/api/workflows/'+id,{alert:{cooldownMinutes:+cd.value||0,node:{type:ty.value,params:JSON.parse(pa.value||'{}')}}});say('Alert saved')}catch(e){say(e.message,1)}}},'Save alert'),a?el('button',{class:'g',onclick:async()=>{await api('PUT','/api/workflows/'+id,{alert:null});say('Alert removed');open(id)}},'Remove alert'):''))}

VIEWS['Company login']=async v=>{const{sso,callbackUrl}=await api('GET','/api/sso'),c=sso||{};
 const iss=el('input',{placeholder:'Issuer, e.g. https://login.example.com',value:c.issuer||'',translate:'no'}),cid=el('input',{placeholder:'Client ID',value:c.clientId||'',translate:'no'}),sec=el('input',{type:'password',placeholder:c.hasSecret?'Client secret (leave empty to keep)':'Client secret',autocomplete:'off'}),dom=el('input',{placeholder:'Domains, e.g. acme.com',value:(c.domains||[]).map(d=>d.domain).join(', '),translate:'no'}),ro=el('select',{},...['editor','viewer','admin'].map(x=>el('option',{value:x,selected:x===(c.role||'editor')},x)));
 v.replaceChildren(el('div',{class:'mut'},'Let your team sign in with your own identity provider (Okta, Entra ID, Auth0, Keycloak...). Register this redirect URL there: '+callbackUrl),
  el('div',{class:'row',style:'margin:10px 0;flex-wrap:wrap'},iss,cid,sec,dom,ro,el('button',{onclick:async()=>{try{await api('PUT','/api/sso',{issuer:iss.value,clientId:cid.value,clientSecret:sec.value,domains:dom.value,role:ro.value});show()}catch(e){alert(e.message)}}},'Save')),
  ...(c.domains||[]).map(d=>el('div',{class:'card',style:'margin-bottom:6px'},el('b',{translate:'no'},d.domain),el('span',{class:'mut'},d.verified?'  verified':'  not verified yet'),...(d.verified?[]:[el('div',{class:'mut',translate:'no'},'Add a DNS TXT record named '+d.txtName+' with the value '+d.txtValue),el('button',{class:'g',onclick:async()=>{try{await api('POST','/api/sso/verify',{domain:d.domain});show()}catch(e){alert(e.message)}}},'Verify')]))),
  sso?el('button',{class:'g',onclick:async()=>{if(confirm('Remove company login?')){await api('DELETE','/api/sso');show()}}},'Remove company login'):'')};
/* 2.1.0 (merged from the server edition): feedback, what's new, platform update check */
const sxModal=(title,...kids)=>{const ov=el('div',{style:'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:100;display:flex;align-items:center;justify-content:center'});const bx=el('div',{class:'card',style:'max-width:520px;width:92%;padding:16px'},el('h3',{},title),...kids);ov.onclick=e=>{if(e.target===ov)ov.remove()};ov.append(bx);document.body.append(ov);return()=>ov.remove()};
const sxWhatsNew=async()=>{try{const{entries}=await api('GET','/api/changelog');let close;close=sxModal("What's new",el('div',{style:'max-height:60vh;overflow:auto'},...entries.slice(0,6).flatMap(e=>[el('b',{translate:'no'},'v'+e.version+(e.date?'  '+e.date:'')),el('ul',{style:'margin:4px 0 10px 18px'},...e.items.map(i=>el('li',{translate:'no'},LANG==='ar'?i.ar:i.en)))])),el('button',{onclick:()=>close()},'Close'))}catch(e){alert(e.message)}};
const sxFooter=()=>{if(document.getElementById('sxver'))return;api('GET','/api/version').then(r=>{document.body.append(el('div',{class:'mut',id:'sxver',style:'text-align:center;padding:14px'},el('span',{translate:'no'},'Sentrix v'+r.version+'  \\u00b7  '),el('a',{href:'#',onclick:e=>{e.preventDefault();sxWhatsNew()}},"What's new")))}).catch(()=>{})};
VIEWS['Feedback']=async v=>{const kd=el('select',{},...[['idea','Idea'],['bug','Bug'],['question','Question'],['praise','Praise']].map(x=>el('option',{value:x[0]},x[1]))),tx=el('textarea',{rows:4,style:'width:100%'}),m=el('div',{class:'mut'});
 v.replaceChildren(el('h3',{},'Send feedback'),el('div',{class:'mut'},'Tell us what to improve, what is broken, or what you like.'),el('div',{class:'row'},kd),tx,el('div',{style:'margin-top:8px'},el('button',{onclick:async()=>{try{await api('POST','/api/feedback',{kind:kd.value,message:tx.value});tx.value='';m.textContent='Thank you! We read every message.'}catch(e){m.textContent=e.message}}},'Send')),m)};
VIEWS['Platform']=async v=>{v.replaceChildren(el('div',{class:'mut'},'Loading...'));
 try{const up=await api('GET','/api/update');
  v.replaceChildren(up.updateAvailable?el('div',{class:'card',style:'margin-bottom:10px'},el('b',{},'Update available'),el('div',{translate:'no'},'v'+up.current+' \\u2192 v'+up.latest),up.notes?el('div',{class:'mut',style:'white-space:pre-wrap',translate:'no'},up.notes.slice(0,400)):'',up.url?el('a',{href:up.url,target:'_blank',rel:'noopener',translate:'no'},up.url):''):el('div',{class:'mut',style:'margin-bottom:10px'},!up.configured?'Set SENTRIX_REPO to be told when a new version is released.':up.error?'Could not check for updates: '+up.error:'You are on the latest version.'))}catch(e){v.replaceChildren(el('div',{class:'mut'},e.message))}
 try{const{feedback}=await api('GET','/api/feedback');v.append(el('h3',{},'Feedback'),...(feedback.length?feedback.slice(0,50).map(f=>el('div',{class:'card',style:'margin-bottom:6px'},el('div',{class:'mut',translate:'no'},f.kind+' \\u00b7 '+f.email+' \\u00b7 '+new Date(f.createdAt).toLocaleDateString()+' \\u00b7 '+f.status),el('div',{style:'white-space:pre-wrap',translate:'no'},f.message),el('div',{class:'row'},...['seen','done'].filter(x=>x!==f.status).map(x=>el('button',{class:'g',onclick:async()=>{await api('POST','/api/feedback/'+f.id,{status:x});show()}},x==='seen'?'Mark seen':'Mark done'))))):[el('div',{class:'mut'},'No feedback yet.')]))}catch(e){}};
Object.assign(AR,{"What's new":'\u0627\u0644\u062C\u062F\u064A\u062F','Update available':'\u0641\u064A\u0647 \u062A\u062D\u062F\u064A\u062B','Set SENTRIX_REPO to be told when a new version is released.':'\u0627\u0638\u0628\u0637 SENTRIX_REPO \u0639\u0634\u0627\u0646 \u062A\u062A\u0628\u0644\u0651\u063A \u0644\u0645\u0627 \u064A\u0646\u0632\u0644 \u0625\u0635\u062F\u0627\u0631 \u062C\u062F\u064A\u062F.','Could not check for updates: ':'\u0645\u0634 \u0642\u0627\u062F\u0631 \u0646\u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u0644\u062A\u062D\u062F\u064A\u062B\u0627\u062A: ','You are on the latest version.':'\u0627\u0646\u062A \u0639\u0644\u0649 \u0622\u062E\u0631 \u0625\u0635\u062F\u0627\u0631.','Feedback':'\u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0627\u0644\u0639\u0645\u0644\u0627\u0621','No feedback yet.':'\u0645\u0641\u064A\u0634 \u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0644\u0633\u0647.','Mark seen':'\u062A\u0645\u062A \u0627\u0644\u0642\u0631\u0627\u0621\u0629','Mark done':'\u062A\u0645 \u0627\u0644\u062A\u0646\u0641\u064A\u0630','Send feedback':'\u0627\u0628\u0639\u062A \u0645\u0644\u0627\u062D\u0638\u0627\u062A\u0643','Send':'\u0625\u0631\u0633\u0627\u0644','Tell us what to improve, what is broken, or what you like.':'\u0642\u0648\u0644\u0646\u0627 \u0625\u064A\u0647 \u0627\u0644\u0644\u064A \u0646\u062D\u0633\u0651\u0646\u0647\u060C \u0623\u0648 \u0625\u064A\u0647 \u0627\u0644\u0644\u064A \u0645\u0634 \u0634\u063A\u0651\u0627\u0644\u060C \u0623\u0648 \u0625\u064A\u0647 \u0627\u0644\u0644\u064A \u0639\u0627\u062C\u0628\u0643.','Thank you! We read every message.':'\u0634\u0643\u0631\u0627\u064B! \u0628\u0646\u0642\u0631\u0627 \u0643\u0644 \u0631\u0633\u0627\u0644\u0629.','Idea':'\u0641\u0643\u0631\u0629','Bug':'\u0645\u0634\u0643\u0644\u0629','Question':'\u0633\u0624\u0627\u0644','Praise':'\u0625\u0639\u062C\u0627\u0628','Platform':'\u0627\u0644\u0645\u0646\u0635\u0629','Close':'\u0627\u0642\u0641\u0644'});
async function wsPicker(box,me){try{const{workspaces,current}=await api('GET','/api/workspaces');if(!(workspaces.length>1||me.platformAdmin))return;const s=el('select',{class:'g',translate:'no',style:'max-width:9rem;margin-inline-start:8px'},...workspaces.map(w=>el('option',{value:w.id},w.name)));if(me.platformAdmin)s.append(el('option',{value:'__new'},'+ New workspace'));s.value=current;s.onchange=async()=>{if(s.value==='__new'){const nm=prompt('Workspace name');if(!nm){s.value=current;return}try{const w=await api('POST','/api/workspaces',{name:nm});localStorage.setItem('sx-ws',w.id);location.reload()}catch(x){alert(x.message);s.value=current}return}localStorage.setItem('sx-ws',s.value);location.reload()};box.append(s)}catch{}}
async function initAuth(){const box=$('#authbox');let st=null;try{st=await api('GET','/api/auth-status')}catch{}
 const loggedIn=()=>{loadList();drawTabs()};
 if(!st){box.style.display='none';return loggedIn()}
 let me=null;if(KEY){try{me=await api('GET','/api/me')}catch{}}
 if(!me&&st&&st.authed){try{me=await api('GET','/api/me')}catch{}}
 if(me){if(me.role==='admin'&&!TABS.includes('Users')){TABS.push('Users','Company login');if(st.secretsApi===true)TABS.push('Secrets')}if(!TABS.includes('Feedback'))TABS.push('Feedback');if(me.platformAdmin&&!TABS.includes('Platform'))TABS.push('Platform');sxFooter();wsPicker(box,me);box.replaceChildren(el('span',{class:'mut'},me.name+' ('+me.role+')'),...(me.verified===false&&me.role!=='admin'?[el('span',{class:'mut',title:'Sending nodes (email, Slack, WhatsApp and similar) stay off in this workspace until the email is verified.'},'Email not verified')]:[]),el('button',{class:'g',onclick:()=>{if(!KEY){fetch('/logout',{method:'POST'}).then(()=>location.reload());return}KEY='';sessionStorage.removeItem('sx-key');location.reload()}},'Log out'));box.style.display='';$('#keyrow').style.display='none';return loggedIn()}
 box.style.display='';$('#keyrow').style.display=st.usersEnabled||!st.apiKeyRequired?'none':'';
 if(!st.usersEnabled&&st.apiKeyRequired){box.replaceChildren(el('span',{class:'mut'},(LANG==='ar'?'\u062E\u0627\u0635: \u0627\u0644\u0635\u0642 \u0644\u064A\u0646\u0643 \u0627\u0644\u062F\u062E\u0648\u0644 \u0623\u0648 \u0627\u0644\u0643\u0648\u062F \u0641\u0648\u0642 \u0648\u0627\u0636\u063A\u0637 Connect.':'Private Sentrix. Paste your sign-in link or code above, then tap Connect.')));$('#list').textContent=(LANG==='ar'?'\u062E\u0627\u0635\u060C \u0633\u062C\u0651\u0644 \u062F\u062E\u0648\u0644 \u0628\u0644\u064A\u0646\u0643\u0643 \u0623\u0648 \u0645\u0641\u062A\u0627\u062D\u0643.':'Private. Sign in with your link or key.');return}
 const em=el('input',{placeholder:'Email',style:'width:170px',autocomplete:'username'}),pw=el('input',{type:'password',placeholder:'Password',style:'width:150px',autocomplete:'current-password'}),nm=el('input',{placeholder:'Your name',style:'width:130px'}),m=el('span',{class:'failed'});
 {const e=location.hash.match(/sso-error=([^&]+)/);if(e){history.replaceState(null,'',location.pathname);setTimeout(()=>alert(decodeURIComponent(e[1])),300)}}
 const fin=async(path,b)=>{try{const r=await api('POST',path,b);if(r.token){KEY=r.token;sessionStorage.setItem('sx-key',KEY);location.reload()}else{const l=await api('POST','/api/login',{email:b.email,password:b.password});KEY=l.token;sessionStorage.setItem('sx-key',KEY);location.reload()}}catch(x){m.textContent=x.message}};
 if(st.usersEnabled){const showLogin=()=>box.replaceChildren(em,pw,el('button',{onclick:()=>fin('/api/login',{email:em.value,password:pw.value})},'Log in'),...(st.signupEnabled?[el('button',{class:'g',onclick:showSignup},'Create account')]:[]),el('button',{class:'g',onclick:()=>{const k=$('#keyrow');k.style.display=k.style.display==='none'?'':'none'}},'Owner code'),...(st.resetAvailable?[el('button',{class:'g',onclick:()=>showForgot()},'Forgot password')]:[]),...(st.providers||[]).map(p=>el('button',{class:'g',translate:'no',onclick:()=>{location.href='/auth/'+p.id}},'Continue with '+p.label)),...(st.orgSso?[el('button',{class:'g',onclick:()=>{if(!em.value.includes('@')){m.textContent='Type your work email first';return}location.href='/auth/org?email='+encodeURIComponent(em.value)}},'Company login')]:[]),m);
  const showSignup=()=>box.replaceChildren(nm,em,pw,el('button',{onclick:()=>fin('/api/signup',{name:nm.value,email:em.value,password:pw.value})},'Sign up'),el('button',{class:'g',onclick:showLogin},'Back to log in'),el('span',{class:'mut'},'Password: 8 characters or more'),m);
  const showForgot=()=>{const done=el('span',{class:'mut'});box.replaceChildren(el('span',{class:'mut'},'Type your email and we send a reset link:'),em,el('button',{onclick:async()=>{try{await api('POST','/api/forgot',{email:em.value});done.textContent='If that email has an account, a link is on its way.'}catch(x){m.textContent=x.message}}},'Send link'),el('button',{class:'g',onclick:showLogin},'Back to log in'),done,m)};
  const hv=location.hash.match(/^#(reset|verify)=([A-Za-z0-9_-]+)/);
  if(hv){history.replaceState(null,'',location.pathname);const tok=hv[2];
   if(hv[1]==='verify'){api('POST','/api/verify-email',{token:tok}).then(()=>{m.className='mut';m.textContent='Email confirmed. You can log in.'}).catch(x=>{m.textContent=x.message});showLogin()}
   else{const np=el('input',{type:'password',placeholder:'New password',style:'width:150px',autocomplete:'new-password'});box.replaceChildren(el('span',{class:'mut'},'Choose a new password (8 characters or more):'),np,el('button',{onclick:async()=>{try{const r=await api('POST','/api/reset',{token:tok,password:np.value});KEY=r.token;sessionStorage.setItem('sx-key',KEY);location.reload()}catch(x){m.textContent=x.message}}},'Save password'),m)}}
  else showLogin()}
 else box.replaceChildren(el('span',{class:'mut'},'No users yet. Create the admin:'),nm,em,pw,el('button',{onclick:()=>fin('/api/setup',{name:nm.value,email:em.value,password:pw.value})},'Create admin'),m);
 if(!st.usersEnabled&&!st.apiKeyRequired){$('#keyrow').style.display='none';const form=[...box.children];const btn=el('button',{class:'g',onclick:()=>box.replaceChildren(...form)},'Turn on logins (create admin)');box.replaceChildren(el('span',{class:'mut'},'Open mode: no login. '),btn);return loggedIn()}
 $('#list').textContent=st.usersEnabled?'Log in first.':'Connect or create the admin.'}
$('#go').onclick=async()=>{const raw=$('#key').value.trim();if(/^(https?:\\/\\/\\S*\\/c\\/)?[a-z2-9]{10}\\/?$/i.test(raw)){try{const r=await fetch('/api/redeem',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:raw})});if(r.ok){location.reload();return}const j=await r.json().catch(()=>({}));alert(j.error||'Code not valid');return}catch(e){alert('No connection');return}}KEY=raw;sessionStorage.setItem('sx-key',KEY);initAuth()};
$('#imp').onclick=()=>$('#impf').click();
$('#impf').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const j=JSON.parse(await f.text());const w=await api('POST','/api/workflows/import',j);await loadList();open(w.id)}catch(x){alert('Import failed: '+x.message)}};
$('#new').onclick=async()=>{const name=prompt('Workflow name');if(!name)return;try{const w=await api('POST','/api/workflows',{name,graph:{nodes:[{id:'start',type:'trigger.manual'},{id:'hello',type:'logic.set',params:{values:{message:'hello {{trigger.name}}'}}}],edges:[{from:'start',to:'hello'}]}});await loadList();open(w.id)}catch(e){alert(e.message)}};
(()=>{
/* World languages: Arabic and English are hand-written (dictionary above). Every other language uses on-demand machine translation, loaded only when chosen. */
const WL="en ar es fr de pt it nl sv da no fi pl cs sk hu ro bg el hr sr sl uk ru be lt lv et tr az ka hy he fa ur ps ku hi bn pa gu mr ta te kn ml si ne zh-CN zh-TW ja ko th vi id ms tl my km lo mn kk uz ky tg sw am ha yo ig zu xh af so sn mg ny rw ht ceb haw sm la eo is ga cy mt sq mk bs ca eu gl lb fy yi sd".split(" ");
const RTLS=["ar","he","fa","ur","ps","ku","sd","yi"];
const nm=c=>{try{const n=new Intl.DisplayNames([c],{type:'language'}).of(c);return n.charAt(0).toUpperCase()+n.slice(1)}catch(e){return c}};
const TL=localStorage.getItem('sx-tl')||'';
const cur=TL||LANG;
const sel=el('select',{class:'g',translate:'no','aria-label':'Language / \u0627\u0644\u0644\u063A\u0629 / Idioma / Langue / \u8BED\u8A00',style:'margin-inline-start:8px;max-width:9rem',onchange:e=>{const c=e.target.value;if(!c)return;if(c==='en'||c==='ar'){localStorage.setItem('sx-lang',c);localStorage.removeItem('sx-tl')}else{localStorage.setItem('sx-lang','en');localStorage.setItem('sx-tl',c)}location.reload()}});
const opts=['en','ar'].concat(WL.filter(c=>c!=='en'&&c!=='ar').map(c=>[c,nm(c)]).sort((a,b)=>a[1].localeCompare(b[1])).map(x=>x[0]));
for(const c of opts){const o=document.createElement('option');o.value=c;o.textContent=c==='ar'?'\u0639\u0631\u0628\u064A':nm(c);if(c===cur)o.selected=true;sel.append(o)}
document.querySelector('header').append(sel);
if(TL){
 document.documentElement.dir=RTLS.includes(TL)?'rtl':'ltr';
 const st=document.createElement('style');st.textContent='.goog-te-banner-frame,.skiptranslate iframe,#goog-gt-tt{display:none!important}body{top:0!important}font{background:none!important}pre,code,textarea,.mono{translate:no}';document.head.append(st);
 const host=document.createElement('div');host.id='gt';host.style.display='none';document.body.append(host);
 const note=document.createElement('div');note.textContent='Machine translation by Google Translate, may contain errors. Workflow names and code stay as written.';note.style.cssText='position:fixed;bottom:8px;inset-inline:8px;z-index:99;padding:6px 10px;border-radius:8px;background:#111;color:#eee;font-size:12px;text-align:center';document.body.append(note);setTimeout(()=>note.remove(),6000);
 window.gtInit=()=>{new google.translate.TranslateElement({pageLanguage:'en',autoDisplay:false},'gt');let n=0,k=0;const iv=setInterval(()=>{const cb=document.querySelector('.goog-te-combo');if(!cb){if(++n>80)clearInterval(iv);return}clearInterval(iv);const go=()=>{const c2=document.querySelector('.goog-te-combo');c2.value=TL;c2.dispatchEvent(new Event('change'));setTimeout(()=>{if(!/translated-/.test(document.documentElement.className)&&++k<6)go()},1200)};setTimeout(go,600)},100)};
 const sc=document.createElement('script');sc.src='https://translate.google.com/translate_a/element.js?cb=gtInit';sc.async=true;sc.onerror=()=>{localStorage.removeItem('sx-tl');document.documentElement.dir='ltr'};document.head.append(sc)}
})();
trStatic(document.body);initAuth();
(function(){
 if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('/sw.js').catch(()=>{});
 if(window.matchMedia('(display-mode: standalone)').matches||/SentrixApp/.test(navigator.userAgent))return;
 let ev=null;const hd=document.querySelector('header');if(!hd)return;
 const b=document.createElement('button');b.className='g';b.hidden=true;b.textContent='Install app';b.setAttribute('translate','yes');b.style.cssText='padding:4px 12px;min-height:0';
 hd.append(b);
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e;b.hidden=false});
 b.onclick=async()=>{if(!ev)return;ev.prompt();await ev.userChoice.catch(()=>{});ev=null;b.hidden=true};
 window.addEventListener('appinstalled',()=>{b.hidden=true});
})();

<\/script><p style="margin:40px 0 8px;text-align:center;font-size:12px;letter-spacing:.12em;opacity:.5;color:inherit">by DATUM</p><script src="/sentrix-i18n.js"><\/script></body></html>`;
var ICONS = { "icon-192": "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", "icon-512": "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wEM7am72WQMxVsTYvCcB+eex1oZ5PqsfFpAxQK2KedYUSl9Olue/BiDp6iEhIiIGgHdJbwAwHYYbf0e19WsQbAN0GaurBWStr0JWZwNeUYa1cwWAdP4iXUf0Zf/RvOivU7sLv5C3+OsC8yRK5X9JanMP5j0eLPxERAwA71odBXDfzjA89rserc8K5EZA6x2F0lznz1k7in4ASBlAqIpXTWAeHittvr9aPflk18/NcX4iIgaAd/3zM6tBYO+eMDz9615bnxbRmwDxeRhIrrMwoB29GCEgpaz465LAHAqC8IFG43MP5lv3svATETEAUB/twt7uEr8hDKd+CYg/qfD7ADOdFU9tIBsi8B3h4Vq/A+36sgAiQIrZ/f28iD1sTfjt5qbyt3Hu3JGuot8ZFoiIiAGARggCAH7+PeH4s3dInNzl1e8DdAYQCyAFNO4KBNL1XkZ9P9qj2Le/P8gLfiH7vTagchbGHJYo+E5yy67v4tChk13XY2ufiIgBgNb5XM3Vreff2lIu/+eHkuTiR4DkNoXeCujmvDgjDwVpHiB8xxe6inFnQGjfyyDrzg9w+dwCdYDWVOWMGPsCbOGZ8eLkgWr15FEAS13Xs133IyIiBgB6E3oFenWlb6lUZm6NXX0vvHufwN/kvZ8WyDjEl/Nu+jBvxZuOINAu1C770ibULKuReaNmFhavqUSnQ5RONnaUjuP48dNYnZQ4yt+LiIgYAOga9Ay0hwl6dbGXgS+MAfsnsO38eGVJJr0344AvpmEqQRImIs1YpNCMokJcLTYaeH1LDThcBXAR/Zfmma5eCXbvExExANB1EAjerMLcvl77mt3zAoiIiBgAruN3MupEQO3zKxEREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREdE7wf8BU6JpHSWwxvIAAAAASUVORK5CYII=", "icon-maskable": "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", "icon-180": "iVBORw0KGgoAAAANSUhEUgAAALQAAAC0CAYAAAA9zQYyAAA3F0lEQVR42u2dd5wkZZ3/389TodP0pN3ZMLuzid0lLAsLiyhhkSAgiBweiopiwvA70yn+PPH0p9x5eme4O17nmU4E9c4ze3BIEhAQJacNhGVznhw6d1fV8/z+qOo0O7vgzOxM71LffdV2T3d1dXXVpz71+Ybn+wg7ktSEFtoRYjI8BKGFgA4ttBDQoYUWAjq00EJAhxYCOrTQQkCHFloI6NBCCwEdWmghoEMLAR1aaCGgQwutYcxsnF0RQH2dlNYKrcGQSSKt7URnzMRsShKfPQcjGkErXfOJMZ7VbG50BZYe40Vd993712zp8j7qsbdZu90DVnzpA++YONjO7nd4Rn2Jrvn8gX7UQXZc1B40IVHFIsXBXtx8htLIAG56CM/LgNAIIV/y3L2CAV0+GP4B0crDMFpILlpKx+rVdJy8irYVx9K0YD52awtGNALSACnQGn8BdHCCNTWvaf/1WpCV36Pmvdr1y2Au71H9e7rm+2q3Vd5O/ecoP+oaIGkQo/72AaXr/kZrH2Q1f1dAq2vWp/qFonabwXdUtlFzEMSobVbXq9mm0uB5qGIRJ50i372XzPYXGdm4gdSmteS6t+M5KYSUNTs5/cAW01c+Wv3xWiuEijFjxYl0XXAhiy55PTNOXIERl+T7M6S27WB401bS27ZTHBwi192HVyiAEDWEM5rdD05UelxEpl8W+x/oDjDmjr1sdj3Arafm8/qg29Qvsc2as6I1hh3Bbp+JlWgm1tlFvHMh8bnziCTb8AoF0ls20vvIffQ98QDpHRtQOlfD3NMH7GkAdD2QDaOV+edewHHvu4oFF54DQtP71Hr23Pcg+/70GKkt2ygODuEVS2g0AuGzghAvcfZf6nYoDrq2GLVV8RLfMimHpaHEnwalKgdD2jZWspV4Zxetx57EjFWn0nLUsaCh/4mH2HXXr+hb+wCeMzStwJ5iQJc1qEbQxMLXX8KqT36EeWevYmRbL1t++b9s+Z/bGN64Ca9YQloWhm0jTROkqLu9HsyOyBEL0/GjaklDK7TnohwH7bpIyyIxfzGzTzuPOWvOJz5rPoPrn2TbzT+k54l70CodfH5qQT3lDK08Tcfxp/PqL3yWo950Nv3P7WLdN/+D7b/9HYXBIYxIBDMa9QGstO+caf1SGA7tUFwcYn+ACyF8oGqFKhVRTgmrqYVZp57FwkuuJLlgGd0P3cOLP/13RrY+gTCOOIauOn1StHLiRz/Kq//ubyhlcjz5tX/jxf/+JU4qg9XUhDBNUAod3Or06COrG9KxfuVdBaIG4FKiPRcvn8OMJeg8+2KWXPY+zEicTT/7DttuuxHPGw4+dOhP2iEGdKDGtCLZuYLXXv9Vll6yhg0/u52nvnI9qe07sZubEYaBdr1KtGA0iEXdSyLE1pRiWB/QQa49TcIwwPNwchniszo56i/fT9d5l9L90L1suPErZPueD7T1oQX1IQS0v+NKaea9+gIu+NG3ic6ewYPXfIEXf/IrjFgMMxpFOW4NkEU1hPSS4A2BPW26RI8d/0f4wNZOEa9YoHPNxRz37k/jpIZ4+t8+S/8Lf0BIfUhBbRhm5LpDB2aPJRe+jTfe/CNyAwPc8Zb3s+vu+4m2tyGE9Fm5QgTCvymVNVr1vnaAJbRDLxUPcNwDLe3/G0UuWiOkgRGJMbx5A/1rH6Zj1RksuejtpHfsIrX3hcDXFIcLoGvBfCUX/+J79Dy1jjve8gHSO3cTaW31WVn5QTgfyDXOxn4HM7SGBboIwF1HPuVAlsaMxigM9tL9+O9pW3YCSy56B+mdhxbUkwzoqsxYcuHbuPjn32Xb7x7g7qs+iioVMWNxtOMAwo8o6zIZjwZyaIcVuAUBY9eDVGuNtCKoUpG9j/yOps7FLP+Lq8ns2El678ZDAupJZ2itFZ2vupA33vxDep7ewN1XfRi0RloW2nUrWtnXySLUw0cYvoWogzRohTANUIqep//AzKNP4qgL3sbgCxvIDmzfPz/WME5hEJtMzD2GN997K04+z61vvBInk0VaNtr1qlq57soMwXxEOpMVxzGgMEOiXQcjGuO0T30Ty47xwJffQ27gRRCSyUo0yEm7NLVGGi2cff3XiXa0ce8HPklhcBhpR0aBWYRgPuJlSFlbV//WnkKaNk4mzdM3/B2x5jZOvupzSLMlAPPkYGESJEdVN5/00b9h1Yffyv1/fR277r6PSGsr2nGD/Q2ch0rEJgTzka09akCtRUVTG3aUXP8e8kN9rLjkapxsnt4XH500PS0nZwuamce9hlOv+wTP/uxONv7kF0Tb2lAlpwJeoWuzfSGYj3zlIarnvuw8alCeix1vYedDd7DtD7ew8rIP0b5gNQcuOZxSQPv1FkIkeM0XP4eTzfPUV/7Fj2Z45fS1GLWfIZhfefKjfvCC1grDjvLcb3+AKhY48U0fRcjEpEgPOdH91Vqx8Pw3sOQvzuLJr3+b1PYd/mgSzwsqD3W9s4AOl1fUwij21WilMCybTN8enrvtRhauPpd5K1+H1qp26MxUA9p3BA2jmVXXfIyBF3bx4k9+jt3SjHbdMRg5ZOZXOlOLmjyD9lzsWBPbHrmd1O4tHH/huzGs5glL0gkA2i/t7DrnAua99kTW/dv3cdIZhDQqWUARyozQRjmKZWhrDUIaOPksL9zz33QuX828Y18bjOXUUw3o8m7ZHHv1exjZ3sf22+7ESjShPS/Uy6G9tK4GtFKY0Tg71z5Apn8PR695M0JEJoSdcQG6nN1pW34iCy5cw+Zf3kJhcDioZw7ZObSXx9JojZQmxewI2x//HV0rTqet8/g6jE0JoLXWaOWx8KIL0UKw7Te3YkRsvzg/BHJoL5Ol/dF0CsO02f70vQhgwcqz0EqN2UbikGpow2hi0SUX0ffUBoY2bsKMRvyRJpXIRhjVCJcDRD2ErmJEK0wrwnD3Nga3P8/iE87GMJum3ilMLjyKGScey677HsArFoN8fMjOof05LB0kX4TAc0rs3vgoM+cdTXLmoqkFtNaKjtWnYMQtev70KMKy6roYhTwULi+51A3i1wjTonvL09h2lFmLVvox6akDNHSsPol8f5qRLdswbHsMzROydGgvHeko+2SGYTHSu4tCZpDZC44fd/Hd+KIcRoK2FceR2raT4uCQH90I+wyENm5wa4RhUsiNkO7bw8y5yxBGYuoAHWluo2lBF8Obt+AViggpGrilwMtNz4Y2nadICoHnlhju3UlL+zxiiZapA3R0Rgd2awvprVtqtE4jRjaCqIuQCGH4iwwWYYwaVq9CZTtddR41EY9U/26isWZiiZnjAvS4uo/aySaMaJTCwIifQmk4otOAD2Lw0KqAW8rilgoo5SGlxLCimFYMaUQBo+LshjYNp4pyl1ZBITuCZdrY0cTUATo2aw4Yknx3r99gpNH0szBAe7ilIbIj+4AiIEm0tGFHIjilErlUN3lVAsCKzCCamIk04vh1BiGwpx7YGikluVQ/hjBINHVMHaDNSASEwC0U6i60hkh3C4n28uTTu3CdDEtOXM2ayy/nuNPPpKNrAaYdoVQqMdzTw7b163j63rtZe+89pAc3YtmtRJNzkTI24SKZ0F6eMzj6NbdURAqBaUemDtC63DxRNFhoTkiUmyYztJWm1lbe8w//zPnvfjfxpgglBxxHozwFQjBzwQKOPv1VnP+Bq9mzaRv3/uhG7vzut0kPPE+8eT6mPSNIFinCEOTUmRR+R4ApTX3vx13TTmR+gw/tZckMbWXukqP46n33c9lHPojjwUB/lkwqR6FQoOg4FIpFMukcQ/0ZRgaztM3r4h1f/hJfeuBhVl/8JnKp3RQyO9Gq5IM6ZOopYOuav/T46/zleAGkGyqaIUC75NO7ae2YxRdv+V8Wn3g8fX0ZlAZhmmgpUUKgACUEWgowDDAkhUKJwd4UHYuP4ppf/IZ3fOVf8dwsuZGtaC8fgDqMgkxVxGMi98Nx10PrBnIEhRA4xSFcJ8vV37ieRccfzVB/BmFZeICndfA4agFc5QMc0ySXzZMZTnPJNZ/gE/99M5F4jOxwGdRGyNRTxNUTGYU1boamUU6vEIBLIbOP4896HWve/hYGB/MIy8RD+2DW4OoysKuv1f2tACnRQjLYPcyqiy7imp//lnhLK9mRbWhVCEE9VepxAl7L+DV0QwQBNAKJ52TR2uOCD34ITIGrlT+JUw0TK70/Q7uKOmCrAOjCNBnuHWLZaafx0f/8DZF4jHxqJyiHcGrHKeCoKWdo3Sg85Q9/KGQGaZvTxXFnn00u46GlgadHgziQHarM0PUyRCnwFD6oFQjLYrhvkKPPOIOr//1HKFWimNsbMvRURDqmQ3I0joT2cN0Ui1edRPPsmRRLRRSBPqYKXlcHgBUSDyi5XiBFauSH1ijtg1opv6RxuHeQk994KZdd+2WK+UHc0kAY+Th0aiPoSzsdkqMRohwC0B6gmLP8aDDBVarKyop6FhZQKBTwNERakziu5zM2ZSBTw+waT2kwTEb6hrjgI9dwwgV+SE97mTDycQijHUKLcWefJxDloG4aiemSHOU0dXLWrFERjCrzulrjug52Mso93/kmX33dGTzxm19jtyR9xnZVAGRdkRy+/KiCvFgocsWX/oWW2fPJp/cEF1KopyefpsV0hO1Gxw6nL8RTrqizE4k66VB2BsuM62pwtaBn82b2bHiGG971Zn7ykQ+i0AjTxnM9H8DKB7WuAbgWkkIuR9v8hVz22X/EdXK4xYGgk2pok+4W6SmWHNB49Ui+sxcwagXI9cB2NRi2jZCSREsnj/zn9/nBOy6nVCogLAs3AHXtRaGURikF0iQ9MMDqy97G8eddRi69F62CsZShTWqEY8oZunYC+OmU0v5F5f+E7MiI7wjWANKthOcChw9ond8V9FZro6ltMS/efxc/fu+VeBq0kLhKVZlaVRneZ2tBqeRw4V//LXa0iWKut37S+XCZlIShnPrUdxnU041oVZlXenDPbj+uzOhQXZmlBY4HHces8IWKm8cw20i0LmDj/Xdw82evwWpqxvMUqsL2uhrOUxotBPl0mvnHn8wpb7qKYn4ApfKB9AjROFksNQ2ZwkYJWungJxj0bt5MoaBQQtSF48ogV0JQyJeYvXIVseYZlPIjoD1Ms5VYcg6P/eR7PPaTHxJtacdx3MA51KjaJE0A6kI2xxlX/RXRpjaK2b4whDdZ/pCY+LRRkklA9PSeTolpNtG3ZRPpwSEwLbxANlTqOLTGQ1DI52lZtIj5rzqNUnEIn78Flj0Ty27i9i99hu5NL2BE43huFchKqcBZ9HOThVyWjqOOYdXFV1AqDqF0sXKnCG2C/BToaKZccjQEK/n61YomGdm3h+7NmxCWjavKiRRdD2qlUdJgxWVvARSekwnYwCDa1EluqJe7/uFzCNPy1w10dG2yxe/jLinm85x6xfuwo0lK2YEQjJMXtqpO9zdlTmEAZ62r0Y7pUVwCjcaMJPC8EpsffABsgespPKrZQbdcnCQk+XSGpRe8gfaFyylkeoPfohAyRqxpLs/97n94/u7bsZPNuK5biUsrVQW1xpcds5avZNkZ51MsDKBx/ZrsUAVPuIhUMMUMXQvkaedorREygsDk+bvuoJBzUFJWs4TouloOp1giOmMGq656P56Xwwuyfv7Mp+0IYfDgt75OqVBEISpxaa+u1kNXwH3iG94GgFtKE45smZyb7jQ6hRohprt1gQItsOMz2PPU4+xZvx4Ri+EoP63t6ipDKw1aSvIjaVa+9V20di2lkN6HD32NwCDaNIfdz/yJF+69A7upBcd1K6BWNUytkeQzaRauPpNZi4+jkOmtJHlCnp3YPVdMwDObYNiuMZhao7FirTilHOt+/QtExMT1lF+cpEYlSbTAKRaJzpzFaR+/Fs/N45WGfbmgFWakBSFMHv/RdygVi2gdsH0Q8fBUFdhOycFOtnL02ZegVAGlio03zvIwNDkdmcLGuk0ppLAxzSY2/OqnDO3aB1bEZ2j8EJ4KKuk8rdHSJDc4yLGXX8nCM873C450MZAMBpF4B7uf+iM7n3gYM5bA8zx0mZ1VNZynEZTyRY4640JMM4pbTIeiYzJ8wwnMszLhKEfjnEBBJDmbVPdO1v/yZxhNcb+aroadvUqNRpAi9zSv/dw/EUm0UMzsAxQCsKItKOXy7K0/Rxsmnqcqo1pqs4g+oHPMXHwsM5ccRyk3GMakJ3wWg3kNp3zUt26sU6e1QhoxDDPO0z/4DqnefrTph/A8VU2M+BJEoZAUMxlmHLeK0z55HU4xhVsaCrwSC8tqYcv9dzC8eyfCivgZxLLkKNdWK3AcFyvaxMLVZ6F0Ea2dsL5jEhh66ouTyv+JRrq6JdGmOQzv3MTaH96AkWzCcT104NCVK+i0Ak8rtDTIDg6w8qr/w7LXX0E+vRfPzSCEgZ1oJzu4j+2P3I8RCRItqszOupJs0Rocx6Fr1RqEMPCc3IScmtCmI1Ooa0esVKLS0+7ha62QZhzLTvLMd69nYPNmZCQWsGtQxB+wtS5HKzSUcjle+8Xrmbn8RHLD21FeDsNKAIJtf7jL19C1F0XlUQeyI8/MJcfRNGOun1IPW7+PP8rxyq7l2H+vBIJI02zyQz08/rUvIaNRPC8oC1W6puaZIOvnx6bNeBPnf/0mYu2zyY/sQCsXy2ph39pHSPfsBcNCBYVLFccwkB2uUyLaMpOOo1biOuma8N1Ejq4+hOsfBlGO6am2a0BIa4WUMaKJ2Wz+zX+x9bc3Y7a04TpOHahrtTDSoJBJ07L4aM7/2o+Qtk0+tRszliDTv5fu555B2jE8z6tJievqCBdXg7SYffTJgEIp9+XraD36Zltu/WtWWwALeZCluq5/OkUjM84hlxzmePmj8qwub9kYolprjRVpxymM8Njff4aZJ70aO96EVyr5PrTyr0gRSAehNEiT/NAQc05Zw3n/+EPu+Zt34hZHQMC+Zx5h0Zo34CmNIcqfAa2qv991HDqOWolAotwCpmUfwFEvHyPhl53WzequUNpFeSV/UQ6e56CVi1KqMtxMCIEQEikNpGEjDRsjeBTS8oFd7kGvVeM5O2OBqTxMdIKZQnP87KwbmAU0QphEk52kdm3m8S9dy5rrb8LJF5DC8IvyK6D2nwvtD4jNDQ6w4KyLOOdLN3Lf/7satKb3hbWUcjl0kApHlz+DH8dD4BaLJOcsIpJowS1lMa3mMahHICo3RYVSRTwnj1vK4JZyaEqVVQ0zim3HiTY1YUfi2HYMw7BAa5Ty8FyHYjFLsZChWByi4OQr/GZYCexIC6aVQEgbkEGnq8Oj8eSUM3QZ1I1sfhgvTrRpDltu+S9mnvRqjnnXhyn09SClWQG10FW2RimENMgO9LHwnDdyzj/cxP1feB8Dm9aRGxwg0tSC5zgVIIuai8L1SsRaOkjMnMfwrq2QqAWxCAjAxXWylAopXCdVufCaWmfRuugYZsxezIw5R9E+s4tkSwfxeAsRO4Fl2pjSRCKrTpNSKLeEU8iRz40wMtRNX+829ux5lt27NtA/sBOtXKQZJxbvQJoJhDAOi97XE2Fpc7wMOHYrA9FY4k2DZbfhRXI8+U/X0rL0ODpOPg1neAgpzaC4gwDMugpuaZIb7KfrzIs4/2u/4N7PXUX/pvV0nXoepYDlUYFUKROf5xGNJWmZs4iBHc8FxeoCpR3cUoZSfgjPywGC5Ix5zF54OvOWrmbuopW0z15IItGOZdo+O7ke2nXRnof2XIRS/iBe5eBzvEAiMY0o0WSCtpZOFsw/AVMaoDT57DD79m7kuecf4Jn1d9LbtxmkTaJpDtJsqmkT3GB6o66WI2ToAxwwSSQ+h/zIdh769NWc+6M7iXfMxs3mAmCWmZaaR19T5wYHmH3SGs77yk9x0ik81wti2apGsvjra6VAGCTnLEJI8Nw0pdwQTmkEgaStcyldK85k4cqzmLPweJqaZ2IIA+WUUKUSpWKeUi4bsJN/cUkEQmvf6y/vW+XUKxTgeApPO5Tw+1kYQmBKm6WLT+XYpWt4/TkfZt2zd3Pvgz9g1551WHYzkfhshBFpEFCPHeWYckAfPqaR0ibaPJ/svq089Kl3c9b3bsYwbbxiERmUjpadPKGDR4UP6qEB2padAJ6mmM36Glj5MsN3KnVFviilSM7yB+Fmh7fT1D6P5asuZcmrLmLO4hOIJVrB9XCLOfKZlL8NQGqB0GV9XW4PrH3dq8tzq/snunofFMHzwMEMmFtogfIUeTdLQWewDJszX/U2XrXyEh54+L+49Z5/ITO8hURzF9JKNiSoJ5IpHHeU43CalrCsp2MtC+hf/ygPf/p9nP6N/wRp4jluTeRjf20MEief9wGnQStVA3pdrd/V4Lke8ba5dCxZxbHnvpMFJ55Dsn0OuC5uPkduZNAPrGkffKOBS43DWVvOqMoXWs0s6uIgqRv/4vC/Q3mKdHoQS1q84eyPcvzSs7jhF3/Nzr3rSCS7kHZzY51MPU1jCvXhFszXCsNMEmuez74/3cFjn/8QmDZayErxUWXIVU3SxM8GykqWse79ANh++E5QzGXoWHoyF3/+Fxxz7pXYsST5kUEKmRRKeUG0QfqY9WrT6KA8fzvK87dZfk8Hr2vFmAt1ix7jfYHERCvNSKqP+bOO5TNX/4pli04nm96FcrINVXtSvd9MOaAPw8ljtcY0W4glO9l17695/IsfBivig9r16hMmlYGxupJM8QLweoE88UFJHSiFtPBcj9zIIK7jAIZ/QVRAVgao8h89jfZUsD3/dVVepyYzqfWBFmoWcZB2ewJDWORyKaJWgk9ceSPzZh9LPrPHbxPcMHXcE6uEmVgthzjQTa+xF9NqJZacy87f/YwnrvsrtDQRhhU4fWXABuzsUcOQQWuwCrhrAKfKoPQffTb2dXUZxKpmfaUYxbyjnlcYW1VAr+qW6jrletja/RyLybUCKUwKxRzN8Zm899JvIKVBqdB/EAEzHdNSEIirKWbow9VJ9EHdRiw5l133/ILH/vbduKUSwo7hOm6FhVV5pErlUeN5Y0mOGqbWVdlSDzA9BlgDkHs+cD3XrSxK+UPLpLAwzSiWlSBiNxGxm7CtJmwzjmFEEBh+9aCnUK6qyB9GyZFaeWIIi0xumBWLz+TMk95GMT8AqtgwvfqmJ/V92NfDBKBulnQ/cicPf/otnPz57xOfMQ8nNYyURn18WtVkFZUf2VC6+lwE2UapRjtz1fdE3foaEYhyiR9qM20LQ0g/aVIsUCpmcPIZnGIWt5RHuQ4CMKWFbcVIRFtIxFqJR5uJWHE/wVPK47kOCBNxoFHo2p/5oOQUOe+Ud/GnZ36OU0xjx2Y20EkVUwdoOFJquzSm1UK8xWDo+cd5+JrLOPmz36P92FfhDPUDRl0YTwcxYq1r0t6auhEPuua5GPUeWqOVB0ojpYkViWEIE6+QIzPczXDPVga7NzHUt42RgZ1kM/0UC2lcp+DXdJRrORBIaWBZMWKxZlqa59I55ziOWnAqSxacSnvzXJxiFq1cv3ipxtEqjwiRUlIq5emadSxds1ewbe967NiM6QewYEJ3iiM8sfJyHcUk8dbF5Ht388i1b2blR77KwvPfjjM8FIhQH/yiUkBTU8dSZl4CFg7WE+VJaGrWQ0MkmsSUFrmRXro3P86+zY/Rs+MZhnq2kq8ZwiVkBMOMIg0L027BkkZNHYhGaw/lOaSzIwyNdLN9x6M89OhNtLV2sXrlZZz7mg+QjLXhlHJ+VV4tqEW1FXHMTrBgznFs3f0EVcdIH2a8PCmJlSOn/rYcp463LqKY6+Hpf/4wg+sfZcV7v1AFpx4DvOWY6agOpFVQ16ynNRLJjvX3senx39C7Yx25VB9ae0hpY0WSJJoXBhVzxpjujT7YSdcenlcgkxvknge/yRNrf8P73/I9FneegOsU/BLToMKvvGgNUkrak3MqoU2kcVif2nFPjVzJYFUeD3eA+yNetOciDBs72XaAII6u6cE2CriMITMqtzMR1JbEiDfNIBpvpZhP45ayKO3hKRepHBCGn3QRB+YrPea+eyjPxVUuAIl4G7YZDS4wUWmCWFlEtYRV1+QW/AiNnrJjXnHIasKQEwncmSFB+/dg5WXJjewk2jqLVR+/ns7XXERpqD+QDvWMXDdMqK4XWo3kGOMzaMW8paey6OgzKWVTDO7byL6tT9K9/Wn6971AJtWD8solpAbCiGAYFlJaCGlUGkL6wPOCeuki2i364Qtp0NlxDK9ZdQVrVr+DiBnFKeUxhLEfO4sy12vFYGpvcBxkY5zXKdfQ+kgBtX/gPCdFPr2HlsUrOeVvvkdy3jKKA90IYR6QnQ+knauMMxaLg1PI4HgKQ0hmda6gs2sV+gyHYmaQkf5dDPVuZah/G0MDO8ikeinkhykWc3heFuW5Ae4MDGkRjyZIxOYzo20BXXNWcNSCU1nYuZJEtJVSIU2plAvAvD87C8AwTAqlLNv3bQAjGsgcdVif0XEztNCHO6p958d1hilkupm9+nWc/KlvYcWSOKlBhDRrajUOpp2rEY2xtHNdSjW4/UthgNa4pSyup5GAZcWYM28F87tWYSBBeSinhFvK45ZyeE4Rzy0FIT6LiBUlZieDJYElLZRycUsFcrkhv366zMxjsLNGE7XjvLjrcXb3PEc02t5gNDPlgD7cmVnjlAYpZnvpOu/tnPixr4On8HIZRG2tNPWsK2rZWddUhh1IYzOGxq7IEomQQUjQ83AdBy8oGzWExBAGETtOPNqMKSRSGBiI6vcG2Z1iMUNJU/mMlObYuplah1BhGTZ3PvIDPK9EzEo2SIvk6YpyHOZJlTKYF1/yAVb+1Zfxclm06yKDIvn9Ihs10Q5ROzd0ZZ3a9VQw194YGvtAbA5IIf0FkEGUQ2uFch1cfKCrcoG/lkghMAg+I4Ly0Vrw7sfO/nuecmhr6uCJF+7ioXW/JhLrQEirYUaziAn08R/3iJWxZw06PNjZdYYoZntZcukHWfnhr+CkUwgvmK+lJlkiDsi6+wOzoquFDyvtlnzo6XodXTewuM6BHJ38IBiZIipgLY9UqT4XB/k3hm4WAqVcmmKt9Axu5z9uucZP0ERaAzDrKSeWevxo3x8U44+Fy/Hvx+FI0SLQzD0svPi9HP/hr+BkUj6IhahJnHDAuDOjHb/aESZC4hayeMU8saZ2TNNGKw/teZUEzWh2rm22PSa7jgVUzRhygjEzghV21hqlXJoTMxhI7eEff/x2+od3EI3PBWkeMWGrCc2xcnjpaIHnpilkupl/7hWc8PGv4mZ9MAsh6gDM6LCcUlXgjuX4AVp5WHaMvq1P8dt/fgtP3/Et0v27iESTRGMtGNIE5VZS3/UXC6PY9iCA1eKlAV+3DX+UuGGYtDbN4tmtD3LdDW9kV/cGEskuhBltuFErE5k4yBz3Fx5OYBYS5WXJp/cwa/V5nHjN9Xj5HFpppBA1A2Spq7sQGvA8zEgM7Tjguvs5iGWAlwt+ciO9pPp38MRvv8G6e7/PvKWnseSE8+lctJpk82w/MFYs4jlFlOcFvZBFMDr8pdj5JcBe/qcBrdBCYJpREtEkw5kefnP/17n9oe/gKU2ieSHCjDXmEKxpcQoPo6SJVkXyqT00LzyOk679tn+yXc+HR20rg0rqOmBdzyHW3MHeJ+5EOy7zVp2Hl0tTbkzAGNIk3bcLIQTxlkU4hRTb1t/FtvV3kmiew9zFq1m47Ew6u06kuWUudiQKnhuM8Hb9/dL+zFz+KJJyJ6WxpUat9NM66DEoDEzDJmrFMaRkYGQ39zz2A+5+/Eb6B7djR9uJRdtBWg07SHYiFD2BKMfhQNF+JqyY7cFKtLDq2m9jNbXgpdN+5q12DF+5UD6ootOOSzTZzq6H/5dHv/0xzvrED4LBsMpXarq24Yz/XDkOqb7taC2RRpRIPIodm4Hy8hQLKTavvY3Na28jEmtlxuylzJ13AnPnH09Hx1E0J2cTiTRhSb+VQbm0VIyOoBB0TUJiSANTmljSxBQmhpB4bomRVA/r961j7aZ7WLf5XlLpboQZ91nZiJWvVhq36YwYt6Q3xw1mXe+dNqRTIaBUGMR1cpz0qX+hZelKSkP9SGkGWrYM5KC1l1YIBcr1wbz9vp/yxPc/TbRlFs2dy/CKQavccgVecEFo5RceOfkU6f6dGGY0qE3wOxUZZoJYUwKtZ6G8Iq6TZe/Odezd/gQAdrSZ5ua5tLZ3MXPGYtrbF9DSPJtkfAaxaDNRK45l2JjCBARKa1ylcJ0CxUKabG6QoZE9dPdtYXfPc+zpe4FMptc/wXZzUPQUrUy70Tix17G6tE6X5Gj0SJ2QKDdHKdfPoje+n/nnXU5pqA8pTPBUXX+7CjsrUK5DNDmDbff8hKdu/Cxaa1rnH00k0YIq5KptDGoK91EKadhkBvaSHe7BsGJ1B6pauCUxzDiGGScSmxkUFBVxnTyDg7vp793MZu6pWTeCZUWxrCim6dd1CPC7qSoXx8lTLOVw3XxVPggT024inuzyLyxhVOLZR07N7yEAdGN3SBNo7VLI7KN50QqWv+czOOkRQAZtCHSlSaMuN4rRoF2HaFM7O+7/BU/deC1mpAmnkKJt4UqkYeN56SBEWm49UJYoHoZlkOrbTqmQIp6cd0AWqKtKFAaGmcAwE0Ri5fc9P9SnHJRyUcolX8yjC9m6Zo0gkNLEsJuwom1IafndoES1A6kOGkAeXrGogxYaHirJccC7RcMcFacwBEJwzIeuw4zGcdMppJBVmVGrnbWvmSOJVvY+dgdP3fBpTLsJw4zhigwzl56EdooBgFVNxq/M7B5CSPp3bvCTA0ak2mvjJaRbXbpZABgIaSJlBOPPPi3B/hyOMeW6mTenWkPX6ehGC2pIPJWnlB9g4RveS8fJaygNDSCF4bOzqmVn7XcachzsaJLBF5/iye9+CiktIrFZFLI9xNs7aZt/TKCfRXleiwpgyw6bKhXp27kehIkU5vjqw2v8klf6hBav7Gnd6q4zRSnXT2zmfJa89SO4mVQQnqvMmll91BrtuhimTWGwmye+80m8Up5IYi4IgeukmLl0NdHkDJTjBJpb1UQ4gkGu0iQ30svQvhexgqksQjvc4tB6LL0xvbwihMR1s7hOluVvvpbYzLk4QwP+kKaazkIiiEyUHUOQPPODz5Ht3U68eQFS2LhuCoC5K86qaXBR38tOaA2ehxGJMrDneXLpPmKJuRxpU0Qc+ijH5GnXcddyNGKmUKMo5fpILjiWznP+Eic97DtJ5e6gdf28NNp1sGLNbL71e/Ssv59YUyeGEUPj4eRHiLfPo2PZatx8thquqzbkqHRAkgj2bXosaDcWPQKGo023bJxqQDNqRHOjaGcvj+cVWfCGd2LFk+iSUwPCYAn+1q6LEYkzuPFxNv32u9jRVgwzEQxvcnHdDJ0rzyHe0oEqFUc5k+UeHX4xZzGXYt+Wx5FGLJjrJAT0JMQ5plhDN9g502ic3CDxOYuZdfrr/So6IcCrsnPtowB0qchzP/0ayi1hRdsrB9J10kgzwoLVr8crFYMvqOpuP0Wt0MrDNG0G97zASN827GhLqJ+n2Y4MQAuJ1iVcN8fcsy4l0tLuh9lUPTsLrfy2n46LFWtix/2/ZHDLk0QTcxDCCu46HqX8ILOWv5r2BStwC1m/bkMp0F7gFJa36WFIg13PP4jyShhmPIxPHN5OYeMcgFIhjRltYvZp5+Plc9VORZVm5oED6GmkYZHr28vWO27CtBIYZtxfQQjcUgaAo9a81f+RQRvcctxa62prMCkM8ulBdr3wIIYZ91PqoX6eHDCPE9XjdwobqJuoxsMtjNCyfBWJeUvw8vmayYACzVtmVc/FjMTY9cCvyA/v9dtflUvXtEsx18+sZa9m9tGn4gSVdZXtlBMpQf8O04qyb/NjpPq3Y8dax/DWw2VcixBTXQ+tGycyJSRalVC4zFy1BmlYuJ6HLmcFdU0VnaeR0iA/0M3uP92CaSWQRiRoWidwiikQkuWve1eQ0g6mQSuH62oaMZZBvXXtnSCkHx0J2fnwlxx6mlWIAFwnh2FGaT16FV6xEGheXUlNV+LNnocRb2Hvn24lN7ibWHNXtRuxV6SY62fhqy5l1rJTcLIpf6CqHj1NhN+r2bJi9O9+jn1bn8COtsFhMmVao9pkZTSOiAJ/r5QjMmMOsVnz0MVCoHVVPTsHY0BVqci+J+9BCDNgZwBFMddHvLWTYy/6IG4hH4DXq29PUGF8hRSSFx+7Gc/JE4nPCZ3BBmHoCUQ59MS/fZLCdZ5bID67CzPWVE1RB2G2Snmo52EYFrnuHYxsfxYr0lzp5ukUh/HcIisv+2tiLR2oUmHUkKyaZIrnYVoRBvduZOfz92NH2/0+HqHcmERET3EcWjdMplAACo1LbNb8YDJNf+KT6jwm5cVDGiapXRtxCikM25/q1XNTlPIDLDvnKjpPOAcnM+K3M9CqLimjy8+1h5QmLzzyK38K5EhzCMBDgOUpHyRLbbOVafQQy7rVbu0I5vMLJj/Tun6Ses9PpmT2bfWvZGnhOikKmR7mn3Qhx77+Az6Ywb8oRg+YVaA8D9uO0bd9LTuevRc71h70vwu188Rjv6NHrExl99HJrykZP0EHt3ozGiOYACUg7tpCJH895SkKQ70IaeCWRijmBpi36gJOvOJaVKlQE9Uo1xVXJ+OkUpSkWPfAj/A8h2iiOcxyHwrPcAIy9sgZglWeL1AptKBuIs1KCE4ptOeglYdTTLP03HdxzAVXo52S31IgGFRbG9Eog1m5LrFYCy8+fgvd2x4nmpgNwgrZ+ZA5hVPeCkw3xhVdbolbyFUcQb/insoA1krfDKVomrOEGUtXs+x176Fj6cm42XTQQCaoma6dD6WSZfQwzSjDvdtY/8BNwWiWphDMDegUToihRUP8dt+vLY0MVCawFELXJ0KURiJw82kWnHYpi9e8BYmglBmuNEWsA3NNZyN/RDegFU/e+e8UcynizV3BMKFQbzSaTXCQbGMU9wsMst070E4pSKp4dXJD18ydLbRGFXOoAOSVlgQ1cWZd02lUey52vIW1995Az/agkKnSpGV6J9g5spxCJsUpHH+zRt0YB0QgMO0EmV2bKAz2IqSslomW5xes6GFVYeJKw/KamVgrujlYR7klovFmtj59J88//HPsWDuGmaiRGiGYG83GX+CvpzvpXXObiSQppvoYeu5xvxeF51WdwCAGXX5ekRbl0SuVkdyqEsNGK5RbIhJrYfcLD/Hknf+GacWx7JYQMVPoFk4hoBuHoLRWSBlBSou9f7oVt5gPZIYPUL/5eO3AWKojV7SugrjSBUn5nZNirezd+DCP3vJPIAwi0ZnB4QpZ+VBiuH4exakEdIMV+NuxGQxvX0/3w7dhxZvRbqkS5dA1I00qo7Zr2Tpo26U8D7QmEm9m2zN38cj/fAWtNZFYR9CBKATzkekUNtogWa0wzDim3cSW226gac5RtC4+Hic1hBG0wqowcG3j8orT6APdsmNoz2X9vT/gxYd/iWknsKMz/VHjYUTjMBAcE+4+2jg6GgR2tJ1Ctof1P7qO49/+WWYs8+PM2nWCC7Ba21yRGQhM08aQFkO7nuPZ+37IwK4N2NE2rEgLYITx5imJckxOytmc+I40zsER0iQan0Ux18szN32ORWddwfxTLyba1A6enyUUQaLFMCVCSHSpRKp7KzuevovdG+73U9pNczCMeLDdEMxTy0tiQiLaHPeX1s7w1DCY1ghpEUnMximOsOXeH7P3qXvoOPpU2hesINY6C0NaaNehlB4k1b2NgR3rGNqzEc/JY0fbiMRnheWg03iX1eXp78QUpr5VseBn3+xoA7K1RggTO9qOaSdw0iPsfORmdj5yC4YVRUgDrTw8x59OWAgLO9rsT20mzBo5FdrUnzlNxPIb9RSd4tQBujjYB55LtL3DD48J0XCHBvC76DdFiWh/XmzlOf57hsCOtCKCObQr4bgQyNPIzQKtPNqTs1FKMZzunjpAu9ksqljASrbWFPM04iVfHlXjz65qyNh+jOA7hqFObpTTlYy34bgFCoXs1AHaSQ3gpEaIz100ykNt4CNFGEVu1ChHdXJQmNu+hHRhmJFc/7i2OK7EipMbJt+9m9j8JRh2xB81Iho9ChJaI4K54pcphWVGmD/rKHoGd5LLD08doLV2SG95nkRnF1Zzmz8lmQh7uoU2Tv0sBJ5yaY63M2/mIrbtfRa0M3WAFkIy/OIzRJrbiXcuQjnOuMMsoYUmhMT1isybuYSW+Axe3PVUpc59SjS0EJKRjc/g5fO0rzyVgbUPo0UCHTpXof3Z0Q2foR3PZeWi0yiUcmzcPX5Aj7s4Kdezi9SmDbSfdAbStoPeBqGODu3P1c9+MsUyI5y8/Gw2711P79COcW95AtV2JXoe/h2ty06gqWspXikfTCkWNhsMl5e/SCEoOXkWzlrG0QtW8dCztyFUaYoBLQRCGvQ8eg9CaeaecTHKKSGkOKgnG1potZgQgJSSkltkzQmXoTU8+vyd/rTV4/TJ5ET2KbtnE72P3Ufn2W/ETraG0Y7Q/mxfrBzdOOeky3nk+bvZ0/uCD7FxcqGc0FUmNDtu/wnxWV3Mfs35uPkcwjBClg7tZbGzIQ3yxQxnHH8xne3zue2Rm2oAOZWDZINdEkIwsP4PDKx9mCV/8X7MeKJBaztCazx2FijlEY8kefOaj/D05odYu/n3lWmfp94pDDqta+Ww+dffJbnoaLrOvRw3m0IYZsjSob0EO1tkCyNccMrbWdK5lJ/fdz2ocj5j/HgxJ7qPQkj6nv49+/7wW5a9+aP0PHYvxZF+H9RKjfpBIXOHYAYpDBw3z5z2hbzzdddw39rbeerF3yGFnHDBo2TiiEYIxQv/9Q1kNMryKz6OV8z7ZZkijHqERh2YBQIpJYVSnne97lqidpyb7vx7JGrC7DwJgC67o4L0nufY+ONvsPD8t9J19l/iZIYRhjUGjkNQv1LZGcA0LNK5IS445e1ccvrl3HD7l9nTvYFygmWiZhhm5LrJuPaEkAxvXkty3nKWXPweep+6n3z/Pgw7Okp61F6vob1SgCwCMOeLGZbMPZ4vvvsm/rjh99xw62cn7AhOLkPXSA9wWf/9/0dxuI+TPvoN7GSrn3AxzJf8waEd2WA2pInjFknG27j2yu8ylO7nm7/+JOBOitSYZEBXpUdhZC9P/vPHScyazymf/KYfnvGcMeLTIahfSWB2lYMQki9c9UPmti/g73/8PkbSeyZNakyy5Kj5AUKQG9zFyOZnWfrGD5Cct5zuJ+725zixrGBm1hDUr4RohkBgGiauV0IIwWfe9h1WLTuDz9/4Dp7fej9SGpO+B5MOaB/UkkzPFoY3beDYyz/OzONew74n78bJpjAjB5ugMtTVRworCwSW6WvmRKyZL73nJ5y47Ew+f+OVPLPxTn+Cp0NghwTQo0G9/A1XM/ek8xh88Umyvbswo/EamUII7iMAxLVnTUoDQxqkc0Ms6Tyev3/vf7No7tGHHMyHFNBlUKd7ttC77iEWnn4pyy98N/nBHga2PIOQEsOyX6Z+CsHdyCCuAFlITMPC8UrkixkuOOVKvvieH+O4Jf72P67guW33H1IwH3JAl0GdH9rLrodup3nuUlb+5cdItHUyuG0d+eEeTDuKlEY4E+thagIRANnvNpXOD9PR0smHL/1H3v+G/8sfn72b6374Trr7Xzgkmnm//bEjST1lV7cyWX7Bezjpik/jFXJsuOVbbPnTbyjlM1jRBNIw0crz29+GAG9gEPv/SymRQQlovpghHklywSlX8o7zP03MTnDD7X/HzQ9+C0OoKbvLTiGgfVOeQ0vncZx0+adY/OpLGN65kefuuoEdT91NMTuEYUYwrIjfSDFoSq51CPDpBG71busn0KQQQbuuAo5boDnRzukrLuEtZ32MJfOWcd/Tt3LTHV9iT896ZDlbPFX7PNWALjuDSsH8E85l5UUfYt6xZ5Dp3cnWR/6XbU/eztC+zXhuCWmYGKaNkGZNNino1DTFAD9kwyXFlO31n/9JISpbUFrheS6uV8L1HCwzwoLZR3PWyjdxzslvZt6MLp7a9Ed+/vt/5cmNd2GUu4hO8cRK0wPoCq4VYDLvuDM55rVXsnDluUigf9s6dj/3R/ZtfoLhnm0UskN4TqlyYPx+dIfoQIn660WMxvBYXyv+bB/q4J/Vk4TbCR4epT2/G6gQ2GaEZLydeR1HsXLRGaxedjbLF6xGo3n0+bu4/eEbeWrTfUjccY/YPuwBXQtsraB1znIWnnAui1ddwKyuFdiRGIX0IOnenQz1bCXVu51CboTsSC9uqejfAkedvNHntnamATH6/I/xmdr3RrOyOACGxprNQCD8GW1HA0y8HCyOvdJL8W1dcaPmoAMtxEGcPI3GtqK0J2eTjLUxv2MJnR3LmDdjMS2JmRRKWTbvXcdDG37LY8/fxe6e55FSTCuQGwjQ9ZSnlYcWJi0zuuhYtIq5C09g5rxjaGnvIhZvwbKiGEIikYgAZCKYIkMAsvY1ROU9CWOuP/Z7Yv/3XsZ37XfhCHHAW3gZgPt9box1ysAUNaCrB3nwmVGv1axW85nR2x+llIN90lqhlIfjFkjnR+gZ2sG2fc+ycdeTbNr1NN2D25HaDe6WB7t9vQIZ+kAHQ2tVkSXReDOxRDtWtImmZAeGFa1MFSEOxLZavCSbioMxcLnmSvPyt1OLxNF3BzEOtSte3szXYvQNYPT3/xlyWgpJ0c0znOojX0yTyvWTLaQQ2pcT+zNx40xA2kCADi20iZsMD0FoIaBDCy0EdGihhYAOLbQQ0KGFgA4ttBDQoYUWAjq00EJAhxZaCOjQQkCHFloI6NBCaxj7/6YUxSww80uwAAAAAElFTkSuQmCC" };
var APK_B64 = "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AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4DwAAAAAAAEFQSyBTaWcgQmxvY2sgNDJQSwECAAAAAAAACAAAECEAuyoxI2MEAAAgDQAAEwAAAAAAAAAAAAAAAAAAAAAAQW5kcm9pZE1hbmlmZXN0LnhtbFBLAQIAAAAAAAAAAAAQIQDzAc2awQ4AAMEOAAAiAAAAAAAAAAAAAAAAAJQEAAByZXMvbWlwbWFwLW1kcGktdjQvaWNfbGF1bmNoZXIucG5nUEsBAgAAAAAAAAAAABAhALAVdZ9WGgAAVhoAACIAAAAAAAAAAAAAAAAAlRMAAHJlcy9taXBtYXAtaGRwaS12NC9pY19sYXVuY2hlci5wbmdQSwECAAAAAAAAAAAAECEAcd2Q8wEnAAABJwAAIwAAAAAAAAAAAAAAAAAuLgAAcmVzL21pcG1hcC14aGRwaS12NC9pY19sYXVuY2hlci5wbmdQSwECAAAAAAAAAAAAECEA1t9c0YVGAACFRgAAJAAAAAAAAAAAAAAAAABxVQAAcmVzL21pcG1hcC14eGhkcGktdjQvaWNfbGF1bmNoZXIucG5nUEsBAgAAAAAAAAAAABAhAK4R2zlJagAASWoAACUAAAAAAAAAAAAAAAAAOZwAAHJlcy9taXBtYXAteHh4aGRwaS12NC9pY19sYXVuY2hlci5wbmdQSwECAAAAAAAAAAAAECEAS9QJ5VwFAABcBQAADgAAAAAAAAAAAAAAAADFBgEAcmVzb3VyY2VzLmFyc2NQSwECHgMUAAAACACNtXxd62DhrasNAACgGQAACwAYAAAAAAAAAAAApIFQDAEAY2xhc3Nlcy5kZXhVVAUAAyo9C2t1eAsAAQToAwAABOgDAABQSwECFAAUAAAICACNtXxdQMPp5wgCAAC0AwAAEwAAAAAAAAAAAAAAAABAGgEATUVUQS1JTkYvU0VOVFJJWC5TRlBLAQIUABQAAAgIAI21fF1DXxYjLQQAAMIEAAAUAAAAAAAAAAAAAAAAAHkcAQBNRVRBLUlORi9TRU5UUklYLlJTQVBLAQIUABQAAAgIAI21fF1MxIzBtgEAADUDAAAUAAAAAAAAAAAAAAAAANggAQBNRVRBLUlORi9NQU5JRkVTVC5NRlBLBQYAAAAACwALACkDAAAAQAEAAAA=";
var MANIFEST = {
  name: "Sentrix",
  short_name: "Sentrix",
  description: "Build and run automations.",
  id: "/",
  start_url: "/?source=pwa",
  scope: "/",
  display: "standalone",
  orientation: "portrait",
  background_color: "#06070d",
  theme_color: "#06070d",
  icons: [
    { src: "/icon-192.png?v=2", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icon-512.png?v=2", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icon-maskable.png?v=2", sizes: "512x512", type: "image/png", purpose: "maskable" }
  ]
};
var SW = `const V='sentrix-shell-v2';
const SHELL=['/','/icon-192.png?v=2','/icon-512.png?v=2','/icon-maskable.png?v=2','/apple-touch-icon.png?v=2','/manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.startsWith('/api/')||u.pathname.startsWith('/hooks/')||u.pathname.startsWith('/c/')||u.pathname==='/connect'||u.pathname==='/logout')return;
  if(r.mode==='navigate'||u.pathname==='/'){
    e.respondWith(fetch(r).then(res=>{const cp=res.clone();caches.open(V).then(c=>c.put('/',cp));return res}).catch(()=>caches.match('/').then(m=>m||new Response('Offline',{status:503}))));
    return;
  }
  e.respondWith(caches.match(r).then(m=>m||fetch(r)));
});
`;
function bytes(b64) {
  const s = atob(b64);
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++)
    a[i] = s.charCodeAt(i);
  return a;
}
__name(bytes, "bytes");
__name2(bytes, "bytes");
var GET_PAGE = `<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Get the Sentrix app</title>
<link rel="icon" href="/icon-192.png?v=2"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#06070d">
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;background:#06070d;color:#eef1fa;font:16px/1.6 system-ui,-apple-system,'Segoe UI',sans-serif;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)}
main{max-width:720px;margin:0 auto;padding:22px 16px 60px}header{text-align:center}img.l{width:84px;height:84px}h1{margin:12px 0 4px}p,li{color:#9aa4bd;font-size:14px}
.lrow{display:flex;justify-content:flex-end}select.lang{max-width:10rem;padding:8px 10px;border-radius:10px;background:#0f1526;color:#eef1fa;border:1px solid #1e2740}
.hero{margin:18px 0 6px;padding:20px 16px;border-radius:18px;background:linear-gradient(160deg,#101a36,#0f1526);border:1px solid #24406e;text-align:center}
a.b,button.b{display:inline-block;margin:10px 0 4px;padding:11px 18px;border:0;border-radius:99px;background:linear-gradient(110deg,#9cc4ff,#5b7cfa);color:#070a14;font:700 14px system-ui;text-decoration:none;cursor:pointer}
a.big{display:block;margin:6px auto 0;padding:16px 22px;font-size:17px;max-width:340px}
.hsub{font-size:13px;color:#8b96b3;margin-top:8px}
.grid{display:grid;gap:12px;margin-top:18px}.card{padding:16px;border-radius:16px;background:#0f1526;border:1px solid #1e2740}.card.you{border-color:#5b7cfa;box-shadow:0 0 0 1px #5b7cfa}
.card h2{margin:0 0 2px;font-size:17px}.tag{display:inline-block;font-size:11px;padding:2px 8px;border-radius:99px;background:#1b2440;color:#9cc4ff;margin-inline-start:6px;vertical-align:middle}
[hidden]{display:none!important}ol{padding-inline-start:20px;margin:6px 0}a.g{color:#9cc4ff}.note{margin-top:22px;font-size:13px}</style></head>
<body><main>
<div class="lrow"><select class="lang" id="lang" aria-label="Language"></select></div>
<header><img class="l" src="/icon-192.png" alt=""><h1 data-t>Get Sentrix</h1><p data-t>One app everywhere. Free. Your workflows and account are the same on every device.</p></header>
<div class="hero"><a class="b big" id="hero" href="/dl" data-t>Download the app</a><div class="hsub" data-t>Latest version for your device, always.</div></div>
<div class="grid">
<section class="card" data-os="android"><h2>Android <span class="tag" data-t>real app</span></h2><p data-t>The latest version as a normal Android app file (APK).</p>
<a class="b" href="/dl/android" data-t>Download for Android</a>
<ol><li data-t>Open the downloaded file.</li><li data-t>If Android asks, allow installs from this browser (one time).</li><li data-t>Tap Install, then Open.</li></ol></section>
<section class="card" data-os="windows"><h2>Windows <span class="tag" data-t>real app</span></h2><p data-t>Full Sentrix with its own engine inside. Works offline, data stays on your PC. Unsigned: if SmartScreen warns, click More info, then Run anyway.</p>
<a class="b" href="/dl/windows" data-t>Download for Windows</a>
<ol><li data-t>Run the installer.</li><li data-t>Follow the steps, then launch Sentrix from the Finish screen.</li></ol>
<p data-t>Or install the web app instead: open Sentrix in Chrome or Edge, then click the install icon in the address bar.</p><button class="b" id="inst" hidden data-t>Install Sentrix</button></section>
<section class="card" id="mac" data-os="mac"><h2>Mac <span class="tag" data-t>real app</span></h2><p data-t>Full Sentrix with its own engine inside (Apple silicon and Intel). It was built and opened on a CI macOS runner, and it has never been run on a real Mac. It is not signed or notarized, so macOS will warn you: right-click the app and choose Open the first time.</p>
<a class="b" href="/dl/mac-arm64">Download for Mac (Apple silicon)</a> <a class="b" href="/dl/mac-x64" style="background:#223052;color:#dbe4ff">Download for Mac (Intel)</a></section>
<section class="card" data-os="linux"><h2>Linux <span class="tag" data-t>real app</span></h2><p data-t>Full Sentrix with its own engine inside (x64). Unpack and run the AppImage, or install the deb package.</p>
<a class="b" href="/dl/linux" data-t>Download for Linux</a> <a class="b" href="/dl/linux-deb" style="background:#223052;color:#dbe4ff" data-t>deb package</a></section>
<section class="card" data-os="ios"><h2>iPhone and iPad <span class="tag" data-t>add to Home Screen</span></h2><p data-t>There is no App Store app yet. In Safari, it installs like an app:</p>
<ol><li data-t>Open Sentrix in Safari.</li><li data-t>Tap Share, then Add to Home Screen.</li><li data-t>Tap Add. Open it from your Home Screen.</li></ol></section>
</div>
<p class="note"><span data-t>The desktop apps are free and unsigned. There is no App Store app for iPhone yet, so use Add to Home Screen.</span> <a class="g" href="/" data-t>Open the web console</a> &middot; <a class="g" href="https://datum-legal.pages.dev/sentrix/privacy" target="_blank" rel="noopener" data-t>Privacy policy</a> &middot; <a class="g" href="https://datum-legal.pages.dev/sentrix/terms" target="_blank" rel="noopener" data-t>Terms of use</a></p>
</main><script>
var AR={'Get Sentrix':'\u062D\u0645\u0651\u0644 Sentrix','One app everywhere. Free. Your workflows and account are the same on every device.':'\u062A\u0637\u0628\u064A\u0642 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0643\u0644 \u0623\u062C\u0647\u0632\u062A\u0643. \u0645\u062C\u0627\u0646\u064A. \u0627\u0644\u0623\u062A\u0645\u062A\u0629 \u0648\u062D\u0633\u0627\u0628\u0643 \u0646\u0641\u0633\u0647\u0645 \u0639\u0644\u0649 \u0643\u0644 \u062C\u0647\u0627\u0632.','Download the app':'\u062D\u0645\u0651\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642','Latest version for your device, always.':'\u0623\u062D\u062F\u062B \u0646\u0633\u062E\u0629 \u0644\u062C\u0647\u0627\u0632\u0643\u060C \u062F\u0627\u064A\u0645\u0627\u064B.','real app':'\u062A\u0637\u0628\u064A\u0642 \u062D\u0642\u064A\u0642\u064A','The latest version as a normal Android app file (APK).':'\u0623\u062D\u062F\u062B \u0646\u0633\u062E\u0629 \u0643\u0645\u0644\u0641 \u062A\u0637\u0628\u064A\u0642 \u0623\u0646\u062F\u0631\u0648\u064A\u062F \u0639\u0627\u062F\u064A (APK).','Download for Android':'\u062D\u0645\u0651\u0644 \u0644\u0623\u0646\u062F\u0631\u0648\u064A\u062F','Download for Windows':'\u062D\u0645\u0651\u0644 \u0644\u0648\u064A\u0646\u062F\u0648\u0632','Download for Mac':'\u062D\u0645\u0651\u0644 \u0644\u0644\u0645\u0627\u0643','Download for Linux':'\u062D\u0645\u0651\u0644 \u0644\u0644\u064A\u0646\u0643\u0633','deb package':'\u062D\u0632\u0645\u0629 deb','Open the downloaded file.':'\u0627\u0641\u062A\u062D \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0644\u064A \u0646\u0632\u0651\u0644\u062A\u0647.','If Android asks, allow installs from this browser (one time).':'\u0644\u0648 \u0623\u0646\u062F\u0631\u0648\u064A\u062F \u0633\u0623\u0644\u060C \u0627\u0633\u0645\u062D \u0628\u0627\u0644\u062A\u062B\u0628\u064A\u062A \u0645\u0646 \u0627\u0644\u0645\u062A\u0635\u0641\u062D \u062F\u0647 (\u0645\u0631\u0629 \u0648\u0627\u062D\u062F\u0629).','Tap Install, then Open.':'\u062F\u0648\u0633 \u062A\u062B\u0628\u064A\u062A\u060C \u0648\u0628\u0639\u062F\u0647\u0627 \u0641\u062A\u062D.','Full Sentrix with its own engine inside. Works offline, data stays on your PC. Unsigned: if SmartScreen warns, click More info, then Run anyway.':'\u0633\u0646\u062A\u0631\u064A\u0643\u0633 \u0643\u0627\u0645\u0644 \u0628\u0645\u062D\u0631\u0643\u0647 \u062C\u0648\u0627\u0647. \u0628\u064A\u0634\u062A\u063A\u0644 \u0645\u0646 \u063A\u064A\u0631 \u0646\u062A \u0648\u0628\u064A\u0627\u0646\u0627\u062A\u0643 \u0628\u062A\u0641\u0636\u0644 \u0639\u0644\u0649 \u062C\u0647\u0627\u0632\u0643. \u063A\u064A\u0631 \u0645\u0648\u0642\u0651\u0639: \u0644\u0648 SmartScreen \u062D\u0630\u0651\u0631\u060C \u062F\u0648\u0633 More info \u0648\u0628\u0639\u062F\u0647\u0627 Run anyway.','No Mac app yet. In Chrome or Edge on your Mac, open Sentrix and click the install icon in the address bar: it works like an app.':'\u0644\u0633\u0647 \u0645\u0641\u064A\u0634 \u062A\u0637\u0628\u064A\u0642 \u0645\u0627\u0643. \u0641\u064A Chrome \u0623\u0648 Edge \u0639\u0644\u0649 \u0627\u0644\u0645\u0627\u0643\u060C \u0627\u0641\u062A\u062D Sentrix \u0648\u062F\u0648\u0633 \u0623\u064A\u0642\u0648\u0646\u0629 \u0627\u0644\u062A\u062B\u0628\u064A\u062A \u0641\u064A \u0634\u0631\u064A\u0637 \u0627\u0644\u0639\u0646\u0648\u0627\u0646: \u0628\u064A\u0634\u062A\u063A\u0644 \u0643\u062A\u0637\u0628\u064A\u0642.','web app':'\u062A\u0637\u0628\u064A\u0642 \u0648\u064A\u0628','Full Sentrix with its own engine inside (x64). Unpack and run the AppImage, or install the deb package.':'\u0633\u0646\u062A\u0631\u064A\u0643\u0633 \u0643\u0627\u0645\u0644 \u0628\u0645\u062D\u0631\u0643\u0647 \u062C\u0648\u0627\u0647 (x64). \u0641\u0643 \u0627\u0644\u0636\u063A\u0637 \u0648\u0634\u063A\u0651\u0644 \u0627\u0644\u0640 AppImage\u060C \u0623\u0648 \u062B\u0628\u0651\u062A \u062D\u0632\u0645\u0629 deb.','Run the installer.':'\u0634\u063A\u0651\u0644 \u0645\u0644\u0641 \u0627\u0644\u062A\u062B\u0628\u064A\u062A.','Follow the steps, then launch Sentrix from the Finish screen.':'\u0627\u062A\u0628\u0639 \u0627\u0644\u062E\u0637\u0648\u0627\u062A\u060C \u0648\u0628\u0639\u062F\u0647\u0627 \u0627\u0641\u062A\u062D Sentrix \u0645\u0646 \u0634\u0627\u0634\u0629 \u0627\u0644\u0646\u0647\u0627\u064A\u0629.','Or install the web app instead: open Sentrix in Chrome or Edge, then click the install icon in the address bar.':'\u0623\u0648 \u062B\u0628\u0651\u062A \u062A\u0637\u0628\u064A\u0642 \u0627\u0644\u0648\u064A\u0628: \u0627\u0641\u062A\u062D Sentrix \u0641\u064A Chrome \u0623\u0648 Edge \u0648\u062F\u0648\u0633 \u0623\u064A\u0642\u0648\u0646\u0629 \u0627\u0644\u062A\u062B\u0628\u064A\u062A \u0641\u064A \u0634\u0631\u064A\u0637 \u0627\u0644\u0639\u0646\u0648\u0627\u0646.','Install Sentrix':'\u062B\u0628\u0651\u062A Sentrix','iPhone and iPad':'\u0622\u064A\u0641\u0648\u0646 \u0648\u0622\u064A\u0628\u0627\u062F','add to Home Screen':'\u0625\u0636\u0627\u0641\u0629 \u0644\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629','There is no App Store app yet. In Safari, it installs like an app:':'\u0644\u0633\u0647 \u0645\u0641\u064A\u0634 \u062A\u0637\u0628\u064A\u0642 \u0639\u0644\u0649 App Store. \u0645\u0646 Safari \u0628\u064A\u062A\u062B\u0628\u062A \u0643\u062A\u0637\u0628\u064A\u0642:','Open Sentrix in Safari.':'\u0627\u0641\u062A\u062D Sentrix \u0641\u064A Safari.','Tap Share, then Add to Home Screen.':'\u062F\u0648\u0633 \u0645\u0634\u0627\u0631\u0643\u0629\u060C \u0648\u0628\u0639\u062F\u0647\u0627 \u0625\u0636\u0627\u0641\u0629 \u0625\u0644\u0649 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629.','Tap Add. Open it from your Home Screen.':'\u062F\u0648\u0633 \u0625\u0636\u0627\u0641\u0629\u060C \u0648\u0627\u0641\u062A\u062D\u0647 \u0645\u0646 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629.','The desktop apps are free and unsigned. There is no App Store app for iPhone yet, so use Add to Home Screen.':'\u062A\u0637\u0628\u064A\u0642\u0627\u062A \u0633\u0637\u062D \u0627\u0644\u0645\u0643\u062A\u0628 \u0645\u062C\u0627\u0646\u064A\u0629 \u0648\u063A\u064A\u0631 \u0645\u0648\u0642\u0651\u0639\u0629. \u0644\u0633\u0647 \u0645\u0641\u064A\u0634 \u062A\u0637\u0628\u064A\u0642 \u0622\u064A\u0641\u0648\u0646 \u0639\u0644\u0649 App Store\u060C \u0641\u0627\u0633\u062A\u062E\u062F\u0645 \u0625\u0636\u0627\u0641\u0629 \u0625\u0644\u0649 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629.','Open the web console':'\u0627\u0641\u062A\u062D \u0643\u0648\u0646\u0633\u0648\u0644 \u0627\u0644\u0648\u064A\u0628','Privacy policy':'\u0633\u064A\u0627\u0633\u0629 \u0627\u0644\u062E\u0635\u0648\u0635\u064A\u0629','Terms of use':'\u0634\u0631\u0648\u0637 \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645','your device':'\u062C\u0647\u0627\u0632\u0643','Language':'\u0627\u0644\u0644\u063A\u0629'};
var WL="en ar es fr de pt it nl sv da no fi pl cs sk hu ro bg el hr sr sl uk ru be lt lv et tr az ka hy he fa ur ps ku hi bn pa gu mr ta te kn ml si ne zh-CN zh-TW ja ko th vi id ms tl my km lo mn kk uz ky tg sw am ha yo ig zu xh af so sn mg ny rw ht ceb haw sm la eo is ga cy mt sq mk bs ca eu gl lb fy yi sd".split(" ");
var RTLS=["ar","he","fa","ur","ps","ku","sd","yi"];
var LANG=localStorage.getItem('sx-lang')==='ar'?'ar':'en';
var TL=localStorage.getItem('sx-tl')||'';
function T(s){return (LANG==='ar'&&AR[s]!==undefined)?AR[s]:s}
function trAll(){document.querySelectorAll('[data-t]').forEach(function(n){var s=n.textContent.trim();if(AR[s]!==undefined)n.textContent=T(s);else if(LANG==='ar'&&/^Download for (.+)$/.test(s)){var m=s.match(/^Download for (.+)$/);n.textContent=AR[s]||s}})}
var sel=document.getElementById('lang');
function nm(c){try{var n=new Intl.DisplayNames([c],{type:'language'}).of(c);return n.charAt(0).toUpperCase()+n.slice(1)}catch(e){return c}}
var opts=['en','ar'].concat(WL.filter(function(c){return c!=='en'&&c!=='ar'}).map(function(c){return [c,nm(c)]}).sort(function(a,b){return a[1].localeCompare(b[1])}).map(function(x){return x[0]}));
var cur=TL||LANG;
opts.forEach(function(c){var o=document.createElement('option');o.value=c;o.textContent=c==='ar'?'\u0639\u0631\u0628\u064A':nm(c);if(c===cur)o.selected=true;sel.append(o)});
sel.onchange=function(){var c=sel.value;if(c==='en'||c==='ar'){localStorage.setItem('sx-lang',c);localStorage.removeItem('sx-tl')}else{localStorage.setItem('sx-lang','en');localStorage.setItem('sx-tl',c)}location.reload()};
if(LANG==='ar'&&!TL){document.documentElement.dir='rtl';document.documentElement.lang='ar';trAll()}
if(TL){document.documentElement.dir=RTLS.indexOf(TL)>=0?'rtl':'ltr';
 var note=document.createElement('div');note.textContent='Machine translation by Google Translate, may contain errors.';note.style.cssText='position:fixed;bottom:8px;inset-inline:8px;z-index:99;padding:6px 10px;border-radius:8px;background:#111;color:#eee;font-size:12px;text-align:center';document.body.append(note);setTimeout(function(){note.remove()},6000);
 var st=document.createElement('style');st.textContent='.goog-te-banner-frame,.skiptranslate iframe,#goog-gt-tt{display:none!important}body{top:0!important}font{background:none!important}';document.head.append(st);
 var host=document.createElement('div');host.id='gt';host.style.display='none';document.body.append(host);
 window.gtInit=function(){new google.translate.TranslateElement({pageLanguage:'en',autoDisplay:false},'gt');var n=0,k=0;var iv=setInterval(function(){var cb=document.querySelector('.goog-te-combo');if(!cb){if(++n>80)clearInterval(iv);return}clearInterval(iv);var go=function(){var c2=document.querySelector('.goog-te-combo');c2.value=TL;c2.dispatchEvent(new Event('change'));setTimeout(function(){if(!/translated-/.test(document.documentElement.className)&&++k<6)go()},1200)};setTimeout(go,600)},100)};
 var sc=document.createElement('script');sc.src='https://translate.google.com/translate_a/element.js?cb=gtInit';sc.async=true;sc.onerror=function(){localStorage.removeItem('sx-tl');document.documentElement.dir='ltr'};document.head.append(sc)}
var ua=navigator.userAgent,os=/android/i.test(ua)?'android':/iphone|ipad|ipod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'ios':/windows/i.test(ua)?'windows':/mac/i.test(ua)?'mac':/linux|cros/i.test(ua)?'linux':'';
var osName={android:'Android',windows:'Windows',mac:'Mac',linux:'Linux',ios:'iPhone'}[os];
var hero=document.getElementById('hero');
if(os==='ios'){hero.setAttribute('href','#ios');document.querySelector('[data-os=ios]').scrollIntoView}else if(osName){var lbl='Download for '+osName;if(LANG==='ar')lbl=AR[lbl]||lbl;hero.textContent=lbl}
if(os==='mac')hero.setAttribute('href','#mac');
var cards=[].slice.call(document.querySelectorAll('[data-os]'));var me=cards.filter(function(c){return c.dataset.os===os})[0];
if(me){me.classList.add('you');var t=document.createElement('span');t.className='tag';t.textContent=T('your device');me.querySelector('h2').append(t);me.parentNode.prepend(me)}
fetch('/dl/versions').then(function(r){return r.json()}).then(function(v){function add(sel,ver){if(!ver)return;document.querySelectorAll(sel).forEach(function(a){var s=document.createElement('span');s.textContent=' v'+ver;a.append(s)})}add('a[href="/dl/windows"],a[href="/dl/linux"],a[href="/dl/linux-deb"]',v.desk);add('a[href="/dl/mac-arm64"],a[href="/dl/mac-x64"]',v.mac);add('a[href="/dl/android"]',v.android)}).catch(function(){});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(function(){});
var ev=null,b=document.getElementById('inst');addEventListener('beforeinstallprompt',function(e){e.preventDefault();ev=e;b.hidden=false});b.onclick=async function(){if(ev){ev.prompt();await ev.userChoice;ev=null;b.hidden=true}};
<\/script><p style="margin:40px 0 8px;text-align:center;font-size:12px;letter-spacing:.12em;opacity:.5;color:inherit">by DATUM</p></body></html>`;
var I18N_JS = "/* Fills the Arabic text for elements carrying data-ar, on a page whose own script already\n   decided the language. Served from 'self', so it needs no hash in the CSP. */\n(function(){try{var d=document.documentElement;if(d.getAttribute('dir')!=='rtl'&&d.getAttribute('lang')!=='ar')return;var els=document.querySelectorAll('[data-ar]');for(var i=0;i<els.length;i++){var v=els[i].getAttribute('data-ar');if(v)els[i].textContent=v;}}catch(e){}})();\n";
var OPEN_JS = "/* Sentrix opening screen - the one screen before the app.\n *\n * Sentrix's own mark on Sentrix's own dark (#06070d), with its own ice-blue and cyan\n * (#80b0d0 / #70e0f0). Nothing shared with any other AETHON program: no wordmark, no\n * button, no overlay from aethon-splash.js.\n *\n * The first painted frame is exactly the Android launch drawable: background #06070d and the\n * mark at 29.6% of the short side, centred, with every decoration still invisible. Motion\n * starts after that, so the native splash hands over with no jump.\n *\n * Three styles, a different one on every open (the user's rule, 2026-11-30):\n *   0 trace - two wires run out of the mark and light up their nodes\n *   1 ring  - nodes fade in around the mark and wire themselves to it\n *   2 scan  - a cyan scan crosses the mark once and leaves its wire behind\n *\n * Self-starting: reads data-mark and data-bg from its own script tag, so the page needs no\n * inline call and any CSP hash list stays valid.\n */\n(function () {\n  var STYLE_KEY = 'sentrix.open.style';\n  var COUNT = 3;\n  var ACCENT = '#70e0f0';\n  var ICE = '#80b0d0';\n\n  /* the mark at 96px wide, inline: on screen in the very first web frame */\n  var THUMB = 'data:image/webp;base64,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';\n\n  function nextStyle() {\n    var last = -1;\n    try {\n      var v = parseInt(localStorage.getItem(STYLE_KEY), 10);\n      if (v >= 0 && v < COUNT) last = v;\n    } catch (e) {}\n    var i = last < 0 ? Math.floor(Math.random() * COUNT) : (last + 1) % COUNT;\n    try { localStorage.setItem(STYLE_KEY, String(i)); } catch (e) {}\n    return i;\n  }\n\n  var cl = function (v, a, b) { return v < a ? a : (v > b ? b : v); };\n  var sg = function (t, a, b) { return cl((t - a) / (b - a), 0, 1); };\n  var eo = function (x) { return 1 - Math.pow(1 - x, 3); };\n  var eio = function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };\n\n  function play(o) {\n    o = o || {};\n    var done = false, root = null, raf = 0, t0 = 0, hard = 0;\n\n    try {\n      var calm = false;\n      try { calm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}\n\n      var startAt = Math.round(performance.now());\n      var idx = (typeof o.style === 'number') ? o.style : nextStyle();\n      var mark = o.mark || '/sentrix-mark.png';\n      var BG = o.bg || '#06070d';\n\n      /* the mark is wide (about 1.45:1), so the short side is its width */\n      var W0 = Math.round(Math.min(innerWidth, innerHeight) * 0.296);\n      var H0 = Math.round(W0 * 311 / 451);\n      var DUR = 1.15;   /* the shared AETHON rhythm: settled .50, fade .70-.90, gone 1.15 */\n\n      /* The opening screen is already in the HTML: #sx-open, the first element of body, carrying the\n         fill and the mark in one isolated root. This script adopts it. It used to build the layer\n         here, which meant that on a slow connection the browser painted the app first and the\n         opening screen arrived as a second request - the app, then a mark on top of it.\n         It also used to give the root translateZ(0) and will-change:opacity, which promotes the\n         root into its own compositor layer and lets the app's content be composited between the\n         root's background and its children: readable text under a mark that is still on top. */\n      root = document.getElementById('sx-open');\n      var inlineFill = null, inlineBox = null, inlineMk = null;\n      if (root) {\n        inlineFill = root.querySelector('.sx-fill');\n        inlineBox = root.querySelector('.sx-box');\n        inlineMk = root.querySelector('.sx-mk');\n      }\n      /* When the layer comes from the HTML, the mark inside it is a plain background image and stays\n         one: no transform, no filter, nothing that promotes it into its own composited layer. A\n         promoted mark can be dropped while the main thread is busy, which shows the cover's fill with\n         no mark on it - a blank dark screen that looks like a broken launch. Only the decorations\n         move in that case. */\n      var staticMark = !!(inlineBox && inlineMk);\n      if (!root) {\n        root = document.createElement('div');\n        root.id = 'sx-open';\n        root.setAttribute('aria-hidden', 'true');\n        root.style.cssText =\n          'position:fixed;inset:0;z-index:2147483000;background:' + BG +\n          ';overflow:hidden;opacity:1;pointer-events:none;isolation:isolate;contain:paint';\n      }\n\n      /* the wires and nodes live in one SVG layer, drawn in viewport coordinates */\n      var NS = 'http://www.w3.org/2000/svg';\n      var svg = document.createElementNS(NS, 'svg');\n      svg.setAttribute('viewBox', '0 0 ' + innerWidth + ' ' + innerHeight);\n      svg.setAttribute('width', innerWidth);\n      svg.setAttribute('height', innerHeight);\n      svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;background:transparent;border-radius:0;overflow:visible;pointer-events:none';\n\n      var cx = innerWidth / 2, cy = innerHeight / 2;\n\n      /* a soft cyan bloom behind the mark, invisible on the first frame */\n      var glow = document.createElement('div');\n      glow.style.cssText =\n        'position:absolute;left:50%;top:50%;width:' + Math.round(W0 * 2.6) + 'px;height:' +\n        Math.round(W0 * 2.6) + 'px;margin:' + Math.round(-W0 * 1.3) + 'px 0 0 ' + Math.round(-W0 * 1.3) +\n        'px;border-radius:50%;background:radial-gradient(circle,rgba(112,224,240,.22),rgba(112,224,240,.06) 45%,transparent 70%);opacity:0';\n\n      var box, mk;\n      if (inlineBox && inlineMk) {\n        box = inlineBox; mk = inlineMk;\n      } else {\n        box = document.createElement('div');\n        box.style.cssText =\n          'position:absolute;left:50%;top:50%;width:' + W0 + 'px;height:' + H0 + 'px;margin:' +\n          (-W0 / 2) + 'px 0 0 ' + (-H0 / 2) + 'px';\n\n        mk = document.createElement('div');\n        mk.style.cssText =\n          'position:absolute;inset:0;background:url(' + THUMB + ') center/contain no-repeat;opacity:1;' +\n          'transform-origin:50% 50%';\n        box.appendChild(mk);\n        root.appendChild(box);\n      }\n\n      root.appendChild(glow);\n      root.appendChild(svg);\n      /* The fade and the hide are a CSS animation on the compositor, not a JS timer: if the main\n         thread is blocked while the shell loads, the loop cannot run and a timer-driven screen stays\n         up. The mark's own motion stays in the loop. 60.9% of 1.15 s is 0.70 s, 78.3% is 0.90 s. */\n      if (!document.getElementById('ae-splash-css')) {\n        var st = document.createElement('style');\n        st.id = 'ae-splash-css';\n        st.textContent = '@keyframes ae-splash-out{0%{opacity:1}100%{opacity:0;visibility:hidden;pointer-events:none}}.sxo-out{animation:ae-splash-out .20s linear forwards}';\n        (document.head || document.documentElement).appendChild(st);\n      }\n      (document.body || document.documentElement).appendChild(root);\n      /* The app must not be able to sit above the opening screen. It is the last element of body when\n         this runs; if the app re-parents or appends after it, put it back at the end. */\n      if (document.body && document.body.lastElementChild !== root) {\n        try { document.body.appendChild(root); } catch (e) {}\n      }\n\n\n      /* Nothing inside the cover may own a compositor layer of its own. A promoted descendant - from\n         will-change, a transform, a filter, a perspective or a 3D transform style - can be dropped\n         while the main thread is busy, and what is left on screen is the cover's flat fill: a dark\n         rectangle with no mark on it, which reads as a broken launch. The fill and the mark are one\n         painted layer inside the cover root; only the root itself may be promoted, so its fade and\n         hide keep running on the compositor during a stall. The motion stays in the loop below. */\n      function unpromote(r) {\n        try {\n          var all = r.querySelectorAll('*');\n          for (var i = 0; i < all.length; i++) {\n            var s = all[i].style;\n            if (!s) continue;\n            s.willChange = 'auto';\n            s.perspective = 'none';\n            s.transformStyle = 'flat';\n            s.backfaceVisibility = 'visible';\n          }\n        } catch (e) {}\n      }\n      unpromote(root);\n      try {\n        var full = new Image();\n        full.onload = function () { try { mk.style.backgroundImage = 'url(' + mark + ')'; } catch (e) {} unpromote(root); };\n        full.src = mark;\n      } catch (e) {}\n\n      /* wire helpers: a line with a dash animation, and a node that lights up */\n      function wire(x1, y1, x2, y2, w, col) {\n        var l = document.createElementNS(NS, 'line');\n        l.setAttribute('x1', x1); l.setAttribute('y1', y1);\n        l.setAttribute('x2', x2); l.setAttribute('y2', y2);\n        l.setAttribute('stroke', col || ACCENT);\n        l.setAttribute('stroke-width', w || 1.6);\n        l.setAttribute('stroke-linecap', 'round');\n        l.setAttribute('opacity', '0');\n        svg.appendChild(l);\n        return l;\n      }\n      function node(x, y, r, col) {\n        var c = document.createElementNS(NS, 'circle');\n        c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r);\n        c.setAttribute('data-r', r);\n        c.setAttribute('fill', 'none');\n        c.setAttribute('stroke', col || ICE);\n        c.setAttribute('stroke-width', 1.6);\n        c.setAttribute('opacity', '0');\n        svg.appendChild(c);\n        return c;\n      }\n\n      var R = Math.round(W0 * 1.15);\n      var A = Math.PI * 0.28, B = Math.PI * 0.72, C = Math.PI * 1.28;\n      var lines = [], nodes = [];\n      if (idx === 0) {\n        /* trace: two wires run out of the mark, left-down and right-down, and light their nodes */\n        lines.push(wire(cx + W0 * 0.42, cy + H0 * 0.10, cx + R, cy + R * 0.62, 1.8));\n        lines.push(wire(cx - W0 * 0.42, cy + H0 * 0.10, cx - R, cy + R * 0.62, 1.8));\n        nodes.push(node(cx + R, cy + R * 0.62, 5.5));\n        nodes.push(node(cx - R, cy + R * 0.62, 5.5));\n      } else if (idx === 1) {\n        /* ring: three nodes fade in around the mark and wire themselves to it */\n        var pts = [[cx + R * Math.cos(A), cy + R * Math.sin(A)],\n                   [cx + R * Math.cos(B), cy + R * Math.sin(B)],\n                   [cx + R * Math.cos(C), cy + R * Math.sin(C)]];\n        for (var i = 0; i < pts.length; i++) {\n          lines.push(wire(cx, cy, pts[i][0], pts[i][1], 1.4));\n          nodes.push(node(pts[i][0], pts[i][1], 6, i === 1 ? ACCENT : ICE));\n        }\n      } else {\n        /* scan: one horizontal wire across the mark, and a second one that trails it */\n        lines.push(wire(cx - W0 * 1.6, cy, cx + W0 * 1.6, cy, 1.8));\n        lines.push(wire(cx - W0 * 1.1, cy - H0 * 0.55, cx + W0 * 1.1, cy - H0 * 0.55, 1.2, ICE));\n        lines.push(wire(cx - W0 * 1.1, cy + H0 * 0.55, cx + W0 * 1.1, cy + H0 * 0.55, 1.2, ICE));\n        nodes.push(node(cx + W0 * 1.6, cy, 5, ACCENT));\n      }\n      for (var k = 0; k < lines.length; k++) {\n        var len = lines[k].getTotalLength ? lines[k].getTotalLength() : 200;\n        lines[k].setAttribute('stroke-dasharray', len + ' ' + len);\n        lines[k].setAttribute('stroke-dashoffset', len);\n      }\n\n      function finish() {\n        if (done) return;\n        done = true;\n        cancelAnimationFrame(raf);\n        clearTimeout(hard);\n        if (poll) { clearInterval(poll); poll = null; }\n        try {\n          root.style.opacity = '0';\n          setTimeout(function () {\n            try { root.remove(); } catch (e) {}\n            if (o.onDone) o.onDone();\n          }, 60);\n        } catch (e) { if (o.onDone) o.onDone(); }\n      }\n\n      /* The overlay hides when the app reports its first paint, not on a timer: a timer that fires\n         before the app has painted leaves the person looking at a black window, and every instrument\n         calls that green.\n         The 2.5 s ceiling is measured from the app's own paint, not from the overlay's start, so a\n         cold launch that takes 3.5 s keeps its mark for 3.5 s. The 8 s backstop is the last resort\n         for a page that never paints at all, and the gate treats a backstop hide as a failure.\n         A floor of 650 ms stops a fast launch from flashing the mark. */\n      var hiding = false, heldStill = false, backstopFired = false, frames = 0, poll = null;\n\n      /* A mark still moving at four seconds looks stuck; a mark that has settled looks patient.\n         Freeze the motion, keep the mark. */\n      function settle() {\n        if (heldStill) return;\n        heldStill = true;\n        cancelAnimationFrame(raf);\n        try {\n          try { mk.style.filter = 'none'; mk.style.transform = 'none'; } catch (e2) {}\n          glow.style.opacity = '0.55';\n          for (var q1 = 0; q1 < lines.length; q1++) lines[q1].setAttribute('opacity', '0');\n          for (var q2 = 0; q2 < nodes.length; q2++) nodes[q2].setAttribute('opacity', '0');\n        } catch (e) {}\n      }\n\n      function hide(fromPaint) {\n        if (hiding || done) return;\n        var t = Math.round(performance.now());\n        if (fromPaint && t - startAt < 650) {\n          setTimeout(function () { hide(true); }, 650 - (t - startAt));\n          return;\n        }\n        hiding = true;\n        if (t - startAt > 2500) settle();\n        try {\n          window.__sentrixOpen = {\n            startAt: startAt,\n            paintedAt: (typeof window.__sentrixPaintedAt === 'number') ? window.__sentrixPaintedAt : null,\n            hiddenAt: t,\n            backstop: backstopFired,\n            frames: frames\n          };\n        } catch (e) {}\n        try { root.classList.add('sxo-out'); } catch (e) {}\n        setTimeout(finish, 220);\n      }\n      window.SentrixOpen = window.SentrixOpen || {};\n      window.SentrixOpen.done = function () { hide(true); };\n      try { window.addEventListener('sentrix:painted', function () { hide(true); }); } catch (e) {}\n      /* No tap-to-dismiss: the opening screen is decoration over a live app, not a gate. A layer\n         that takes the first touch swallows it - the person taps once, nothing happens, and they\n         conclude the app is broken. pointer-events:none above is the fix; this is the reason. */\n\n      var frame = function (now) {\n        if (done) return;\n        if (!t0) t0 = now;\n        var t = (now - t0) / 1000;\n\n        /* The mark stays still. A filter, a 3D transform or a per-frame opacity on the mark promotes\n           it into its own compositor layer, and a promoted node can be dropped while the main thread\n           is busy - which leaves the cover's flat fill on screen and reads as a broken launch.\n           Motion lives in the decorations (glow, wires, nodes) and on the cover root alone. */\n        glow.style.opacity = 0.95 * eo(sg(t, 0.06, 0.45));\n\n        for (var k = 0; k < lines.length; k++) {\n          var d = eo(sg(t, 0.06 + k * 0.05, 0.40 + k * 0.05));\n          var len = lines[k].getTotalLength ? lines[k].getTotalLength() : 200;\n          lines[k].setAttribute('stroke-dashoffset', String(len * (1 - d)));\n          lines[k].setAttribute('opacity', d > 0 ? String(0.85 * (1 - sg(t, 0.50, 0.70))) : '0');\n        }\n        for (var n = 0; n < nodes.length; n++) {\n          var q = sg(t, 0.15 + n * 0.05, 0.35 + n * 0.05);\n          var pulse = 1 + 0.25 * Math.sin(q * Math.PI);\n          nodes[n].setAttribute('opacity', q > 0 ? String(0.95 * (1 - sg(t, 0.50, 0.70))) : '0');\n          var base = Number(nodes[n].getAttribute('data-r') || 5);\n          nodes[n].setAttribute('r', String(base * (q > 0 ? pulse : 1)));\n        }\n\n        if (hiding) return;\n        frames++;\n        raf = requestAnimationFrame(frame);\n      };\n\n      raf = requestAnimationFrame(frame);\n      /* The second path, and the one that does not depend on a frame: the app marks the document when\n         it has painted, and this timer notices even if every frame callback has been starved. */\n      poll = setInterval(function () {\n        try {\n          if (document.documentElement.getAttribute('data-sentrix-painted') === '1') {\n            clearInterval(poll); poll = null; hide(true);\n          }\n        } catch (e) {}\n      }, 100);\n      hard = setTimeout(function () { backstopFired = true; hide(false); }, 8000);   /* last resort: a page that never paints cannot hold the mark at all */\n    } catch (err) {\n      try { if (root && root.parentNode) root.parentNode.removeChild(root); } catch (e) {}\n      if (o.onDone) { try { o.onDone(); } catch (e) {} }\n    }\n  }\n\n  window.SentrixOpen = { play: play, nextStyle: nextStyle };\n\n  /* Auto-start from our own script tag: no inline call, so the page's CSP stays as it is. */\n  try {\n    var cs = document.currentScript;\n    /* The opening screen is inline in the body, and this script sits in the head, so it runs before\n       that element exists. Play on DOMContentLoaded so the script adopts the inline layer instead of\n       building a second one that the inline layer then covers forever. currentScript is only set\n       while this file runs, so it is read here and used later. */\n    var go = function () {\n      try {\n        if (cs && cs.getAttribute('data-mark')) {\n          play({\n            mark: cs.getAttribute('data-mark') || undefined,\n            bg: cs.getAttribute('data-bg') || undefined\n          });\n        }\n        /* The cover comes off on a paint report, and this raises one itself: by DOMContentLoaded the\n           page's own markup is parsed, and two animation frames later it has been drawn. Without this\n           the console page - which never reported anything - left the cover on the 8 s backstop, so\n           the layer went away on a timer instead of on the app being ready. */\n        var raise = function () {\n          var mark = function () {\n            try {\n              if (document.documentElement.getAttribute('data-sentrix-painted') !== '1')\n                document.documentElement.setAttribute('data-sentrix-painted', '1');\n            } catch (e) {}\n          };\n          /* A timer owns this report, not a frame. requestAnimationFrame is starved exactly when the\n             main thread is busy, which is the condition the cover exists to survive: a report that\n             waits for two frames never arrives, and the cover then sits until the 8 s backstop - the\n             one outcome the gate counts as a failure. Frames only make it faster when they flow. */\n          setTimeout(mark, 60);\n          try { requestAnimationFrame(function () { requestAnimationFrame(mark); }); } catch (e) {}\n        };\n        if (document.readyState === 'complete' || document.readyState === 'interactive') raise();\n        else window.addEventListener('load', raise, { once: true });\n      } catch (e) {}\n    };\n    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);\n    else go();\n  } catch (e) {}\n})();\n";
var MARK_B64 = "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";
function pwaResponse(path) {
  if (path === "/privacy")
    return new Response(null, { status: 302, headers: { location: "https://datum-legal.pages.dev/sentrix/privacy", "cache-control": "public, max-age=300" } });
  if (path === "/get" || path === "/app")
    return new Response(GET_PAGE, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  if (path === "/sentrix.apk")
    return new Response(bytes(APK_B64), { status: 200, headers: { "content-type": "application/vnd.android.package-archive", "content-disposition": 'attachment; filename="sentrix.apk"', "cache-control": "no-cache" } });
  if (path === "/sentrix-i18n.js")
    return new Response(I18N_JS, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
  if (path === "/sentrix-open.js")
    return new Response(OPEN_JS, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
  if (path === "/sentrix-mark.png")
    return new Response(bytes(MARK_B64), { status: 200, headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
  if (path === "/manifest.webmanifest")
    return new Response(JSON.stringify(MANIFEST), { status: 200, headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } });
  if (path === "/sw.js")
    return new Response(SW, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "service-worker-allowed": "/" } });
  const key = { "/icon-192.png": "icon-192", "/icon-512.png": "icon-512", "/icon-maskable.png": "icon-maskable", "/apple-touch-icon.png": "icon-180" }[path];
  if (key)
    return new Response(bytes(ICONS[key]), { status: 200, headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
  return null;
}
__name(pwaResponse, "pwaResponse");
__name2(pwaResponse, "pwaResponse");
var REPO = "aethongroup/aethon-desktop";
var CACHE_KEY = "https://sentrix-dl.edge-cache/v3/releases";
async function latestReleases(env) {
  const cache = caches.default;
  const hit = await cache.match(CACHE_KEY);
  if (hit)
    return hit.json();
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=40`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "sentrix-dl-redirect", ...env && env.GH_TOKEN ? { authorization: "Bearer " + env.GH_TOKEN } : {} },
    signal: AbortSignal.timeout(8e3)
  });
  if (!res.ok)
    throw new Error("release feed answered " + res.status);
  const list = (await res.json()).filter((r) => !r.draft && !r.prerelease);
  const pick = /* @__PURE__ */ __name2((prefix) => list.find((r) => String(r.tag_name || "").startsWith(prefix)) || null, "pick");
  const slim = /* @__PURE__ */ __name2((r) => r && { tag: r.tag_name, url: r.html_url, assets: r.assets.map((a) => ({ name: a.name, url: "https://aethon-dl.aethongroup.workers.dev/gh/" + REPO + "/" + encodeURIComponent(r.tag_name) + "/" + a.name.split("/").map(encodeURIComponent).join("/") })) }, "slim");
  const gh = { accept: "application/vnd.github+json", "user-agent": "sentrix-dl-redirect", ...env && env.GH_TOKEN ? { authorization: "Bearer " + env.GH_TOKEN } : {} };
  const byPrefix = /* @__PURE__ */ __name2(async (prefix) => {
    try {
      const rr = await fetch(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/${prefix}`, { headers: gh, signal: AbortSignal.timeout(8e3) });
      if (!rr.ok)
        return pick(prefix);
      const num = /* @__PURE__ */ __name2((t) => (String(t).slice(prefix.length).match(/\d+/g) || []).map(Number), "num");
      const tags = (await rr.json()).map((x) => String(x.ref).replace("refs/tags/", "")).filter((t) => /^\d+\.\d+\.\d+$/.test(t.slice(prefix.length)));
      tags.sort((a, b) => {
        const x = num(a), y = num(b);
        for (let i = 0; i < 3; i++) {
          if (x[i] !== y[i]) return y[i] - x[i];
        }
        return 0;
      });
      for (const t of tags) {
        const r1 = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${t}`, { headers: gh, signal: AbortSignal.timeout(8e3) });
        if (!r1.ok)
          continue;
        const rel = await r1.json();
        if (!rel.draft && !rel.prerelease)
          return rel;
      }
      return pick(prefix);
    } catch (e) {
      return pick(prefix);
    }
  }, "byPrefix");
  const out = { desk: slim(await byPrefix("sentrix-v")), android: slim(await byPrefix("sentrix-android-v")), mac: slim(await byPrefix("sentrix-mac-v")) };
  await cache.put(CACHE_KEY, new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "cache-control": "public, max-age=600" } }));
  return out;
}
__name(latestReleases, "latestReleases");
__name2(latestReleases, "latestReleases");
function detectOs(ua) {
  ua = String(ua || "");
  if (/android/i.test(ua))
    return "android";
  if (/iphone|ipad|ipod/i.test(ua))
    return "ios";
  if (/windows/i.test(ua))
    return "windows";
  if (/macintosh|mac os/i.test(ua))
    return "mac";
  if (/linux|cros/i.test(ua))
    return "linux";
  return "";
}
__name(detectOs, "detectOs");
__name2(detectOs, "detectOs");
async function dlResponse(path, request, env) {
  const q = new URL(request.url).search || "";
  if (path !== "/dl" && !path.startsWith("/dl/") && path !== "/sentrix.apk")
    return null;
  const fallback = new Response(null, { status: 302, headers: { location: "/get" } });
  if (path === "/dl/versions") {
    try {
      const r = await latestReleases(env);
      const v = /* @__PURE__ */ __name((x) => x ? String(x.tag).replace(/^.*-v/, "") : null, "v");
      return new Response(JSON.stringify({ desk: v(r.desk), mac: v(r.mac), android: v(r.android) }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });
    } catch (e) {
      return new Response("{}", { headers: { "content-type": "application/json" } });
    }
  }
  let os = path === "/sentrix.apk" ? "android" : path === "/dl" ? "" : path.slice(4).toLowerCase();
  if (!os)
    os = detectOs(request.headers.get("user-agent"));
  if (!os || os === "ios" || os === "mac")
    return fallback;
  try {
    const rel = await latestReleases(env);
    let asset = null, release = null;
    if (os === "android") {
      release = rel.android;
      asset = release && release.assets.find((a) => /\.apk$/i.test(a.name));
      if (!asset)
        return path === "/sentrix.apk" ? null : new Response(null, { status: 302, headers: { location: "/sentrix.apk" } });
    } else {
      release = os.startsWith("mac-") ? rel.mac : rel.desk;
      const want = { windows: /^Sentrix-Setup.*\.exe$/i, linux: /Sentrix-Linux.*\.AppImage$/i, "linux-deb": /\.deb$/i, "mac-arm64": /arm64\.dmg$/i, "mac-x64": /x64\.dmg$/i }[os];
      if (!want)
        return fallback;
      asset = release && release.assets.find((a) => want.test(a.name));
      if (!asset && release && os !== "mac")
        return new Response(null, { status: 302, headers: { location: release.url + q } });
    }
    if (!asset)
      return fallback;
    return new Response(null, { status: 302, headers: { location: asset.url + q, "cache-control": "public, max-age=300" } });
  } catch (e) {
    return path === "/sentrix.apk" ? null : fallback;
  }
}
__name(dlResponse, "dlResponse");
__name2(dlResponse, "dlResponse");
function mailReady(env) {
  return !!(env.RESEND_API_KEY && env.MAIL_FROM && String(env.MAIL_DOMAIN_VERIFIED) === "1");
}
__name(mailReady, "mailReady");
__name2(mailReady, "mailReady");
async function sendVerification(env, user, code, fetchImpl = fetch) {
  if (!mailReady(env))
    return { sent: false, reason: "email sending is not set up yet" };
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [user.email], subject: "Your Sentrix verification code", text: "Your Sentrix code is " + code + ". It lets you turn on sending nodes in your workspace." })
  });
  return { sent: res.ok, reason: res.ok ? void 0 : "mail service answered " + res.status };
}
__name(sendVerification, "sendVerification");
__name2(sendVerification, "sendVerification");
var ROLES = ["admin", "editor", "viewer"];
var TTL = 12 * 3600 * 1e3;
var MAX_FAILS = 5;
var LOCK_MS = 15 * 60 * 1e3;
var enc = new TextEncoder();
var err = /* @__PURE__ */ __name2((status, message, details) => Object.assign(new Error(message), { status, ...details ? { details } : {} }), "err");
var hex = /* @__PURE__ */ __name2((u8) => [...u8].map((b) => b.toString(16).padStart(2, "0")).join(""), "hex");
var unhex = /* @__PURE__ */ __name2((h) => new Uint8Array((h.match(/.{2}/g) || []).map((x) => parseInt(x, 16))), "unhex");
var b64u = /* @__PURE__ */ __name2((u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64u");
var unb64u = /* @__PURE__ */ __name2((t) => Uint8Array.from(atob(String(t).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), "unb64u");
var rid = /* @__PURE__ */ __name2((n = 6) => hex(crypto.getRandomValues(new Uint8Array(n))), "rid");
var same = /* @__PURE__ */ __name2((a, b) => {
  a = String(a);
  b = String(b);
  if (a.length !== b.length)
    return false;
  let r = 0;
  for (let i = 0; i < a.length; i++)
    r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}, "same");
var secretKey = /* @__PURE__ */ __name2((env) => env.SENTRIX_ENC_KEY || "", "secretKey");
async function derive(env, purpose) {
  const k = secretKey(env);
  if (!k)
    throw err(503, "accounts are not set up on this engine (no SENTRIX_ENC_KEY secret)");
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("sentrix:" + purpose + ":" + k)));
}
__name(derive, "derive");
__name2(derive, "derive");
async function pbkdf2(password, saltHex) {
  const key = await crypto.subtle.importKey("raw", enc.encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(saltHex), iterations: 1e5 }, key, 256)));
}
__name(pbkdf2, "pbkdf2");
__name2(pbkdf2, "pbkdf2");
async function hmac(env, text) {
  const key = await crypto.subtle.importKey("raw", await derive(env, "session"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text))));
}
__name(hmac, "hmac");
__name2(hmac, "hmac");
function validate({ name, email, password, role }, partial = false) {
  const bad2 = [];
  if (!partial || name !== void 0) {
    if (!name || !String(name).trim() || String(name).length > 80)
      bad2.push("name is required (max 80 characters)");
  }
  if (!partial || email !== void 0) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "")))
      bad2.push("a valid email is required");
  }
  if (!partial || password !== void 0) {
    if (typeof password !== "string" || password.length < 8 || password.length > 200)
      bad2.push("password must be 8 to 200 characters");
  }
  if (!partial || role !== void 0) {
    if (!ROLES.includes(role))
      bad2.push("role must be one of " + ROLES.join(", "));
  }
  if (bad2.length)
    throw err(400, "invalid user", bad2);
}
__name(validate, "validate");
__name2(validate, "validate");
var pub = /* @__PURE__ */ __name2((u, role) => ({ id: u.id, name: u.name, email: u.email, role, disabled: !!u.disabled, verified: u.verified === void 0 ? true : !!u.verified, createdAt: u.created_at }), "pub");
async function userCount(env) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();
  return Number(r && r.n) || 0;
}
__name(userCount, "userCount");
__name2(userCount, "userCount");
async function byEmail(env, email) {
  return env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(String(email).trim().toLowerCase()).first();
}
__name(byEmail, "byEmail");
__name2(byEmail, "byEmail");
async function byId(env, id) {
  return env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
}
__name(byId, "byId");
__name2(byId, "byId");
async function membershipsOf(env, id) {
  const r = await env.DB.prepare("SELECT ws_id, role FROM members WHERE user_id = ?").bind(id).all();
  return r.results || [];
}
__name(membershipsOf, "membershipsOf");
__name2(membershipsOf, "membershipsOf");
async function login(env, email, password) {
  const key = String(email || "").trim().toLowerCase();
  const f = await env.DB.prepare("SELECT n, at FROM fails WHERE email = ?").bind(key).first();
  const now = Date.now();
  if (f && f.n >= MAX_FAILS && now - f.at < LOCK_MS)
    throw err(429, "too many failed logins, try again in 15 minutes");
  const u = await byEmail(env, key);
  const ok = u ? same(await pbkdf2(password || "", u.salt), u.hash) : (await pbkdf2(password || "", "00".repeat(16)), false);
  if (!ok || u.disabled) {
    const n = (f && now - f.at < LOCK_MS ? f.n : 0) + 1;
    await env.DB.prepare("INSERT INTO fails (email, n, at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET n = excluded.n, at = excluded.at").bind(key, n, now).run();
    throw err(401, "wrong email or password");
  }
  await env.DB.prepare("DELETE FROM fails WHERE email = ?").bind(key).run();
  return { token: await sign(env, u), expiresAt: new Date(now + TTL).toISOString() };
}
__name(login, "login");
__name2(login, "login");
async function sign(env, u) {
  const p = b64u(enc.encode(JSON.stringify({ u: u.id, tv: u.tv, exp: Date.now() + TTL })));
  return p + "." + await hmac(env, p);
}
__name(sign, "sign");
__name2(sign, "sign");
async function verifyToken(env, token2) {
  const [p, sig] = String(token2 || "").split(".");
  if (!p || !sig || !secretKey(env))
    return null;
  if (!same(sig, await hmac(env, p)))
    return null;
  let d;
  try {
    d = JSON.parse(new TextDecoder().decode(unb64u(p)));
  } catch {
    return null;
  }
  if (!d || d.exp < Date.now())
    return null;
  const u = await byId(env, d.u);
  return u && !u.disabled && u.tv === d.tv ? u : null;
}
__name(verifyToken, "verifyToken");
__name2(verifyToken, "verifyToken");
async function listWorkspaces(env, readDoc2) {
  const { value } = await readDoc2(env, "workspaces");
  const extra = value && Array.isArray(value.list) ? value.list : [];
  return [{ id: "main", name: "Main", createdAt: null }, ...extra];
}
__name(listWorkspaces, "listWorkspaces");
__name2(listWorkspaces, "listWorkspaces");
async function createWorkspace(env, readDoc2, writeDoc2, name) {
  const n = String(name || "").trim();
  if (!n || n.length > 60)
    throw err(400, "workspace name is required (max 60 characters)");
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, "workspaces");
    const list = cur.value && Array.isArray(cur.value.list) ? cur.value.list : [];
    const w = { id: rid(6), name: n, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
    if (await writeDoc2(env, "workspaces", { list: [...list, w] }, cur.rev))
      return w;
  }
  throw err(409, "try again");
}
__name(createWorkspace, "createWorkspace");
__name2(createWorkspace, "createWorkspace");
async function deleteWorkspace(env, readDoc2, writeDoc2, id) {
  if (id === "main")
    throw err(400, "the main workspace cannot be deleted");
  const cur = await readDoc2(env, "workspaces");
  const list = cur.value && Array.isArray(cur.value.list) ? cur.value.list : [];
  if (!list.some((w) => w.id === id))
    throw err(404, "workspace not found");
  await writeDoc2(env, "workspaces", { list: list.filter((w) => w.id !== id) }, cur.rev);
  await env.DB.prepare("DELETE FROM docs WHERE key LIKE ?").bind("ws:" + id + ":%").run();
  await env.DB.prepare("DELETE FROM members WHERE ws_id = ?").bind(id).run();
}
__name(deleteWorkspace, "deleteWorkspace");
__name2(deleteWorkspace, "deleteWorkspace");
async function usersIn(env, ws) {
  const r = await env.DB.prepare("SELECT u.*, m.role AS role FROM users u JOIN members m ON m.user_id = u.id WHERE m.ws_id = ? ORDER BY u.created_at").bind(ws).all();
  return (r.results || []).map((u) => pub(u, u.role));
}
__name(usersIn, "usersIn");
__name2(usersIn, "usersIn");
async function addUser(env, ws, body) {
  validate({ ...body, password: body.password === void 0 ? "x".repeat(8) : body.password });
  const email = String(body.email).trim().toLowerCase();
  let u = await byEmail(env, email);
  if (!u) {
    if (!body.password)
      throw err(400, "a password is required for a new user");
    const salt = rid(16);
    u = { id: rid(6), email, name: String(body.name).trim(), salt, hash: await pbkdf2(body.password, salt), tv: 1, disabled: 0, created_at: (/* @__PURE__ */ new Date()).toISOString() };
    await env.DB.prepare("INSERT INTO users (id, email, name, salt, hash, tv, disabled, created_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?)").bind(u.id, u.email, u.name, u.salt, u.hash, u.created_at).run();
  } else if ((await membershipsOf(env, u.id)).some((m) => m.ws_id === ws))
    throw err(409, "this user is already in this workspace");
  await env.DB.prepare("INSERT INTO members (user_id, ws_id, role) VALUES (?, ?, ?)").bind(u.id, ws, body.role).run();
  return pub(u, body.role);
}
__name(addUser, "addUser");
__name2(addUser, "addUser");
async function updateUser(env, ws, id, body) {
  const u = await byId(env, id);
  const m = u && (await membershipsOf(env, id)).find((x) => x.ws_id === ws);
  if (!u || !m)
    throw err(404, "user not found");
  validate(body, true);
  let tvUp = false;
  const changed = [];
  if (body.role !== void 0 && body.role !== m.role) {
    if (m.role === "admin" && (await usersIn(env, ws)).filter((x) => x.role === "admin" && !x.disabled).length <= 1)
      throw err(409, "there must be at least one active admin");
    await env.DB.prepare("UPDATE members SET role = ? WHERE user_id = ? AND ws_id = ?").bind(body.role, id, ws).run();
    tvUp = true;
    changed.push("role");
  }
  if (body.disabled !== void 0 && !!body.disabled !== !!u.disabled) {
    await env.DB.prepare("UPDATE users SET disabled = ? WHERE id = ?").bind(body.disabled ? 1 : 0, id).run();
    tvUp = true;
    changed.push("disabled");
  }
  if (body.name !== void 0) {
    await env.DB.prepare("UPDATE users SET name = ? WHERE id = ?").bind(String(body.name).trim(), id).run();
    changed.push("name");
  }
  if (body.email !== void 0) {
    const e = String(body.email).trim().toLowerCase();
    const o = await byEmail(env, e);
    if (o && o.id !== id)
      throw err(409, "a user with this email already exists");
    await env.DB.prepare("UPDATE users SET email = ? WHERE id = ?").bind(e, id).run();
    changed.push("email");
  }
  if (body.password !== void 0) {
    const salt = rid(16);
    await env.DB.prepare("UPDATE users SET salt = ?, hash = ? WHERE id = ?").bind(salt, await pbkdf2(body.password, salt), id).run();
    tvUp = true;
    changed.push("password");
  }
  if (tvUp)
    await env.DB.prepare("UPDATE users SET tv = tv + 1 WHERE id = ?").bind(id).run();
  return { user: pub(await byId(env, id), body.role || m.role), changed };
}
__name(updateUser, "updateUser");
__name2(updateUser, "updateUser");
async function removeUser(env, ws, id) {
  const u = await byId(env, id);
  const ms = u ? await membershipsOf(env, id) : [];
  const m = ms.find((x) => x.ws_id === ws);
  if (!u || !m)
    throw err(404, "user not found");
  if (m.role === "admin" && (await usersIn(env, ws)).filter((x) => x.role === "admin" && !x.disabled).length <= 1)
    throw err(409, "there must be at least one active admin");
  await env.DB.prepare("DELETE FROM members WHERE user_id = ? AND ws_id = ?").bind(id, ws).run();
  if (ms.length <= 1)
    await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
  return pub(u, m.role);
}
__name(removeUser, "removeUser");
__name2(removeUser, "removeUser");
async function changeOwnPassword(env, u, current, password) {
  validate({ password }, true);
  if (!same(await pbkdf2(current || "", u.salt), u.hash))
    throw err(403, "current password is wrong");
  const salt = rid(16);
  await env.DB.prepare("UPDATE users SET salt = ?, hash = ?, tv = tv + 1 WHERE id = ?").bind(salt, await pbkdf2(password, salt), u.id).run();
  return sign(env, { ...u, tv: u.tv + 1 });
}
__name(changeOwnPassword, "changeOwnPassword");
__name2(changeOwnPassword, "changeOwnPassword");
async function aesKey(env) {
  return crypto.subtle.importKey("raw", await derive(env, "secrets"), "AES-GCM", false, ["encrypt", "decrypt"]);
}
__name(aesKey, "aesKey");
__name2(aesKey, "aesKey");
async function loadSecrets(env, readDoc2, ws) {
  const { value } = await readDoc2(env, ws === "main" ? "secrets" : "ws:" + ws + ":secrets");
  const out = {};
  if (!value || !secretKey(env))
    return out;
  const key = await aesKey(env);
  for (const [name, v] of Object.entries(value)) {
    try {
      out[name] = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(v.iv) }, key, unb64u(v.ct)));
    } catch {
    }
  }
  return out;
}
__name(loadSecrets, "loadSecrets");
__name2(loadSecrets, "loadSecrets");
async function secretNames(env, readDoc2, ws) {
  const { value } = await readDoc2(env, ws === "main" ? "secrets" : "ws:" + ws + ":secrets");
  return Object.keys(value || {}).sort();
}
__name(secretNames, "secretNames");
__name2(secretNames, "secretNames");
async function putSecret(env, readDoc2, writeDoc2, ws, name, plain) {
  if (!/^[A-Z][A-Z0-9_]{0,63}$/.test(name))
    throw err(400, "secret names are UPPER_CASE letters, digits and underscores");
  if (typeof plain !== "string" || !plain || plain.length > 8e3)
    throw err(400, "the secret value is required (max 8000 characters)");
  const key = await aesKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain)));
  const dkey = ws === "main" ? "secrets" : "ws:" + ws + ":secrets";
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, dkey);
    if (await writeDoc2(env, dkey, { ...cur.value || {}, [name]: { iv: b64u(iv), ct: b64u(ct) } }, cur.rev))
      return;
  }
  throw err(409, "try again");
}
__name(putSecret, "putSecret");
__name2(putSecret, "putSecret");
async function removeSecret(env, readDoc2, writeDoc2, ws, name) {
  const dkey = ws === "main" ? "secrets" : "ws:" + ws + ":secrets";
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, dkey);
    if (!cur.value || !(name in cur.value))
      throw err(404, "no such secret");
    const next = { ...cur.value };
    delete next[name];
    if (await writeDoc2(env, dkey, next, cur.rev))
      return;
  }
  throw err(409, "try again");
}
__name(removeSecret, "removeSecret");
__name2(removeSecret, "removeSecret");
var allowed = /* @__PURE__ */ __name2((role, method, seg) => {
  if (seg[0] === "users" || seg[0] === "secrets")
    return role === "admin";
  if (seg[0] === "runs" && method === "DELETE")
    return role === "admin";
  if (method === "GET" || method === "HEAD")
    return true;
  return role === "admin" || role === "editor";
}, "allowed");
var SETTINGS_DEFAULT = { signupOpen: false, maxUsers: 100 };
async function getSettings(env, readDoc2) {
  const { value } = await readDoc2(env, "settings");
  return { ...SETTINGS_DEFAULT, ...value || {} };
}
__name(getSettings, "getSettings");
__name2(getSettings, "getSettings");
async function putSettings(env, readDoc2, writeDoc2, patch) {
  const next = { ...await getSettings(env, readDoc2) };
  if (patch.signupOpen !== void 0)
    next.signupOpen = !!patch.signupOpen;
  if (patch.maxUsers !== void 0) {
    const n = Number(patch.maxUsers);
    if (!(n >= 1 && n <= 1e5))
      throw err(400, "maxUsers must be 1 to 100000");
    next.maxUsers = Math.floor(n);
  }
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc2(env, "settings");
    if (await writeDoc2(env, "settings", next, cur.rev))
      return next;
  }
  throw err(409, "try again");
}
__name(putSettings, "putSettings");
__name2(putSettings, "putSettings");
var code6 = /* @__PURE__ */ __name2(() => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0"), "code6");
async function signup(env, readDoc2, writeDoc2, body, ip) {
  const st = await getSettings(env, readDoc2);
  if (!st.signupOpen)
    throw err(403, "sign-up is closed");
  validate({ name: body.name, email: body.email, password: body.password, role: "admin" });
  const now = Date.now(), rk = "signup:" + String(ip || "unknown");
  const f = await env.DB.prepare("SELECT n, at FROM fails WHERE email = ?").bind(rk).first();
  if (f && f.n >= 5 && now - f.at < 36e5)
    throw err(429, "too many sign-ups from this network, try again later");
  if (await userCount(env) >= st.maxUsers)
    throw err(503, "sign-ups are full right now");
  const email = String(body.email).trim().toLowerCase();
  if (await byEmail(env, email))
    throw err(409, "an account with this email already exists, log in instead");
  await env.DB.prepare("INSERT INTO fails (email, n, at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET n = CASE WHEN ? - at < 3600000 THEN n + 1 ELSE 1 END, at = ?").bind(rk, 1, now, now, now).run();
  const salt = rid(16), id = rid(6), vc = code6();
  const u = { id, email, name: String(body.name).trim(), salt, hash: await pbkdf2(body.password, salt), tv: 1, disabled: 0, verified: 0, ver_code: vc, created_at: (/* @__PURE__ */ new Date()).toISOString() };
  await env.DB.prepare("INSERT INTO users (id, email, name, salt, hash, tv, disabled, created_at, verified, ver_code) VALUES (?, ?, ?, ?, ?, 1, 0, ?, 0, ?)").bind(u.id, u.email, u.name, u.salt, u.hash, u.created_at, vc).run();
  let w = null;
  for (let i = 0; i < 3 && !w; i++) {
    const cur = await readDoc2(env, "workspaces");
    const list = cur.value && Array.isArray(cur.value.list) ? cur.value.list : [];
    const cand = { id: rid(6), name: u.name.slice(0, 40) + " workspace", createdAt: u.created_at, public: true, owner: u.id };
    if (await writeDoc2(env, "workspaces", { list: [...list, cand] }, cur.rev))
      w = cand;
  }
  if (!w)
    throw err(409, "try again");
  await env.DB.prepare("INSERT INTO members (user_id, ws_id, role) VALUES (?, ?, ?)").bind(u.id, w.id, "editor").run();
  return { user: u, workspace: w, token: await sign(env, u), expiresAt: new Date(now + TTL).toISOString() };
}
__name(signup, "signup");
__name2(signup, "signup");
async function verifyEmail(env, u, code) {
  if (u.verified)
    return true;
  if (!u.ver_code || !same(String(code || "").trim(), u.ver_code))
    throw err(400, "wrong code");
  await env.DB.prepare("UPDATE users SET verified = 1, ver_code = NULL WHERE id = ?").bind(u.id).run();
  return true;
}
__name(verifyEmail, "verifyEmail");
__name2(verifyEmail, "verifyEmail");
async function setVerified(env, id, v) {
  await env.DB.prepare("UPDATE users SET verified = ? WHERE id = ?").bind(v ? 1 : 0, id).run();
}
__name(setVerified, "setVerified");
__name2(setVerified, "setVerified");
async function restricted(env, w) {
  if (!w || !w.public)
    return false;
  const u = w.owner ? await byId(env, w.owner) : null;
  return !(u && u.verified);
}
__name(restricted, "restricted");
__name2(restricted, "restricted");
var LIMITS = { workflows: 20, active: 3, runsPerMonth: 500 };
var SENDING = ["discord.webhook", "teams.webhook", "telegram.send", "whatsapp.cloud", "twilio.sms", "sendgrid.email", "resend.email", "ntfy.push", "gmail.send", "slack.webhook", "email.smtp"];
var mac = hmac;
async function loginExternal(env, readDoc2, writeDoc2, idn) {
  if (!idn.email || !idn.verified)
    throw err(403, "the provider did not confirm your email, so we cannot sign you in");
  const email = String(idn.email).trim().toLowerCase();
  let u = await byEmail(env, email);
  if (u) {
    if (u.disabled)
      throw err(403, "this account is turned off");
    if (!u.verified)
      await setVerified(env, u.id, true);
    return { token: await sign(env, u), expiresAt: new Date(Date.now() + TTL).toISOString() };
  }
  if (!(await getSettings(env, readDoc2)).signupOpen)
    throw err(403, "there is no account for " + email + " and sign-up is closed. Ask the owner to add you.");
  const r = await signup(env, readDoc2, writeDoc2, { name: idn.name || email.split("@")[0], email, password: rid(18) + "Aa1" }, "oauth");
  await setVerified(env, r.user.id, true);
  return { token: r.token, expiresAt: r.expiresAt };
}
__name(loginExternal, "loginExternal");
__name2(loginExternal, "loginExternal");
async function encText(env, plain) {
  const key = await aesKey(env), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain)));
  return b64u(iv) + "." + b64u(ct);
}
__name(encText, "encText");
__name2(encText, "encText");
async function decText(env, packed) {
  const [iv, ct] = String(packed).split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv) }, await aesKey(env), unb64u(ct)));
}
__name(decText, "decText");
__name2(decText, "decText");
async function loginOrg(env, idn, cfg) {
  if (!idn.email || !idn.verified)
    throw err(403, "the provider did not confirm your email");
  const email = String(idn.email).trim().toLowerCase();
  if (!cfg.domains.includes(email.split("@")[1]))
    throw err(403, "this email is not on the company domain list");
  let u = await byEmail(env, email);
  if (u && u.disabled)
    throw err(403, "this account is turned off");
  if (!u) {
    const salt = rid(16);
    u = { id: rid(6), email, name: String(idn.name || email.split("@")[0]).slice(0, 80), salt, hash: await pbkdf2(rid(18) + "Aa1", salt), tv: 1, disabled: 0, verified: 1, created_at: (/* @__PURE__ */ new Date()).toISOString() };
    await env.DB.prepare("INSERT INTO users (id, email, name, salt, hash, tv, disabled, created_at, verified) VALUES (?, ?, ?, ?, ?, 1, 0, ?, 1)").bind(u.id, u.email, u.name, u.salt, u.hash, u.created_at).run();
  } else if (!u.verified)
    await setVerified(env, u.id, true);
  const has = await env.DB.prepare("SELECT 1 AS x FROM members WHERE user_id = ? AND ws_id = ?").bind(u.id, cfg.wid).first();
  if (!has)
    await env.DB.prepare("INSERT INTO members (user_id, ws_id, role) VALUES (?, ?, ?)").bind(u.id, cfg.wid, cfg.role).run();
  return { token: await sign(env, u), expiresAt: new Date(Date.now() + TTL).toISOString() };
}
__name(loginOrg, "loginOrg");
__name2(loginOrg, "loginOrg");
var NAME = /^[A-Za-z0-9_-]{1,40}$/;
var MAX_RECORD = 16 * 1024;
var MAX_ROWS = 5e3;
var bad = /* @__PURE__ */ __name2((m, status = 400) => Object.assign(new Error(m), { status }), "bad");
var D1Records = /* @__PURE__ */ __name2(class {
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
var enc2 = new TextEncoder();
var b64u2 = /* @__PURE__ */ __name2((u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64u2");
var rnd = /* @__PURE__ */ __name2((n) => b64u2(crypto.getRandomValues(new Uint8Array(n))), "rnd");
var fromB64u = /* @__PURE__ */ __name2((s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), "fromB64u");
var fail = /* @__PURE__ */ __name2((status, message) => Object.assign(new Error(message), { status }), "fail");
var trim = /* @__PURE__ */ __name2((s) => String(s).replace(/\/+$/, ""), "trim");
var COOKIE = "sx_oauth";
function providers(env) {
  const p = {};
  if (env.SENTRIX_GOOGLE_CLIENT_ID && env.SENTRIX_GOOGLE_CLIENT_SECRET)
    p.google = { label: "Google", issuer: "https://accounts.google.com", id: env.SENTRIX_GOOGLE_CLIENT_ID, secret: env.SENTRIX_GOOGLE_CLIENT_SECRET };
  if (env.SENTRIX_GITHUB_CLIENT_ID && env.SENTRIX_GITHUB_CLIENT_SECRET)
    p.github = { label: "GitHub", kind: "github", id: env.SENTRIX_GITHUB_CLIENT_ID, secret: env.SENTRIX_GITHUB_CLIENT_SECRET };
  if (env.SENTRIX_OIDC_ISSUER && env.SENTRIX_OIDC_CLIENT_ID && env.SENTRIX_OIDC_CLIENT_SECRET)
    p.sso = { label: env.SENTRIX_OIDC_NAME || "Company SSO", issuer: env.SENTRIX_OIDC_ISSUER, id: env.SENTRIX_OIDC_CLIENT_ID, secret: env.SENTRIX_OIDC_CLIENT_SECRET };
  return p;
}
__name(providers, "providers");
__name2(providers, "providers");
var listProviders = /* @__PURE__ */ __name2((env) => Object.entries(providers(env)).map(([id, c]) => ({ id, label: c.label })), "listProviders");
async function postForm(url, params) {
  const r = await fetch(url, { redirect: "manual", method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: new URLSearchParams(params).toString() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error)
    throw fail(502, "provider error: " + (j.error_description || j.error || r.status));
  return j;
}
__name(postForm, "postForm");
__name2(postForm, "postForm");
async function getJson(url, headers) {
  const r = await fetch(url, { redirect: "manual", headers: { accept: "application/json", "user-agent": "sentrix", ...headers } });
  if (!r.ok)
    throw fail(502, "provider error: " + r.status);
  return r.json();
}
__name(getJson, "getJson");
__name2(getJson, "getJson");
async function discover(c) {
  const d = await getJson(trim(c.issuer) + "/.well-known/openid-configuration");
  if (trim(d.issuer) !== trim(c.issuer))
    throw fail(502, "the OpenID issuer does not match its own configuration");
  for (const k of ["authorization_endpoint", "token_endpoint"])
    if (!/^https:\/\//.test(d[k] || ""))
      throw fail(502, "the provider endpoints must use https");
  return d;
}
__name(discover, "discover");
__name2(discover, "discover");
var sha256b64u = /* @__PURE__ */ __name2(async (s) => b64u2(new Uint8Array(await crypto.subtle.digest("SHA-256", enc2.encode(s)))), "sha256b64u");
async function start(env, id, base, org = null) {
  const c = org || providers(env)[id];
  if (!c)
    throw fail(404, "unknown provider");
  const cid = org ? "org:" + org.wid : id, path = org ? "org" : id;
  const state = rnd(16), nonce = rnd(16), verifier = rnd(32);
  const redirect_uri = base + "/auth/" + path + "/callback";
  let u;
  if (c.kind === "github") {
    u = new URL("https://github.com/login/oauth/authorize");
    u.search = new URLSearchParams({ client_id: c.id, redirect_uri, scope: "read:user user:email", state }).toString();
  } else {
    u = new URL((await discover(c)).authorization_endpoint);
    u.search = new URLSearchParams({ response_type: "code", client_id: c.id, redirect_uri, scope: "openid email profile", state, nonce, code_challenge: await sha256b64u(verifier), code_challenge_method: "S256" }).toString();
  }
  const body = b64u2(enc2.encode(JSON.stringify({ id: cid, state, nonce, verifier, exp: Date.now() + 6e5 })));
  const cookie = COOKIE + "=" + body + "." + await mac(env, "oauth:" + body) + "; Path=/auth; Max-Age=600; HttpOnly; Secure; SameSite=Lax";
  return { location: u.toString(), cookie };
}
__name(start, "start");
__name2(start, "start");
async function finish(env, id, query, cookieHeader, base, orgLookup = null) {
  const m = new RegExp("(?:^|; )" + COOKIE + "=([^;]+)").exec(cookieHeader || "");
  const [body, sig] = m ? m[1].split(".") : [];
  if (!body || !sig || sig !== await mac(env, "oauth:" + body))
    throw fail(400, "this login attempt is invalid or expired, please try again");
  const p = JSON.parse(new TextDecoder().decode(fromB64u(body)));
  const isOrg = String(p.id).startsWith("org:");
  if ((isOrg ? "org" : p.id) !== id || p.state !== query.get("state") || !(p.exp > Date.now()))
    throw fail(400, "this login attempt is invalid or expired, please try again");
  const c = isOrg ? orgLookup && await orgLookup(p.id.slice(4)) : providers(env)[id];
  if (!c)
    throw fail(404, "unknown provider");
  if (query.get("error"))
    throw fail(400, "login was cancelled: " + query.get("error"));
  const code = query.get("code");
  if (!code)
    throw fail(400, "the provider did not return a code");
  const redirect_uri = base + "/auth/" + id + "/callback";
  if (c.kind === "github") {
    const t2 = await postForm("https://github.com/login/oauth/access_token", { client_id: c.id, client_secret: c.secret, code, redirect_uri });
    const h = { authorization: "Bearer " + t2.access_token, accept: "application/vnd.github+json" };
    const [user, emails] = await Promise.all([getJson("https://api.github.com/user", h), getJson("https://api.github.com/user/emails", h)]);
    const e = (emails || []).find((x) => x.primary && x.verified) || (emails || []).find((x) => x.verified);
    if (!e)
      throw fail(403, "your GitHub account has no verified email");
    return { email: e.email, verified: true, name: user.name || user.login };
  }
  const d = await discover(c);
  const t = await postForm(d.token_endpoint, { grant_type: "authorization_code", code, redirect_uri, client_id: c.id, client_secret: c.secret, code_verifier: p.verifier });
  let cl;
  try {
    cl = JSON.parse(new TextDecoder().decode(fromB64u(String(t.id_token).split(".")[1])));
  } catch {
    throw fail(502, "the provider returned no valid ID token");
  }
  const aud = [].concat(cl.aud || []);
  if (trim(cl.iss || "") !== trim(c.issuer) || !aud.includes(c.id) || !(cl.exp * 1e3 > Date.now()) || cl.nonce !== p.nonce)
    throw fail(403, "the ID token failed validation");
  return { email: cl.email, verified: cl.email_verified === true || cl.email_verified === "true", name: cl.name, wid: isOrg ? p.id.slice(4) : void 0 };
}
__name(finish, "finish");
__name2(finish, "finish");
var fail2 = /* @__PURE__ */ __name2((status, message) => Object.assign(new Error(message), { status }), "fail2");
var DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
var ROLES2 = ["viewer", "editor", "admin"];
var token = /* @__PURE__ */ __name2(() => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""), "token");
async function view(env, ws) {
  const c = await env.DB.prepare("SELECT issuer, client_id AS clientId, role FROM sso_configs WHERE ws_id = ?").bind(ws).first();
  if (!c)
    return null;
  const rows = (await env.DB.prepare("SELECT domain, token, verified_at AS v FROM sso_domains WHERE ws_id = ? ORDER BY domain").bind(ws).all()).results || [];
  return { ...c, hasSecret: true, domains: rows.map((d) => ({ domain: d.domain, verified: !!d.v, txtName: "_sentrix-verify." + d.domain, txtValue: "sentrix-verify=" + d.token })) };
}
__name(view, "view");
__name2(view, "view");
async function set(env, ws, b) {
  let issuer;
  try {
    issuer = new URL(String(b.issuer));
  } catch {
    throw fail2(400, "issuer must be a URL like https://login.example.com");
  }
  if (issuer.protocol !== "https:")
    throw fail2(400, "issuer must start with https://");
  const clientId = String(b.clientId || "").trim();
  if (!clientId || clientId.length > 300)
    throw fail2(400, "clientId is required");
  const role = b.role || "editor";
  if (!ROLES2.includes(role))
    throw fail2(400, "role must be one of " + ROLES2.join(", "));
  const old = await env.DB.prepare("SELECT secret FROM sso_configs WHERE ws_id = ?").bind(ws).first();
  const secret = b.clientSecret ? await encText(env, String(b.clientSecret)) : old && old.secret;
  if (!secret)
    throw fail2(400, "clientSecret is required");
  const domains = [...new Set((Array.isArray(b.domains) ? b.domains : String(b.domains || "").split(",")).map((d) => String(d).trim().toLowerCase()).filter(Boolean))];
  if (!domains.length || domains.length > 5 || domains.some((d) => !DOMAIN.test(d)))
    throw fail2(400, "give 1 to 5 valid domains, like acme.com");
  const issuerStr = String(b.issuer).replace(/\/+$/, "");
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sso_configs (ws_id, issuer, client_id, secret, role) VALUES (?, ?, ?, ?, ?) ON CONFLICT(ws_id) DO UPDATE SET issuer = excluded.issuer, client_id = excluded.client_id, secret = excluded.secret, role = excluded.role").bind(ws, issuerStr, clientId, secret, role),
    env.DB.prepare("DELETE FROM sso_domains WHERE ws_id = ? AND domain NOT IN (" + domains.map(() => "?").join(",") + ")").bind(ws, ...domains),
    ...domains.map((d) => env.DB.prepare("INSERT OR IGNORE INTO sso_domains (ws_id, domain, token) VALUES (?, ?, ?)").bind(ws, d, token()))
  ]);
  return view(env, ws);
}
__name(set, "set");
__name2(set, "set");
async function txtRecords(name) {
  const r = await fetch("https://cloudflare-dns.com/dns-query?type=TXT&name=" + encodeURIComponent(name), { headers: { accept: "application/dns-json" } });
  if (!r.ok)
    return [];
  const j = await r.json().catch(() => ({}));
  return (j.Answer || []).filter((a) => a.type === 16).map((a) => String(a.data).replace(/^"|"$/g, "").replace(/"\s*"/g, ""));
}
__name(txtRecords, "txtRecords");
__name2(txtRecords, "txtRecords");
async function verify(env, ws, domain, lookup = txtRecords) {
  domain = String(domain || "").toLowerCase();
  const row = await env.DB.prepare("SELECT token, verified_at AS v FROM sso_domains WHERE ws_id = ? AND domain = ?").bind(ws, domain).first();
  if (!row)
    throw fail2(404, "this domain is not on the list");
  if (row.v)
    return view(env, ws);
  let txt = [];
  try {
    txt = await lookup("_sentrix-verify." + domain);
  } catch {
  }
  if (!txt.includes("sentrix-verify=" + row.token))
    throw fail2(400, "TXT record not found. Add a TXT record named _sentrix-verify." + domain + " with the value sentrix-verify=" + row.token + ", wait for DNS, then try again.");
  try {
    await env.DB.prepare("UPDATE sso_domains SET verified_at = ? WHERE ws_id = ? AND domain = ?").bind((/* @__PURE__ */ new Date()).toISOString(), ws, domain).run();
  } catch {
    throw fail2(409, "another workspace already verified this domain");
  }
  return view(env, ws);
}
__name(verify, "verify");
__name2(verify, "verify");
async function remove(env, ws) {
  await env.DB.batch([env.DB.prepare("DELETE FROM sso_configs WHERE ws_id = ?").bind(ws), env.DB.prepare("DELETE FROM sso_domains WHERE ws_id = ?").bind(ws)]);
}
__name(remove, "remove");
__name2(remove, "remove");
async function any(env) {
  return !!await env.DB.prepare("SELECT 1 AS x FROM sso_configs LIMIT 1").first();
}
__name(any, "any");
__name2(any, "any");
async function config(env, ws) {
  const c = await env.DB.prepare("SELECT issuer, client_id AS id, secret, role FROM sso_configs WHERE ws_id = ?").bind(ws).first();
  if (!c)
    return null;
  const doms = ((await env.DB.prepare("SELECT domain FROM sso_domains WHERE ws_id = ? AND verified_at IS NOT NULL").bind(ws).all()).results || []).map((x) => x.domain);
  return { wid: ws, issuer: c.issuer, id: c.id, secret: await decText(env, c.secret), role: c.role, label: "Company login", domains: doms };
}
__name(config, "config");
__name2(config, "config");
async function byEmail2(env, email) {
  const d = String(email || "").toLowerCase().split("@")[1];
  if (!d)
    return null;
  const r = await env.DB.prepare("SELECT ws_id FROM sso_domains WHERE domain = ? AND verified_at IS NOT NULL").bind(d).first();
  return r ? config(env, r.ws_id) : null;
}
__name(byEmail2, "byEmail2");
__name2(byEmail2, "byEmail2");
async function alert(env, msg) {
  const url = env.SENTRIX_ALERT_WEBHOOK || "";
  if (!url)
    return false;
  const m = `[${env.SENTRIX_INSTANCE_NAME || "sentrix"}] ${msg}`.slice(0, 1800);
  try {
    return (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: m, content: m }), signal: AbortSignal.timeout(5e3) })).ok;
  } catch {
    return false;
  }
}
__name(alert, "alert");
__name2(alert, "alert");
var VERSION = "2.1.4";
var CHANGELOG_TEXT = `## 2.1.3 - 2026-12-05
- The email-not-verified badge no longer sits next to an admin, and it now says what it really does: sending nodes stay off in that workspace until the email is verified // \u0634\u0627\u0631\u0629 \xAB\u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u063A\u064A\u0631 \u0645\u0624\u0643\u062F\xBB \u0645\u0627\u0628\u0642\u062A\u0634 \u062C\u0646\u0628 \u0627\u0644\u0623\u062F\u0645\u0646\u060C \u0648\u0628\u0642\u062A \u0628\u062A\u0642\u0648\u0644 \u0627\u0644\u0644\u064A \u0628\u064A\u0639\u0645\u0644\u0647 \u0641\u0639\u0644\u0627\u064B: \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0631\u0633\u0627\u0626\u0644 \u0628\u064A\u062A\u0648\u0642\u0641 \u0641\u064A \u0627\u0644\u0648\u0631\u0643 \u0633\u0628\u064A\u0633 \u062F\u0647 \u0644\u062D\u062F \u0645\u0627 \u0627\u0644\u0625\u064A\u0645\u064A\u0644 \u064A\u062A\u0623\u0643\u062F
## 2.1.2 - 2026-12-05
- A normal sign-up is always a plain member, never an admin; admin comes only from the owner code // \u0627\u0644\u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u0639\u0627\u062F\u064A \u0628\u064A\u0628\u0642\u0649 \u0639\u0636\u0648 \u0639\u0627\u062F\u064A \u0645\u0634 \u0623\u062F\u0645\u0646\u061B \u0627\u0644\u0623\u062F\u0645\u0646 \u0628\u064A\u064A\u062C\u064A \u0645\u0646 \u0643\u0648\u062F \u0627\u0644\u0645\u0627\u0644\u0643 \u0628\u0633
## 2.1.1 - 2026-12-03
- Download button on the welcome page and a rebuilt Get-the-app page: one tap downloads the latest published build for your device (98 languages) // \u0632\u0631 \u062A\u062D\u0645\u064A\u0644 \u0641\u064A \u0635\u0641\u062D\u0629 \u0627\u0644\u062A\u0631\u062D\u064A\u0628 \u0648\u0635\u0641\u062D\u0629 \xAB\u062D\u0645\u0651\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642\xBB \u062C\u062F\u064A\u062F\u0629: \u0636\u063A\u0637\u0629 \u0648\u0627\u062D\u062F\u0629 \u0628\u062A\u0646\u0632\u0651\u0644 \u0623\u062D\u062F\u062B \u0646\u0633\u062E\u0629 \u0645\u0646\u0634\u0648\u0631\u0629 \u0644\u062C\u0647\u0627\u0632\u0643 (\u0669\u0668 \u0644\u063A\u0629)
## 2.1.0 - 2026-12-02
- Safe updates: the database is upgraded in numbered migrations, and an older program refuses a newer database // \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0622\u0645\u0646\u0629: \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0628\u062A\u062A\u0631\u0642\u0651\u0649 \u0639\u0644\u0649 \u062E\u0637\u0648\u0627\u062A \u0645\u0631\u0642\u0651\u0645\u0629\u060C \u0648\u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0642\u062F\u064A\u0645\u0629 \u0628\u062A\u0631\u0641\u0636 \u0642\u0627\u0639\u062F\u0629 \u0623\u062D\u062F\u062B \u0645\u0646\u0647\u0627
- "What's new" inside the app, and the platform admin can check for a newer release // "\u0627\u0644\u062C\u062F\u064A\u062F" \u062C\u0648\u0647 \u0627\u0644\u062A\u0637\u0628\u064A\u0642\u060C \u0648\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u064A\u0642\u062F\u0631 \u064A\u0634\u0648\u0641 \u0644\u0648 \u0641\u064A \u0625\u0635\u062F\u0627\u0631 \u0623\u062D\u062F\u062B
- Send feedback from Settings; the platform admin reads it in the console // \u0625\u0631\u0633\u0627\u0644 \u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0645\u0646 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A\u060C \u0648\u0645\u062F\u064A\u0631 \u0627\u0644\u0645\u0646\u0635\u0629 \u0628\u064A\u0642\u0631\u0627\u0647\u0627 \u0641\u064A \u0627\u0644\u0643\u0648\u0646\u0633\u0648\u0644
- Alerts to the operator (Slack, Discord...) on feedback and failures // \u062A\u0646\u0628\u064A\u0647\u0627\u062A \u0644\u0644\u0645\u0634\u063A\u0651\u0644 (Slack \u0648Discord...) \u0639\u0646\u062F \u0627\u0644\u0645\u0644\u0627\u062D\u0638\u0627\u062A \u0648\u0627\u0644\u0623\u0639\u0637\u0627\u0644
- Switch AI features off server-wide with SENTRIX_FEATURES_OFF // \u0625\u064A\u0642\u0627\u0641 \u0645\u064A\u0632\u0627\u062A \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0639\u0644\u0649 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0643\u0644\u0647 \u0628\u0640 SENTRIX_FEATURES_OFF
## 2.0.0 - 2026-11-30
- Two-factor sign-in with an authenticator app and recovery codes // \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0628\u062E\u0637\u0648\u062A\u064A\u0646 \u0628\u062A\u0637\u0628\u064A\u0642 \u0645\u0635\u0627\u062F\u0642\u0629 \u0648\u0623\u0643\u0648\u0627\u062F \u0627\u0633\u062A\u0631\u062C\u0627\u0639
- API tokens per workspace for scripts and integrations // \u062A\u0648\u0643\u0646\u0627\u062A API \u0644\u0643\u0644 \u0645\u0633\u0627\u062D\u0629 \u0639\u0645\u0644 \u0644\u0644\u0633\u0643\u0631\u064A\u0628\u062A\u0627\u062A \u0648\u0627\u0644\u0631\u0628\u0637
- "Require company login" for company SSO domains // \u0625\u062C\u0628\u0627\u0631 \u0627\u0644\u062F\u062E\u0648\u0644 \u0628\u062D\u0633\u0627\u0628 \u0627\u0644\u0634\u0631\u0643\u0629 \u0644\u062F\u0648\u0645\u064A\u0646\u0627\u062A \u0627\u0644\u0640 SSO
- Sign out everywhere // \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062E\u0631\u0648\u062C \u0645\u0646 \u0643\u0644 \u0627\u0644\u0623\u062C\u0647\u0632\u0629
## 1.9.0 - 2026-11
- Create workflows with AI from a plain description, checked by the same validator as the editor // \u0625\u0646\u0634\u0627\u0621 \u0623\u062A\u0645\u062A\u0629 \u0628\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0645\u0646 \u0648\u0635\u0641 \u0628\u0633\u064A\u0637\u060C \u0648\u0645\u062A\u0641\u062D\u0651\u0635\u0629 \u0628\u0646\u0641\u0633 \u0627\u0644\u0640 validator
- Platform overview for the operator, webhook flood protection, strict Content-Security-Policy // \u0644\u0648\u062D\u0629 \u0627\u0644\u0645\u0646\u0635\u0629 \u0644\u0644\u0645\u0634\u063A\u0651\u0644\u060C \u0648\u062D\u0645\u0627\u064A\u0629 \u0627\u0644\u0640 webhooks \u0645\u0646 \u0627\u0644\u0625\u063A\u0631\u0627\u0642\u060C \u0648CSP \u0635\u0627\u0631\u0645
## 1.7.0 - 2026-11
- Password reset and email confirmation, with invites claimed only after the address is confirmed // \u0627\u0633\u062A\u0631\u062C\u0627\u0639 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0648\u062A\u0623\u0643\u064A\u062F \u0627\u0644\u0625\u064A\u0645\u064A\u0644\u060C \u0648\u0627\u0644\u062F\u0639\u0648\u0627\u062A \u0628\u062A\u062A\u0641\u0639\u0651\u0644 \u0628\u0639\u062F \u0627\u0644\u062A\u0623\u0643\u064A\u062F \u0628\u0633
- Export and delete a workspace, delete your account, audit log of admin actions // \u062A\u0635\u062F\u064A\u0631 \u0648\u062D\u0630\u0641 \u0645\u0633\u0627\u062D\u0629 \u0627\u0644\u0639\u0645\u0644\u060C \u062D\u0630\u0641 \u0627\u0644\u062D\u0633\u0627\u0628\u060C \u0648\u0633\u062C\u0644 \u062A\u062F\u0642\u064A\u0642 \u0644\u0644\u0625\u062C\u0631\u0627\u0621\u0627\u062A \u0627\u0644\u0625\u062F\u0627\u0631\u064A\u0629`;
function changelog(limit = 20) {
  const out = [];
  let cur = null;
  for (const line of CHANGELOG_TEXT.split("\n")) {
    const h = /^##\s+(\d+\.\d+\.\d+)\s*(?:-\s*(.+))?$/.exec(line.trim());
    if (h) {
      cur = { version: h[1], date: (h[2] || "").trim(), items: [] };
      out.push(cur);
      continue;
    }
    const b = /^-\s+(.+)$/.exec(line.trim());
    if (b && cur) {
      const [en, ar] = b[1].split(" // ");
      cur.items.push({ en: en.trim(), ar: (ar || en).trim() });
    }
  }
  return out.slice(0, limit);
}
__name(changelog, "changelog");
__name2(changelog, "changelog");
var cmp = /* @__PURE__ */ __name2((a, b) => {
  const x = String(a).replace(/^v/, "").split(".").map(Number), y = String(b).replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) !== (y[i] || 0))
      return (x[i] || 0) - (y[i] || 0);
  }
  return 0;
}, "cmp");
async function checkUpdate(env, { force } = {}) {
  const repo = env.SENTRIX_REPO || "";
  const feed = env.SENTRIX_UPDATE_URL || (repo ? `https://api.github.com/repos/${repo}/releases/latest` : "");
  if (!feed)
    return { configured: false, current: VERSION };
  try {
    const res = await fetch(feed, { headers: { accept: "application/json", "user-agent": "sentrix-update-check" }, signal: AbortSignal.timeout(8e3) });
    if (!res.ok)
      throw new Error(`the update feed answered ${res.status}`);
    const j = await res.json(), latest = String(j.tag_name || j.version || "").replace(/^v/, "");
    if (!/^\d+\.\d+\.\d+/.test(latest))
      throw new Error("the update feed has no version");
    return { configured: true, current: VERSION, latest, updateAvailable: cmp(latest, VERSION) > 0, url: j.html_url || j.url || "", notes: String(j.body || j.notes || "").slice(0, 2e3), checkedAt: (/* @__PURE__ */ new Date()).toISOString() };
  } catch (e) {
    return { configured: true, current: VERSION, error: e.message, checkedAt: (/* @__PURE__ */ new Date()).toISOString() };
  }
}
__name(checkUpdate, "checkUpdate");
__name2(checkUpdate, "checkUpdate");
var VERSION2 = VERSION;
var MAX_RUNS = 80;
var MAX_RUNS_BYTES = 800 * 1024;
var MAX_AUDIT = 500;
var DROP_HEADERS = /* @__PURE__ */ new Set(["authorization", "cookie", "x-api-key", "proxy-authorization"]);
var KEEP = "sx_key";
function jsonResponse(status, body, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra }
  });
}
__name(jsonResponse, "jsonResponse");
__name2(jsonResponse, "jsonResponse");
function htmlResponse(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'self'; img-src data: 'self'; style-src 'unsafe-inline'; script-src 'self' 'sha256-Y5ez1303M5+NQQ/Gd5kWo/4JUkGQh+mzd4TVkyIHW/Q='; connect-src 'self'; font-src data: 'self'; frame-ancestors https://orion-2t5.pages.dev https://*.orion-2t5.pages.dev"
    }
  });
}
__name(htmlResponse, "htmlResponse");
__name2(htmlResponse, "htmlResponse");
function safeEqual(a, b) {
  a = String(a || "");
  b = String(b || "");
  if (!a || a.length !== b.length)
    return false;
  let r = 0;
  for (let i = 0; i < a.length; i++)
    r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
__name(safeEqual, "safeEqual");
__name2(safeEqual, "safeEqual");
function keyOf(request) {
  const auth = request.headers.get("authorization") || "";
  const bearer = auth.replace(/^Bearer\s+/i, "");
  if (bearer)
    return bearer;
  const header = request.headers.get("x-api-key");
  if (header)
    return header;
  const cookie = request.headers.get("cookie") || "";
  const m = new RegExp("(?:^|;\\s*)" + KEEP + "=([^;]+)").exec(cookie);
  return m ? decodeURIComponent(m[1]) : "";
}
__name(keyOf, "keyOf");
__name2(keyOf, "keyOf");
function connectPage(ok, token2, msg) {
  const title = ok ? "Sign in to Sentrix" : "Link not valid";
  const text = ok ? "Tap the button to sign in on this device." : msg || "This link does not match the engine key. Ask for a fresh link.";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070b16;color:#e8ecf7;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
.card{max-width:340px;padding:28px;border-radius:16px;background:#0f1526;border:1px solid #1e2740;text-align:center}
h1{font-size:18px;margin:0 0 8px}p{color:#94a0bd;font-size:14px;line-height:1.6;margin:0 0 18px}
a{display:inline-block;padding:12px 18px;border-radius:10px;background:linear-gradient(90deg,#7c5cff,#00c9b7);color:#fff;text-decoration:none;font-weight:600}</style></head>
<body><div class="card"><h1>${title}</h1><p>${text}</p>${ok ? `<form method="POST" action="/c/${token2}"><button style="padding:12px 18px;border:0;border-radius:10px;background:linear-gradient(90deg,#7c5cff,#00c9b7);color:#fff;font-weight:600;font-size:15px">Sign in</button></form>` : `<a href="/">Open Sentrix</a>`}</div></body></html>`;
}
__name(connectPage, "connectPage");
__name2(connectPage, "connectPage");
async function readDoc(env, key) {
  const row = await env.DB.prepare("SELECT json, rev FROM docs WHERE key = ?").bind(key).first();
  if (!row)
    return { value: null, rev: 0 };
  try {
    return { value: JSON.parse(row.json), rev: row.rev || 0 };
  } catch {
    return { value: null, rev: row.rev || 0 };
  }
}
__name(readDoc, "readDoc");
__name2(readDoc, "readDoc");
async function writeDoc(env, key, value, rev) {
  const text = JSON.stringify(value);
  if (!rev) {
    await env.DB.prepare("INSERT INTO docs (key, json, rev) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET json = excluded.json, rev = docs.rev + 1").bind(key, text).run();
    return true;
  }
  const r = await env.DB.prepare("UPDATE docs SET json = ?, rev = rev + 1 WHERE key = ? AND rev = ?").bind(text, key, rev).run();
  return !!(r && r.meta && r.meta.changes);
}
__name(writeDoc, "writeDoc");
__name2(writeDoc, "writeDoc");
var dk = /* @__PURE__ */ __name2((ws, name) => ws === "main" ? name : "ws:" + ws + ":" + name, "dk");
async function loadState(env, ws = "main") {
  const [wf, runs] = await Promise.all([readDoc(env, dk(ws, "workflows")), readDoc(env, dk(ws, "runs"))]);
  const rv = runs.value || {};
  const workflows = wf.value || {};
  return { baseIds: Object.keys(workflows), workflows, runs: Array.isArray(rv.runs) ? rv.runs : [], audit: Array.isArray(rv.audit) ? rv.audit : [] };
}
__name(loadState, "loadState");
__name2(loadState, "loadState");
async function mintToken(env, ttlMs) {
  const al = "abcdefghjkmnpqrstuvwxyz23456789";
  const rb = crypto.getRandomValues(new Uint8Array(10));
  let token2 = "";
  for (const b of rb)
    token2 += al[b % al.length];
  const expiresAt = Date.now() + (Number(ttlMs) > 0 ? Number(ttlMs) : 24 * 60 * 60 * 1e3);
  await env.DB.prepare("INSERT INTO tokens (token, expires_at) VALUES (?, ?)").bind(token2, expiresAt).run();
  return { token: token2, expiresAt };
}
__name(mintToken, "mintToken");
__name2(mintToken, "mintToken");
async function consumeToken(env, token2) {
  if (!token2)
    return false;
  const row = await env.DB.prepare("SELECT expires_at FROM tokens WHERE token = ?").bind(token2).first();
  if (!row)
    return false;
  await env.DB.prepare("DELETE FROM tokens WHERE token = ?").bind(token2).run();
  return Number(row.expires_at) > Date.now();
}
__name(consumeToken, "consumeToken");
__name2(consumeToken, "consumeToken");
function mergeWorkflows(local, remote, baseIds) {
  const out = { ...remote || {} };
  for (const id of baseIds || [])
    if (!(local || {})[id])
      delete out[id];
  for (const [id, wf] of Object.entries(local || {})) {
    const theirs = out[id];
    if (!theirs || (wf.version || 0) >= (theirs.version || 0))
      out[id] = wf;
  }
  return out;
}
__name(mergeWorkflows, "mergeWorkflows");
__name2(mergeWorkflows, "mergeWorkflows");
function mergeRuns(local, remote) {
  const seen = /* @__PURE__ */ new Map();
  for (const r of [...local || [], ...remote || []])
    if (r && r.id && !seen.has(r.id))
      seen.set(r.id, r);
  return [...seen.values()].sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
}
__name(mergeRuns, "mergeRuns");
__name2(mergeRuns, "mergeRuns");
function trimRuns(runs) {
  let out = runs.slice(0, MAX_RUNS);
  while (out.length > 1 && JSON.stringify(out).length > MAX_RUNS_BYTES)
    out = out.slice(0, out.length - 1);
  return out;
}
__name(trimRuns, "trimRuns");
__name2(trimRuns, "trimRuns");
var USAGE = /* @__PURE__ */ new WeakMap();
var monthKey = /* @__PURE__ */ __name2((ws) => "usage:" + ws + ":" + (/* @__PURE__ */ new Date()).toISOString().slice(0, 7), "monthKey");
async function saveUsage(env, state) {
  const u = USAGE.get(state);
  if (!u || !u.added)
    return;
  for (let i = 0; i < 3; i++) {
    const cur = await readDoc(env, u.key);
    const n = (cur.value && cur.value.runs || 0) + u.added;
    if (await writeDoc(env, u.key, { runs: n }, cur.rev)) {
      u.added = 0;
      return;
    }
  }
}
__name(saveUsage, "saveUsage");
__name2(saveUsage, "saveUsage");
async function persistState(env, state, ws = "main") {
  await saveUsage(env, state);
  state.runs = trimRuns(state.runs);
  if (state.audit.length > MAX_AUDIT)
    state.audit.length = MAX_AUDIT;
  const docs = [
    [dk(ws, "workflows"), state.workflows, (local, remote) => mergeWorkflows(local, remote, state.baseIds)],
    [dk(ws, "runs"), { runs: state.runs, audit: state.audit }, (local, remote) => {
      const r = remote || {};
      return { runs: trimRuns(mergeRuns(local.runs, r.runs)), audit: local.audit.length >= (r.audit || []).length ? local.audit : r.audit };
    }]
  ];
  for (const [key, value, merge] of docs) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const cur = await readDoc(env, key);
      const next = merge(value, cur.value);
      if (cur.rev && JSON.stringify(next) === JSON.stringify(cur.value))
        break;
      if (await writeDoc(env, key, next, cur.rev))
        break;
    }
  }
}
__name(persistState, "persistState");
__name2(persistState, "persistState");
function secretsOf(env, ws, stored) {
  const s = {};
  if (ws === "main") {
    for (const [k, v] of Object.entries(env))
      if (k.startsWith("SENTRIX_SECRET_") && typeof v === "string")
        s[k.slice("SENTRIX_SECRET_".length)] = v;
  }
  return { ...s, ...stored || {} };
}
__name(secretsOf, "secretsOf");
__name2(secretsOf, "secretsOf");
function makeEngine(env, state, ws = "main", stored = {}, restricted2 = false) {
  const store = { data: state, save() {
  } };
  const engine = new import_engine.Engine({
    store,
    secrets: secretsOf(env, ws, stored),
    allowPrivate: false,
    keepInFlight: true,
    sleep: /* @__PURE__ */ __name((ms) => new Promise((r) => setTimeout(r, Math.min(Number(ms) || 0, 5e3))), "sleep")
  });
  engine.records = new D1Records(env.DB, ws);
  const OFF = new Set(String(env.SENTRIX_FEATURES_OFF || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
  engine.featureOff = (n) => OFF.has(String(n).toLowerCase());
  const smtp = engine.registry.get("email.smtp");
  if (smtp)
    engine.registry.set("email.smtp", {
      ...smtp,
      run: /* @__PURE__ */ __name(async () => {
        throw Object.assign(new Error("email.smtp needs the Node build: Cloudflare Workers cannot open SMTP. Use resend.email, sendgrid.email or gmail.send here."), { retryable: false });
      }, "run")
    });
  if (restricted2)
    for (const type of SENDING) {
      const node = engine.registry.get(type);
      if (node)
        engine.registry.set(type, { ...node, run: /* @__PURE__ */ __name(async () => {
          throw Object.assign(new Error(type + " is off on new accounts until your email is verified (verification is coming soon)."), { retryable: false });
        }, "run") });
    }
  return engine;
}
__name(makeEngine, "makeEngine");
__name2(makeEngine, "makeEngine");
async function engineFor(env, state, wsId, list) {
  const w = (list || await listWorkspaces(env, readDoc)).find((x) => x.id === wsId);
  const engine = makeEngine(env, state, wsId, await loadSecrets(env, readDoc, wsId), await restricted(env, w));
  if (w && w.public) {
    const key = monthKey(wsId), u = { key, base: ((await readDoc(env, key)).value || {}).runs || 0, added: 0 };
    USAGE.set(state, u);
    engine.quota = { run() {
      if (u.base + u.added >= LIMITS.runsPerMonth)
        throw Object.assign(new Error("free account limit: " + LIMITS.runsPerMonth + " runs per month reached. It resets next month."), { status: 402 });
      u.added++;
    }, workflow() {
    }, agent() {
    } };
  }
  return engine;
}
__name(engineFor, "engineFor");
__name2(engineFor, "engineFor");
async function hmacHex(secret, text) {
  const enc3 = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc3.encode(String(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc3.encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(hmacHex, "hmacHex");
__name2(hmacHex, "hmacHex");
async function handleHook({ request, url, path, engine }) {
  const rest = path.slice("/hooks/".length);
  const method = request.method.toUpperCase();
  if (rest.startsWith("resume/")) {
    if (method !== "POST")
      return jsonResponse(405, { error: "use POST" });
    const raw2 = await request.text();
    let body2 = raw2;
    if ((request.headers.get("content-type") || "").includes("json")) {
      try {
        body2 = raw2 ? JSON.parse(raw2) : null;
      } catch {
        return jsonResponse(400, { error: "invalid JSON" });
      }
    }
    const { run: run2, done: done2 } = engine.resumeEvent(rest.slice("resume/".length), { body: body2, query: Object.fromEntries(url.searchParams), method });
    await done2;
    return jsonResponse(run2.status === "succeeded" || run2.status === "waiting" ? 200 : 500, { runId: run2.id, status: run2.status, output: run2.output, error: run2.error });
  }
  const i = rest.indexOf("/");
  const wid = i === -1 ? rest : rest.slice(0, i);
  const hpath = i === -1 ? "/" : rest.slice(i);
  const wf = engine.store.data.workflows[wid];
  const graph = wf && wf.active ? wf.versions[wf.versions.length - 1].graph : null;
  const node = graph && graph.nodes.find((n) => n.type === "trigger.webhook" && (n.params.path.replace(/\/+$/, "") || "/") === hpath);
  if (!node)
    return jsonResponse(404, { error: "no active webhook here" });
  const want = (node.params.method || "POST").toUpperCase();
  if (method !== want)
    return jsonResponse(405, { error: "use " + want });
  const raw = await request.text();
  if (node.params.secret) {
    const secret = (0, import_template.render)(node.params.secret, { secrets: engine.secrets });
    const sig = String(request.headers.get("x-sentrix-signature") || request.headers.get("x-hub-signature-256") || "").replace(/^sha256=/, "");
    const expect = await hmacHex(secret, raw);
    if (!secret || !safeEqual(sig, expect))
      return jsonResponse(401, { error: "bad signature" });
  }
  let body = raw;
  if ((request.headers.get("content-type") || "").includes("json")) {
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      return jsonResponse(400, { error: "invalid JSON" });
    }
  }
  const headers = {};
  for (const [k, v] of request.headers.entries())
    if (!DROP_HEADERS.has(k))
      headers[k] = v;
  const { run, done } = engine.startRun(wid, { triggerNodeId: node.id, source: "webhook", payload: { body, query: Object.fromEntries(url.searchParams), headers, method } });
  await done;
  return jsonResponse(run.status === "succeeded" ? 200 : 500, { runId: run.id, status: run.status, output: run.output, error: run.error });
}
__name(handleHook, "handleHook");
__name2(handleHook, "handleHook");
async function locate(env, path) {
  const rest = path.slice("/hooks/".length);
  const list = await listWorkspaces(env, readDoc);
  if (rest.startsWith("resume/")) {
    const tok = rest.slice("resume/".length).split("/")[0];
    for (const w of list) {
      const state = await loadState(env, w.id);
      if (state.runs.some((r) => r.status === "waiting" && r.waiting && r.waiting.token === tok))
        return { ws: w.id, state };
    }
    return { ws: "main", state: await loadState(env, "main") };
  }
  const wid = rest.split("/")[0];
  for (const w of list) {
    const state = await loadState(env, w.id);
    if (state.workflows[wid])
      return { ws: w.id, state };
  }
  return { ws: "main", state: await loadState(env, "main") };
}
__name(locate, "locate");
__name2(locate, "locate");
async function accountRoute({ env, request, url, method, seg, ws, principal, workspaces, visible }) {
  const body = /* @__PURE__ */ __name2(async () => {
    const t = await request.text();
    if (!t)
      return {};
    try {
      return JSON.parse(t);
    } catch {
      throw Object.assign(new Error("invalid JSON body"), { status: 400 });
    }
  }, "body");
  const { isKey, user, role, platformAdmin } = principal;
  if (seg[0] === "me" && method === "GET") {
    return jsonResponse(200, isKey ? { id: "api-key", name: "owner", role: "admin", platformAdmin: true, workspace: ws, verified: true } : { id: user.id, name: user.name, email: user.email, role, platformAdmin, workspace: ws, verified: !!user.verified });
  }
  if (seg[0] === "version" && method === "GET")
    return jsonResponse(200, { version: VERSION2, schema: 6 });
  if (seg[0] === "changelog" && method === "GET")
    return jsonResponse(200, { entries: changelog(20) });
  if (seg[0] === "feedback" && method === "POST" && !seg[1]) {
    if (!user)
      return jsonResponse(400, { error: "only signed-in users can send feedback" });
    const KINDS = ["idea", "bug", "question", "praise"];
    const b = await body(), kind = b.kind || "idea", message = String(b.message || "").trim();
    if (!KINDS.includes(kind))
      return jsonResponse(400, { error: "kind must be one of " + KINDS.join(", ") });
    if (message.length < 5 || message.length > 2e3)
      return jsonResponse(400, { error: "write 5 to 2000 characters" });
    const recent = await env.DB.prepare("SELECT COUNT(*) AS c FROM feedback WHERE user_id = ? AND created_at > datetime('now', '-1 hour')").bind(user.id).first();
    if (recent && Number(recent.c) >= 10)
      return jsonResponse(429, { error: "too much feedback in a short time: try again in an hour" });
    await env.DB.prepare("INSERT INTO feedback (workspace_id, user_id, email, kind, message, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(ws || null, user.id || null, user.email || null, kind, message, (/* @__PURE__ */ new Date()).toISOString()).run();
    await alert(env, "feedback (" + kind + ") from " + (user.email || user.id) + ": " + message.slice(0, 400));
    return jsonResponse(201, { ok: true });
  }
  if (seg[0] === "feedback") {
    if (!platformAdmin)
      return jsonResponse(403, { error: "platform admins only" });
    if (method === "GET" && !seg[1]) {
      const r = await env.DB.prepare("SELECT id, workspace_id AS workspaceId, email, kind, message, status, created_at AS createdAt FROM feedback ORDER BY id DESC LIMIT 200").all();
      return jsonResponse(200, { feedback: r.results || [] });
    }
    if (method === "POST" && seg[1]) {
      const STATUS = ["new", "seen", "done"], st = String((await body()).status || "");
      if (!STATUS.includes(st))
        return jsonResponse(400, { error: "status must be one of " + STATUS.join(", ") });
      const r = await env.DB.prepare("UPDATE feedback SET status = ? WHERE id = ?").bind(st, Number(seg[1])).run();
      return r.meta && r.meta.changes ? jsonResponse(200, { ok: true }) : jsonResponse(404, { error: "no such feedback" });
    }
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "update" && method === "GET") {
    if (!platformAdmin)
      return jsonResponse(403, { error: "platform admins only" });
    return jsonResponse(200, await checkUpdate(env, { force: url.searchParams.get("refresh") === "1" }));
  }
  if (seg[0] === "settings") {
    if (!isKey)
      return jsonResponse(403, { error: "only the owner key can change settings" });
    if (method === "GET")
      return jsonResponse(200, { ...await getSettings(env, readDoc), mailReady: mailReady(env), users: await userCount(env) });
    if (method === "PUT")
      return jsonResponse(200, await putSettings(env, readDoc, writeDoc, await body()));
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "verify" && method === "POST") {
    if (!user)
      return jsonResponse(400, { error: "only signed-in users verify an email" });
    if (seg[1] === "resend") {
      if (user.verified)
        return jsonResponse(200, { verified: true });
      return jsonResponse(200, { verified: false, mail: await sendVerification(env, user, user.ver_code) });
    }
    await verifyEmail(env, user, (await body()).code);
    return jsonResponse(200, { verified: true });
  }
  if (seg[0] === "verify-user" && method === "POST") {
    if (!isKey)
      return jsonResponse(403, { error: "only the owner key can verify a user by hand" });
    const b = await body();
    await setVerified(env, String(b.userId || ""), b.verified !== false);
    return jsonResponse(200, { ok: true });
  }
  if (seg[0] === "setup")
    return jsonResponse(403, { error: "sign-up is closed. The owner adds people from the Users tab." });
  if (seg[0] === "signup")
    return jsonResponse(403, { error: "sign-up is closed" });
  if (seg[0] === "logout" && method === "POST")
    return jsonResponse(200, { ok: true });
  if (seg[0] === "password" && method === "POST") {
    if (!user)
      return jsonResponse(400, { error: "only signed-in users have a password" });
    const b = await body();
    return jsonResponse(200, { token: await changeOwnPassword(env, user, b.current, b.password) });
  }
  if (seg[0] === "workspaces") {
    if (method === "GET" && !seg[1])
      return jsonResponse(200, { workspaces: visible, current: ws });
    if (!platformAdmin)
      return jsonResponse(403, { error: "only a platform admin can change workspaces" });
    if (method === "POST" && !seg[1])
      return jsonResponse(201, await createWorkspace(env, readDoc, writeDoc, (await body()).name));
    if (method === "DELETE" && seg[1]) {
      await deleteWorkspace(env, readDoc, writeDoc, seg[1]);
      return jsonResponse(200, { deleted: seg[1] });
    }
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "users") {
    if (role !== "admin")
      return jsonResponse(403, { error: "only admins manage users" });
    if (method === "GET" && !seg[1])
      return jsonResponse(200, { users: await usersIn(env, ws) });
    if (method === "POST" && !seg[1])
      return jsonResponse(201, await addUser(env, ws, await body()));
    if (method === "PUT" && seg[1])
      return jsonResponse(200, await updateUser(env, ws, seg[1], await body()));
    if (method === "DELETE" && seg[1])
      return jsonResponse(200, await removeUser(env, ws, seg[1]));
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "sso") {
    if (role !== "admin")
      return jsonResponse(403, { error: "only admins manage company login" });
    if (method === "GET")
      return jsonResponse(200, { sso: await view(env, ws), callbackUrl: url.origin + "/auth/org/callback" });
    const body2 = /* @__PURE__ */ __name2(async () => {
      try {
        return JSON.parse(await request.text() || "{}");
      } catch {
        throw Object.assign(new Error("invalid JSON body"), { status: 400 });
      }
    }, "body2");
    if (method === "PUT")
      return jsonResponse(200, { sso: await set(env, ws, await body2()) });
    if (method === "POST" && seg[1] === "verify")
      return jsonResponse(200, { sso: await verify(env, ws, (await body2()).domain) });
    if (method === "DELETE") {
      await remove(env, ws);
      return jsonResponse(200, { ok: true });
    }
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "secrets") {
    if (role !== "admin")
      return jsonResponse(403, { error: "only admins manage secrets" });
    if (method === "GET" && !seg[1])
      return jsonResponse(200, { secrets: await secretNames(env, readDoc, ws) });
    if (method === "PUT" && seg[1]) {
      await putSecret(env, readDoc, writeDoc, ws, seg[1], (await body()).value);
      return jsonResponse(200, { saved: seg[1] });
    }
    if (method === "DELETE" && seg[1]) {
      await removeSecret(env, readDoc, writeDoc, ws, seg[1]);
      return jsonResponse(200, { deleted: seg[1] });
    }
    return jsonResponse(405, { error: "method not allowed" });
  }
  if (seg[0] === "session-link" && method === "POST") {
    if (!isKey)
      return jsonResponse(403, { error: "only the owner key can mint a sign-in link" });
    let b = {};
    try {
      b = await request.clone().json();
    } catch {
    }
    const { token: token2, expiresAt } = await mintToken(env, b && b.minutes ? Number(b.minutes) * 6e4 : void 0);
    return jsonResponse(201, { url: url.origin + "/c/" + token2, expiresAt });
  }
  return null;
}
__name(accountRoute, "accountRoute");
__name2(accountRoute, "accountRoute");
async function handleApiRoute({ request, url, path, env, engine, principal }) {
  const seg = path.split("/").filter(Boolean).slice(1);
  const method = request.method.toUpperCase();
  const readJson = /* @__PURE__ */ __name2(async () => {
    const text = await request.text();
    if (!text)
      return {};
    try {
      return JSON.parse(text);
    } catch {
      throw Object.assign(new Error("invalid JSON body"), { status: 400 });
    }
  }, "readJson");
  const waitQuery = new URLSearchParams(url.searchParams);
  waitQuery.set("wait", "1");
  const r = await (0, import_api.handleApi)(engine, method, seg, waitQuery, readJson, principal.isKey ? "api-key" : principal.user.email);
  if (!r)
    return jsonResponse(404, { error: "not found" });
  return jsonResponse(r.status, r.body);
}
__name(handleApiRoute, "handleApiRoute");
__name2(handleApiRoute, "handleApiRoute");
var FRAME_ANCESTORS = "frame-ancestors https://orion-2t5.pages.dev https://*.orion-2t5.pages.dev";
var SECURITY_HEADERS = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "content-security-policy": FRAME_ANCESTORS, "strict-transport-security": "max-age=31536000" };
function secured(res) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS))
    if (!h.has(k))
      h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
__name(secured, "secured");
__name2(secured, "secured");
var handler = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();
    try {
      if ((method === "GET" || method === "HEAD") && (path === "/" || path === "/console" || path === "/index.html")) {
        const page = htmlResponse(console_default);
        return method === "HEAD" ? new Response(null, { status: 200, headers: page.headers }) : page;
      }
      if (method === "GET") {
        const dl = await dlResponse(path, request, env);
        if (dl)
          return dl;
      }
      if (method === "GET") {
        const pw = pwaResponse(path);
        if (pw)
          return pw;
      }
      if (method === "GET" && path === "/health")
        return jsonResponse(200, { ok: true, engine: "sentrix-worker", version: VERSION2, apiKeyRequired: !!env.SENTRIX_API_KEY });
      if ((method === "GET" || method === "HEAD") && path === "/version")
        return jsonResponse(200, { version: VERSION2 });
      if (path === "/logout") {
        return new Response(null, { status: 302, headers: { location: "/", "set-cookie": KEEP + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" } });
      }
      if (method === "POST" && path === "/api/redeem") {
        const b = await request.json().catch(() => ({}));
        const m = /([a-z2-9]{10})\s*$/i.exec(String(b.code || "").trim().replace(/\/+$/, ""));
        const ok = !!env.SENTRIX_API_KEY && !!m && await consumeToken(env, m[1].toLowerCase());
        if (!ok)
          return jsonResponse(401, { error: "This code is not valid, expired or already used. Ask for a fresh one." });
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json", "set-cookie": KEEP + "=" + encodeURIComponent(env.SENTRIX_API_KEY) + "; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax" } });
      }
      if ((method === "GET" || method === "POST") && (path === "/connect" || path.startsWith("/c/"))) {
        const given = url.searchParams.get("k") || "";
        const token3 = url.searchParams.get("t") || (path.startsWith("/c/") ? decodeURIComponent(path.slice(3)) : "");
        let ok = !!env.SENTRIX_API_KEY && safeEqual(given, env.SENTRIX_API_KEY);
        if (!ok && token3 && method === "GET" && !given) {
          const row = await env.DB.prepare("SELECT expires_at FROM tokens WHERE token = ?").bind(token3).first();
          if (row && Number(row.expires_at) > Date.now())
            return htmlResponse(connectPage(true, token3));
          return htmlResponse(connectPage(false, "", row ? "This link has expired. Ask for a fresh link." : "This link was already used or is not valid. Ask for a fresh link."), 401);
        }
        if (!ok && token3)
          ok = await consumeToken(env, token3);
        if (!ok)
          return htmlResponse(connectPage(false), 401);
        return new Response(null, { status: 302, headers: { location: "/", "set-cookie": KEEP + "=" + encodeURIComponent(env.SENTRIX_API_KEY) + "; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax" } });
      }
      if (!env.SENTRIX_API_KEY)
        return jsonResponse(503, { error: "no API key on this engine: run wrangler secret put SENTRIX_API_KEY" });
      const token2 = keyOf(request);
      const isKey = safeEqual(token2, env.SENTRIX_API_KEY);
      const isApi = path.startsWith("/api/");
      if (method === "GET" && /^\/auth\/[a-z]+(\/callback)?$/.test(path)) {
        const id = path.split("/")[2], back = /* @__PURE__ */ __name2((frag) => new Response(null, { status: 302, headers: { location: "/#" + frag, "set-cookie": "sx_oauth=; Path=/auth; Max-Age=0; HttpOnly; Secure", "cache-control": "no-store" } }), "back");
        try {
          if (id === "org") {
            if (!path.endsWith("/callback")) {
              const email = url.searchParams.get("email") || "", c = await byEmail2(env, email);
              if (!c)
                throw Object.assign(new Error("there is no company login for this email domain"), { status: 404 });
              const r3 = await start(env, "org", url.origin, c);
              return new Response(null, { status: 302, headers: { location: r3.location + "&login_hint=" + encodeURIComponent(email), "set-cookie": r3.cookie, "cache-control": "no-store" } });
            }
            const idn2 = await finish(env, "org", url.searchParams, request.headers.get("cookie"), url.origin, (w) => config(env, w));
            const r2 = await loginOrg(env, idn2, await config(env, idn2.wid));
            return back("sso=" + encodeURIComponent(r2.token));
          }
          if (!path.endsWith("/callback")) {
            const r2 = await start(env, id, url.origin);
            return new Response(null, { status: 302, headers: { location: r2.location, "set-cookie": r2.cookie, "cache-control": "no-store" } });
          }
          const idn = await finish(env, id, url.searchParams, request.headers.get("cookie"), url.origin);
          const r = await loginExternal(env, readDoc, writeDoc, idn);
          return back("sso=" + encodeURIComponent(r.token));
        } catch (e) {
          return back("sso-error=" + encodeURIComponent(e.message || "login failed"));
        }
      }
      if (isApi && method === "POST" && path === "/api/login") {
        const body = await request.json().catch(() => ({}));
        return jsonResponse(200, await login(env, body.email, body.password));
      }
      if (isApi && method === "POST" && path === "/api/signup") {
        const body = await request.json().catch(() => ({}));
        const r = await signup(env, readDoc, writeDoc, body, request.headers.get("cf-connecting-ip"));
        const mail = await sendVerification(env, r.user, r.user.ver_code).catch(() => ({ sent: false, reason: "mail failed" }));
        return jsonResponse(201, { token: r.token, expiresAt: r.expiresAt, user: { id: r.user.id, name: r.user.name, email: r.user.email, verified: false }, workspace: r.workspace.id, mail });
      }
      let user = null;
      if (isApi && !isKey && token2.includes("."))
        user = await verifyToken(env, token2);
      if (isApi) {
        if (path === "/api/auth-status")
          return jsonResponse(200, { usersEnabled: await userCount(env) > 0 || (await getSettings(env, readDoc)).signupOpen, apiKeyRequired: true, authed: isKey || !!user, signupEnabled: (await getSettings(env, readDoc)).signupOpen, providers: listProviders(env), orgSso: await any(env), secretsApi: true, workspaces: true });
        if (!isKey && !user)
          return jsonResponse(401, { error: "missing or wrong API key or session: open your sign-in link, or log in" });
      }
      if (!isApi && !path.startsWith("/hooks/"))
        return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
      if (path.startsWith("/hooks/")) {
        const hit = await locate(env, path);
        const ws2 = hit.ws;
        const state2 = hit.state;
        const engine2 = await engineFor(env, state2, ws2);
        try {
          return await handleHook({ request, url, path, engine: engine2 });
        } finally {
          await persistState(env, state2, ws2);
        }
      }
      const workspaces = await listWorkspaces(env, readDoc);
      const mine = user ? await membershipsOf(env, user.id) : [];
      const platformAdmin = isKey || mine.some((m) => m.ws_id === "main" && m.role === "admin");
      const roleIn = /* @__PURE__ */ __name2((id) => platformAdmin ? "admin" : (mine.find((m) => m.ws_id === id) || {}).role || null, "roleIn");
      const visible = workspaces.filter((w) => roleIn(w.id)).map((w) => ({ ...w, role: roleIn(w.id) }));
      const asked = request.headers.get("x-workspace") || url.searchParams.get("workspace") || "";
      const ws = asked || (roleIn("main") ? "main" : visible[0] && visible[0].id || "main");
      if (!workspaces.some((w) => w.id === ws) || !roleIn(ws))
        return jsonResponse(403, { error: "no access to this workspace" });
      const role = roleIn(ws);
      const principal = { isKey, user, role, platformAdmin };
      const seg = path.split("/").filter(Boolean).slice(1);
      const early = await accountRoute({ env, request, url, method, seg, ws, principal, workspaces, visible });
      if (early)
        return early;
      if (!allowed(role, method, seg))
        return jsonResponse(403, { error: "your role (" + role + ") cannot do this" });
      const state = await loadState(env, ws);
      const wsEntry = workspaces.find((x) => x.id === ws);
      if (wsEntry && wsEntry.public && !platformAdmin) {
        const flows = Object.values(state.workflows);
        if (method === "POST" && seg[0] === "workflows" && (!seg[1] || seg[1] === "import") && flows.length >= LIMITS.workflows)
          return jsonResponse(403, { error: "free accounts can have up to " + LIMITS.workflows + " workflows" });
        if (method === "POST" && seg[0] === "workflows" && seg[2] === "activate" && flows.filter((x) => x.active).length >= LIMITS.active)
          return jsonResponse(403, { error: "free accounts can have up to " + LIMITS.active + " active workflows" });
      }
      const engine = await engineFor(env, state, ws, workspaces);
      try {
        return await handleApiRoute({ request, url, path, env, engine, principal });
      } finally {
        await persistState(env, state, ws);
      }
    } catch (e) {
      const status = e && e.status ? e.status : 500;
      return jsonResponse(status, { error: e && e.message || String(e), ...e && e.details ? { details: e.details } : {} });
    }
  },
  async scheduled(event, env, ctx) {
    if (!env.SENTRIX_API_KEY)
      return;
    const at = new Date(event && event.scheduledTime || Date.now());
    const list = await listWorkspaces(env, readDoc);
    for (const w of list) {
      const state = await loadState(env, w.id);
      if (!Object.values(state.workflows).some((x) => x.active))
        continue;
      const engine = await engineFor(env, state, w.id, list);
      new import_scheduler.Scheduler(engine).tick(at);
      if (engine.pending && engine.pending.size) {
        let timer = null;
        const cap = new Promise((r) => {
          timer = setTimeout(r, 2e4);
        });
        await Promise.race([Promise.all([...engine.pending]), cap]);
        if (timer)
          clearTimeout(timer);
      }
      await persistState(env, state, w.id);
    }
  }
};
var entry_default = {
  async fetch(request, env, ctx) {
    return secured(await handler.fetch(request, env, ctx));
  },
  scheduled: /* @__PURE__ */ __name((event, env, ctx) => handler.scheduled(event, env, ctx), "scheduled")
};
export {
  entry_default as default
};
//# sourceMappingURL=worker.js.map
