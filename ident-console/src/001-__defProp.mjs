var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// patched.mjs
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var __defProp22 = Object.defineProperty;
var __name22 = /* @__PURE__ */ __name2((target, value) => __defProp22(target, "name", { value, configurable: true }), "__name");
var __defProp222 = Object.defineProperty;
var __name222 = /* @__PURE__ */ __name22((target, value) => __defProp222(target, "name", { value, configurable: true }), "__name");
var __defProp2222 = Object.defineProperty;
var __name2222 = /* @__PURE__ */ __name222((target, value) => __defProp2222(target, "name", { value, configurable: true }), "__name");
var __defProp22222 = Object.defineProperty;
var __name22222 = /* @__PURE__ */ __name2222((target, value) => __defProp22222(target, "name", { value, configurable: true }), "__name");
var __defProp222222 = Object.defineProperty;
var __name222222 = /* @__PURE__ */ __name22222((target, value) => __defProp222222(target, "name", { value, configurable: true }), "__name");
var __defProp2222222 = Object.defineProperty;
var __name2222222 = /* @__PURE__ */ __name222222((target, value) => __defProp2222222(target, "name", { value, configurable: true }), "__name");
var __defProp22222222 = Object.defineProperty;
var __name22222222 = /* @__PURE__ */ __name2222222((target, value) => __defProp22222222(target, "name", { value, configurable: true }), "__name");
var __defProp222222222 = Object.defineProperty;
var __name222222222 = /* @__PURE__ */ __name22222222((target, value) => __defProp222222222(target, "name", { value, configurable: true }), "__name");
var __defProp2222222222 = Object.defineProperty;
var __name2222222222 = /* @__PURE__ */ __name222222222((target, value) => __defProp2222222222(target, "name", { value, configurable: true }), "__name");
var __create = Object.create;
var __defProp22222222222 = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = /* @__PURE__ */ __name2222222222((cb, mod) => /* @__PURE__ */ __name2222222222(/* @__PURE__ */ __name222222222(/* @__PURE__ */ __name22222222(/* @__PURE__ */ __name2222222(/* @__PURE__ */ __name222222(/* @__PURE__ */ __name22222(/* @__PURE__ */ __name2222(/* @__PURE__ */ __name222(/* @__PURE__ */ __name22(/* @__PURE__ */ __name2(/* @__PURE__ */ __name(function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
}, "__require"), "__require"), "__require"), "__require"), "__require"), "__require"), "__require"), "__require"), "__require"), "__require"), "__require"), "__commonJS");
var __copyProps = /* @__PURE__ */ __name2222222222((to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp22222222222(to, key, { get: /* @__PURE__ */ __name222222222(() => from[key], "get"), enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
}, "__copyProps");
var __toESM = /* @__PURE__ */ __name2222222222((mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp22222222222(target, "default", { value: mod, enumerable: true }) : target,
  mod
)), "__toESM");
var require_buffer = __commonJS({
  "worker/shims/buffer.js"(exports, module) {
    "use strict";
    if (typeof globalThis.Buffer === "undefined") {
      let wrap = /* @__PURE__ */ __name2222222222(function(bytes2) {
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
      }, "wrap"), from = /* @__PURE__ */ __name2222222222(function(value, encoding) {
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
        isBuffer: /* @__PURE__ */ __name222222222((b) => b instanceof Uint8Array, "isBuffer")
      };
    }
    module.exports = globalThis.Buffer;
  }
});
var require_diff = __commonJS({
  "src/diff.js"(exports, module) {
    "use strict";
    var flat = /* @__PURE__ */ __name2222222222((v, path = "", out = {}) => {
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
    var same2 = /* @__PURE__ */ __name2222222222((a, b) => JSON.stringify(a) === JSON.stringify(b), "same2");
    var edgeKey = /* @__PURE__ */ __name2222222222((e) => `${e.from} > ${e.to}${e.port ? " [" + e.port + "]" : ""}`, "edgeKey");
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
    __name22(diffGraphs, "diffGraphs");
    __name222(diffGraphs, "diffGraphs");
    __name2222(diffGraphs, "diffGraphs");
    __name22222(diffGraphs, "diffGraphs");
    __name222222(diffGraphs, "diffGraphs");
    __name2222222(diffGraphs, "diffGraphs");
    __name22222222(diffGraphs, "diffGraphs");
    __name222222222(diffGraphs, "diffGraphs");
    __name2222222222(diffGraphs, "diffGraphs");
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
      return { length: n, toString: /* @__PURE__ */ __name222222222(() => hex2, "toString") };
    }
    __name(randomBytes, "randomBytes");
    __name2(randomBytes, "randomBytes");
    __name22(randomBytes, "randomBytes");
    __name222(randomBytes, "randomBytes");
    __name2222(randomBytes, "randomBytes");
    __name22222(randomBytes, "randomBytes");
    __name222222(randomBytes, "randomBytes");
    __name2222222(randomBytes, "randomBytes");
    __name22222222(randomBytes, "randomBytes");
    __name222222222(randomBytes, "randomBytes");
    __name2222222222(randomBytes, "randomBytes");
    function randomUUID() {
      return crypto.randomUUID();
    }
    __name(randomUUID, "randomUUID");
    __name2(randomUUID, "randomUUID");
    __name22(randomUUID, "randomUUID");
    __name222(randomUUID, "randomUUID");
    __name2222(randomUUID, "randomUUID");
    __name22222(randomUUID, "randomUUID");
    __name222222(randomUUID, "randomUUID");
    __name2222222(randomUUID, "randomUUID");
    __name22222222(randomUUID, "randomUUID");
    __name222222222(randomUUID, "randomUUID");
    __name2222222222(randomUUID, "randomUUID");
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
    __name22(validateGraph, "validateGraph");
    __name222(validateGraph, "validateGraph");
    __name2222(validateGraph, "validateGraph");
    __name22222(validateGraph, "validateGraph");
    __name222222(validateGraph, "validateGraph");
    __name2222222(validateGraph, "validateGraph");
    __name22222222(validateGraph, "validateGraph");
    __name222222222(validateGraph, "validateGraph");
    __name2222222222(validateGraph, "validateGraph");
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
    __name22(reachable, "reachable");
    __name222(reachable, "reachable");
    __name2222(reachable, "reachable");
    __name22222(reachable, "reachable");
    __name222222(reachable, "reachable");
    __name2222222(reachable, "reachable");
    __name22222222(reachable, "reachable");
    __name222222222(reachable, "reachable");
    __name2222222222(reachable, "reachable");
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
    __name22(parsePath, "parsePath");
    __name222(parsePath, "parsePath");
    __name2222(parsePath, "parsePath");
    __name22222(parsePath, "parsePath");
    __name222222(parsePath, "parsePath");
    __name2222222(parsePath, "parsePath");
    __name22222222(parsePath, "parsePath");
    __name222222222(parsePath, "parsePath");
    __name2222222222(parsePath, "parsePath");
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
    __name22(get, "get");
    __name222(get, "get");
    __name2222(get, "get");
    __name22222(get, "get");
    __name222222(get, "get");
    __name2222222(get, "get");
    __name22222222(get, "get");
    __name222222222(get, "get");
    __name2222222222(get, "get");
    function stringify(v) {
      if (v === void 0 || v === null)
        return "";
      if (typeof v === "object")
        return JSON.stringify(v);
      return String(v);
    }
    __name(stringify, "stringify");
    __name2(stringify, "stringify");
    __name22(stringify, "stringify");
    __name222(stringify, "stringify");
    __name2222(stringify, "stringify");
    __name22222(stringify, "stringify");
    __name222222(stringify, "stringify");
    __name2222222(stringify, "stringify");
    __name22222222(stringify, "stringify");
    __name222222222(stringify, "stringify");
    __name2222222222(stringify, "stringify");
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
    __name22(render2, "render2");
    __name222(render2, "render2");
    __name2222(render2, "render2");
    __name22222(render2, "render2");
    __name222222(render2, "render2");
    __name2222222(render2, "render2");
    __name22222222(render2, "render2");
    __name222222222(render2, "render2");
    __name2222222222(render2, "render2");
    module.exports = { render: render2, get, stringify };
  }
});
var require_executor = __commonJS({
  "src/executor.js"(exports, module) {
    "use strict";
    var crypto2 = require_crypto();
    var { render: render2 } = require_template();
    var { reachable } = require_graph();
    var realSleep = /* @__PURE__ */ __name2222222222((ms) => new Promise((r) => setTimeout(r, ms)), "realSleep");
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
    __name22(redactDeep, "redactDeep");
    __name222(redactDeep, "redactDeep");
    __name2222(redactDeep, "redactDeep");
    __name22222(redactDeep, "redactDeep");
    __name222222(redactDeep, "redactDeep");
    __name2222222(redactDeep, "redactDeep");
    __name22222222(redactDeep, "redactDeep");
    __name222222222(redactDeep, "redactDeep");
    __name2222222222(redactDeep, "redactDeep");
    function clip(v, max = 2e4) {
      const s = JSON.stringify(v);
      if (s === void 0 || s.length <= max)
        return v;
      return { truncated: true, preview: s.slice(0, max) };
    }
    __name(clip, "clip");
    __name2(clip, "clip");
    __name22(clip, "clip");
    __name222(clip, "clip");
    __name2222(clip, "clip");
    __name22222(clip, "clip");
    __name222222(clip, "clip");
    __name2222222(clip, "clip");
    __name22222222(clip, "clip");
    __name222222222(clip, "clip");
    __name2222222222(clip, "clip");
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
    __name22(withTimeout, "withTimeout");
    __name222(withTimeout, "withTimeout");
    __name2222(withTimeout, "withTimeout");
    __name22222(withTimeout, "withTimeout");
    __name222222(withTimeout, "withTimeout");
    __name2222222(withTimeout, "withTimeout");
    __name22222222(withTimeout, "withTimeout");
    __name222222222(withTimeout, "withTimeout");
    __name2222222222(withTimeout, "withTimeout");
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
    __name22(renderNode, "renderNode");
    __name222(renderNode, "renderNode");
    __name2222(renderNode, "renderNode");
    __name22222(renderNode, "renderNode");
    __name222222(renderNode, "renderNode");
    __name2222222(renderNode, "renderNode");
    __name22222222(renderNode, "renderNode");
    __name222222222(renderNode, "renderNode");
    __name2222222222(renderNode, "renderNode");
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
    __name22(dryWrap, "dryWrap");
    __name222(dryWrap, "dryWrap");
    __name2222(dryWrap, "dryWrap");
    __name22222(dryWrap, "dryWrap");
    __name222222(dryWrap, "dryWrap");
    __name2222222(dryWrap, "dryWrap");
    __name22222222(dryWrap, "dryWrap");
    __name222222222(dryWrap, "dryWrap");
    __name2222222222(dryWrap, "dryWrap");
    async function execute({ run, graph, startNodeId, registry, dryRun = false, engine = null, depth = 0, secrets = {}, smtp, sleep = realSleep, allowPrivate = false, onUpdate = /* @__PURE__ */ __name2222222222(() => {
    }, "onUpdate"), prior = null, agentResume = null, now = /* @__PURE__ */ __name2222222222(() => Date.now(), "now") }) {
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
      const decide = /* @__PURE__ */ __name2222222222((e, isLive, out) => {
        decided.set(e.to, decided.get(e.to) + 1);
        if (isLive) {
          live.set(e.to, live.get(e.to) + 1);
          lastOut.set(e.to, out);
        }
        if (decided.get(e.to) === incoming.get(e.to).length)
          queue.push(e.to);
      }, "decide");
      const route = /* @__PURE__ */ __name2222222222((id, port, out, anyLive) => {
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
              result = await withTimeout((signal) => conn.run(params, ctx, { signal, allowPrivate, sleep, registry, engine, depth, dryRun, resume: agentResume && agentResume.nodeId === id ? agentResume : null, redact: /* @__PURE__ */ __name222222222((v) => redactDeep(v, secretValues), "redact") }), node.timeoutMs || conn.defaultTimeoutMs || 3e4);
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
    __name22(execute, "execute");
    __name222(execute, "execute");
    __name2222(execute, "execute");
    __name22222(execute, "execute");
    __name222222(execute, "execute");
    __name2222222(execute, "execute");
    __name22222222(execute, "execute");
    __name222222222(execute, "execute");
    __name2222222222(execute, "execute");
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
    __name22(parseField, "parseField");
    __name222(parseField, "parseField");
    __name2222(parseField, "parseField");
    __name22222(parseField, "parseField");
    __name222222(parseField, "parseField");
    __name2222222(parseField, "parseField");
    __name22222222(parseField, "parseField");
    __name222222222(parseField, "parseField");
    __name2222222222(parseField, "parseField");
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
    __name22(parse, "parse");
    __name222(parse, "parse");
    __name2222(parse, "parse");
    __name22222(parse, "parse");
    __name222222(parse, "parse");
    __name2222222(parse, "parse");
    __name22222222(parse, "parse");
    __name222222222(parse, "parse");
    __name2222222222(parse, "parse");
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
    __name22(parts, "parts");
    __name222(parts, "parts");
    __name2222(parts, "parts");
    __name22222(parts, "parts");
    __name222222(parts, "parts");
    __name2222222(parts, "parts");
    __name22222222(parts, "parts");
    __name222222222(parts, "parts");
    __name2222222222(parts, "parts");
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
    __name22(matches, "matches");
    __name222(matches, "matches");
    __name2222(matches, "matches");
    __name22222(matches, "matches");
    __name222222(matches, "matches");
    __name2222222(matches, "matches");
    __name22222222(matches, "matches");
    __name222222222(matches, "matches");
    __name2222222222(matches, "matches");
    module.exports = { parse, matches };
  }
});
var require_core = __commonJS({
  "src/connectors/core.js"(exports, module) {
    "use strict";
    var { get } = require_template();
    var trig = /* @__PURE__ */ __name2222222222((type, validate2) => ({ type, validate: validate2 || (() => []), async run(p, ctx) {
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
    __name22(compare, "compare");
    __name222(compare, "compare");
    __name2222(compare, "compare");
    __name22222(compare, "compare");
    __name222222(compare, "compare");
    __name2222222(compare, "compare");
    __name22222222(compare, "compare");
    __name222222222(compare, "compare");
    __name2222222222(compare, "compare");
    var OPS = ["eq", "neq", "contains", "startsWith", "gt", "gte", "lt", "lte", "exists", "truthy"];
    var sleepDefault = /* @__PURE__ */ __name2222222222((ms) => new Promise((r) => setTimeout(r, ms)), "sleepDefault");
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
      async run(p, ctx, { registry, signal, allowPrivate, sleep = sleepDefault, redact = /* @__PURE__ */ __name2222222222((v) => v, "redact") }) {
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
      validate: /* @__PURE__ */ __name222222222((p) => typeof p.title === "string" && p.title ? [] : ["params.title is required"], "validate"),
      async run(p) {
        return { pause: { kind: "approval", title: String(p.title), message: p.message === void 0 ? "" : String(p.message), assignee: p.assignee === void 0 ? "" : String(p.assignee) } };
      }
    };
    var flowCall = {
      type: "flow.call",
      validate: /* @__PURE__ */ __name222222222((p) => typeof p.workflow === "string" && p.workflow ? p.payload !== void 0 && (typeof p.payload !== "object" || p.payload === null) ? ["params.payload must be an object"] : [] : ["params.workflow (id or name) is required"], "validate"),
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
      validate: /* @__PURE__ */ __name222222222((p) => p.timeoutMinutes !== void 0 && !(Number(p.timeoutMinutes) > 0 && Number(p.timeoutMinutes) <= 43200) ? ["params.timeoutMinutes must be 1 to 43200"] : [], "validate"),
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
        validate: /* @__PURE__ */ __name222222222((p) => OPS.includes(p.op) ? [] : [`params.op must be one of ${OPS.join(", ")}`], "validate"),
        async run(p) {
          const r = compare(p.left, p.op, p.right);
          return { output: { result: r }, port: r ? "true" : "false" };
        }
      },
      {
        type: "logic.set",
        validate: /* @__PURE__ */ __name222222222((p) => p.values && typeof p.values === "object" ? [] : ["params.values must be an object"], "validate"),
        async run(p) {
          return { output: { ...p.values } };
        }
      },
      {
        type: "logic.delay",
        validate: /* @__PURE__ */ __name222222222((p) => Number(p.ms) >= 0 && Number(p.ms) <= 6e4 ? [] : ["params.ms must be 0-60000"], "validate"),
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
    var bad2 = /* @__PURE__ */ __name2222222222((msg) => Object.assign(new Error(msg), { retryable: false }), "bad2");
    var arr = /* @__PURE__ */ __name2222222222((v, name = "items") => {
      if (!Array.isArray(v))
        throw bad2(`${name} must be an array`);
      return v;
    }, "arr");
    var num = /* @__PURE__ */ __name2222222222((v) => {
      const n = Number(v);
      if (Number.isNaN(n))
        throw bad2(`not a number: ${JSON.stringify(v)}`);
      return n;
    }, "num");
    var must = /* @__PURE__ */ __name2222222222((key, kind) => (p) => p[key] !== void 0 && (!kind || typeof p[key] === kind) ? [] : [`params.${key} is required`], "must");
    var node = /* @__PURE__ */ __name2222222222((type, validate2, run, raw) => ({ type, validate: validate2, ...raw ? { raw } : {}, run: /* @__PURE__ */ __name222222222(async (p, ctx, o) => ({ output: await run(p, ctx, o) }), "run") }), "node");
    var perItem = /* @__PURE__ */ __name2222222222((tpl, item, index, ctx) => render2(tpl, { ...ctx, item, index }), "perItem");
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
    function fmtDate(d, f) {
      const p = /* @__PURE__ */ __name2222222222((n, l = 2) => String(n).padStart(l, "0"), "p");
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
    module.exports = [
      {
        type: "logic.switch",
        validate: /* @__PURE__ */ __name222222222((p) => Array.isArray(p.cases) && p.cases.length && p.cases.every((c) => c && typeof c.port === "string") ? [] : ["params.cases must be a list of { value, port }"], "validate"),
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
        const key = /* @__PURE__ */ __name2222222222((x) => p.by ? get(x, p.by) : x, "key");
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
        const one = /* @__PURE__ */ __name2222222222((o) => Object.fromEntries(keys.map((k) => [k, get(o, k)]).filter(([, v]) => v !== void 0)), "one");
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
        const r = { add: /* @__PURE__ */ __name222222222(() => a + b, "add"), sub: /* @__PURE__ */ __name222222222(() => a - b, "sub"), mul: /* @__PURE__ */ __name222222222(() => a * b, "mul"), div: /* @__PURE__ */ __name222222222(() => {
          if (b === 0)
            throw bad2("division by zero");
          return a / b;
        }, "div"), mod: /* @__PURE__ */ __name222222222(() => a % b, "mod"), pow: /* @__PURE__ */ __name222222222(() => a ** b, "pow"), round: /* @__PURE__ */ __name222222222(() => Math.round(a * 10 ** (b || 0)) / 10 ** (b || 0), "round"), floor: /* @__PURE__ */ __name222222222(() => Math.floor(a), "floor"), ceil: /* @__PURE__ */ __name222222222(() => Math.ceil(a), "ceil"), abs: /* @__PURE__ */ __name222222222(() => Math.abs(a), "abs"), min: /* @__PURE__ */ __name222222222(() => Math.min(a, b), "min"), max: /* @__PURE__ */ __name222222222(() => Math.max(a, b), "max") }[p.op];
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
        const b64 = /* @__PURE__ */ __name2222222222((str) => typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(str, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(str))), "b64");
        const unb64 = /* @__PURE__ */ __name2222222222((str) => typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(str, "base64").toString("utf8") : decodeURIComponent(escape(atob(str))), "unb64");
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
        const esc = /* @__PURE__ */ __name2222222222((v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), "esc");
        const cell = /* @__PURE__ */ __name2222222222((v) => v !== null && typeof v === "object" ? JSON.stringify(v) : v, "cell");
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
          const cell = /* @__PURE__ */ __name2222222222((v) => {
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