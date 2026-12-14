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
    __name22222222222(parsePath, "parsePath");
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
    __name22222222222(get, "get");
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
    __name22222222222(stringify, "stringify");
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
    __name22222222222(render2, "render2");
    module.exports = { render: render2, get, stringify };
  }
});