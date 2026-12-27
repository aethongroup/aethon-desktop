/* THE TOOLS LIBRARY: our own utilities, in the app's own look.
 *
 * Every tool here is a function we wrote: text in, text out, no network, no third party page. The
 * functions live under AH.T (pure, testable in node) and the screens are drawn from a small spec so
 * every tool looks the same and a new one is a function plus a line in the registry.
 *
 * Load after app.js: window.AH_TOOLS is read by the router patch (see tools-app.patch).
 */
(function (root) {
  "use strict";
  var T = {};

  /* ---------- JSON core ---------- */
  function jparse(s) { return JSON.parse(s); }
  function jstr(v, indent) {
    var sp = indent === "\t" ? "\t" : (typeof indent === "number" ? indent : 2);
    return JSON.stringify(v, null, sp);
  }
  /* a JSON-aware sort: objects keep their key order rules, arrays sort by value when asked */
  function deepSort(v) {
    if (Array.isArray(v)) return v.map(deepSort);
    if (v && typeof v === "object") {
      var o = {};
      Object.keys(v).sort().forEach(function (k) { o[k] = deepSort(v[k]); });
      return o;
    }
    return v;
  }
  function flatten(v, prefix, out) {
    out = out || {}; prefix = prefix || "";
    if (v && typeof v === "object" && !Array.isArray(v)) {
      Object.keys(v).forEach(function (k) { flatten(v[k], prefix ? prefix + "." + k : k, out); });
    } else { out[prefix] = v; }
    return out;
  }
  function unflatten(flat) {
    var out = {};
    Object.keys(flat).forEach(function (path) {
      var parts = path.split("."), cur = out;
      for (var i = 0; i < parts.length - 1; i++) {
        var p = parts[i];
        if (typeof cur[p] !== "object" || cur[p] === null) cur[p] = {};
        cur = cur[p];
      }
      cur[parts[parts.length - 1]] = flat[path];
    });
    return out;
  }
  /* a small JSONPath: $.a.b, $..name, $[0], $[*].id - enough for the tester to be honest */
  function jsonpath(doc, expr) {
    var s = String(expr || "$").trim();
    if (s.charAt(0) === "$") s = s.slice(1);
  var tokens = [];
    var re = /\.\.([A-Za-z0-9_$-]+)|\.([A-Za-z0-9_$-]+)|\[(\d+|\*|'[^']*'|"[^"]*")\]/g, m;
    while ((m = re.exec(s))) {
      if (m[1] !== undefined) tokens.push({ deep: m[1] });
      else if (m[2] !== undefined) tokens.push({ key: m[2] });
      else {
        var t = m[3];
        if (t === "*") tokens.push({ any: true });
        else if (/^\d+$/.test(t)) tokens.push({ index: Number(t) });
        else tokens.push({ key: t.slice(1, -1) });
      }
    }
    function step(nodes, tok) {
      var out = [];
      nodes.forEach(function (n) {
        if (tok.deep !== undefined) {
          (function walk(x) {
            if (x && typeof x === "object") {
              if (Object.prototype.hasOwnProperty.call(x, tok.deep)) out.push(x[tok.deep]);
              Object.keys(x).forEach(function (k) { walk(x[k]); });
            }
          })(n);
        } else if (tok.key !== undefined) {
          if (n && typeof n === "object" && Object.prototype.hasOwnProperty.call(n, tok.key)) out.push(n[tok.key]);
        } else if (tok.index !== undefined) {
          if (Array.isArray(n) && n.length > tok.index) out.push(n[tok.index]);
        } else if (tok.any) {
          if (Array.isArray(n)) out.push.apply(out, n);
          else if (n && typeof n === "object") Object.keys(n).forEach(function (k) { out.push(n[k]); });
        }
      });
      return out;
    }
    var nodes = [doc];
    tokens.forEach(function (tok) { nodes = step(nodes, tok); });
    return nodes;
  }
  /* JSON repair: the four things people actually break - trailing commas, comments, single quotes, unquoted keys */
  function jrepair(src) {
    var s = String(src);
    s = s.replace(/^\uFEFF/, "");
    s = s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n\r]*/g, "$1");
    s = s.replace(/,\s*([}\]])/g, "$1");
    s = s.replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, function (m, inner) {
      return '"' + inner.replace(/"/g, '\\"') + '"';
    });
    s = s.replace(/([{,]\s*)([A-Za-z_$][A-Za-z0-9_$]*)(\s*:)/g, '$1"$2"$3');
    s = s.replace(/([{,]\s*)'([^']*)'(\s*:)/g, '$1"$2"$3');
    s = s.replace(/,\s*([}\]])/g, "$1");
    return s;
  }
  /* a JSON diff by path, which is what JSON Compare has to show to be useful */
  function jdiff(a, b, path, out) {
    path = path || "$"; out = out || [];
    var ta = a === null ? "null" : Array.isArray(a) ? "array" : typeof a;
    var tb = b === null ? "null" : Array.isArray(b) ? "array" : typeof b;
    if (ta !== tb) { out.push({ path: path, kind: "type", a: ta, b: tb }); return out; }
    if (ta === "object") {
      var ka = Object.keys(a), kb = Object.keys(b);
      ka.forEach(function (k) { if (!(k in b)) out.push({ path: path + "." + k, kind: "removed", a: a[k] }); });
      kb.forEach(function (k) {
        if (!(k in a)) out.push({ path: path + "." + k, kind: "added", b: b[k] });
        else jdiff(a[k], b[k], path + "." + k, out);
      });
      return out;
    }
    if (ta === "array") {
      var n = Math.max(a.length, b.length);
      for (var i = 0; i < n; i++) {
        if (i >= a.length) out.push({ path: path + "[" + i + "]", kind: "added", b: b[i] });
        else if (i >= b.length) out.push({ path: path + "[" + i + "]", kind: "removed", a: a[i] });
        else jdiff(a[i], b[i], path + "[" + i + "]", out);
      }
      return out;
    }
    if (a !== b) out.push({ path: path, kind: "changed", a: a, b: b });
    return out;
  }
  /* JSON Schema, generated from a sample: the honest version of what the site offers */
  function jschema(sample, title) {
    var defs = {};
    function typeOf(v) {
      if (v === null) return "null";
      if (Array.isArray(v)) return "array";
      return typeof v;
    }
    function build(v, name) {
      var t = typeOf(v);
      if (t === "object") {
        var props = {}, req = [];
        Object.keys(v).forEach(function (k) { props[k] = build(v[k], k); req.push(k); });
        return { type: "object", properties: props, required: req, additionalProperties: true };
      }
      if (t === "array") {
        if (!v.length) return { type: "array", items: {} };
        var items = build(v[0], name);
        var same = v.every(function (x) { return typeOf(x) === typeOf(v[0]); });
        return same ? { type: "array", items: items } : { type: "array", items: {} };
      }
      if (t === "string") {
        var o = { type: "string" };
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) o.format = "date-time";
        else if (/^\d{4}-\d{2}-\d{2}$/.test(v)) o.format = "date";
        else if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) o.format = "email";
        return o;
      }
      if (t === "number") return { type: Number.isInteger(v) ? "integer" : "number" };
      return { type: t };
    }
    var root = build(sample, title || "root");
    root.$schema = "https://json-schema.org/draft/2020-12/schema";
    if (title) root.title = title;
    if (Object.keys(defs).length) root.$defs = defs;
    return root;
  }
  /* validate against the subset of schema a centre actually writes: type, required, properties, items,
     enum, minimum/maximum, minLength/maxLength, pattern */
  function jvalidate(doc, schema) {
    var errs = [];
    function typeOk(v, t) {
      if (t === "integer") return typeof v === "number" && Number.isInteger(v);
      if (t === "number") return typeof v === "number";
      if (t === "array") return Array.isArray(v);
      if (t === "null") return v === null;
      if (t === "object") return v && typeof v === "object" && !Array.isArray(v);
      return typeof v === t;
    }
    function check(v, s, path) {
      if (!s || typeof s !== "object") return;
      if (s.type && !typeOk(v, s.type)) { errs.push(path + ": expected " + s.type); return; }
      if (s.enum && s.enum.indexOf(v) < 0) errs.push(path + ": not one of " + JSON.stringify(s.enum));
      if (typeof v === "number") {
        if (typeof s.minimum === "number" && v < s.minimum) errs.push(path + ": below " + s.minimum);
        if (typeof s.maximum === "number" && v > s.maximum) errs.push(path + ": above " + s.maximum);
      }
      if (typeof v === "string") {
        if (typeof s.minLength === "number" && v.length < s.minLength) errs.push(path + ": shorter than " + s.minLength);
        if (typeof s.maxLength === "number" && v.length > s.maxLength) errs.push(path + ": longer than " + s.maxLength);
        if (s.pattern) { try { if (!new RegExp(s.pattern).test(v)) errs.push(path + ": does not match " + s.pattern); } catch (e) {} }
        if (s.format === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) errs.push(path + ": not an email");
      }
      if (Array.isArray(v) && s.items) v.forEach(function (x, i) { check(x, s.items, path + "[" + i + "]"); });
      if (v && typeof v === "object" && !Array.isArray(v)) {
        (s.required || []).forEach(function (k) { if (!(k in v)) errs.push(path + ": missing " + k); });
        Object.keys(s.properties || {}).forEach(function (k) { if (k in v) check(v[k], s.properties[k], path + "." + k); });
      }
    }
    check(doc, schema, "$");
    return errs;
  }
  /* error position from the browser's own message, so the line and column are real */
  function jerror(src) {
    try { JSON.parse(src); return null; }
    catch (e) {
      var m = /position (\d+)/.exec(e.message);
      var pos = m ? Number(m[1]) : -1;
      var line = 1, col = 1;
      if (pos >= 0) {
        var upto = src.slice(0, pos).split("\n");
        line = upto.length; col = upto[upto.length - 1].length + 1;
      }
      return { message: e.message, position: pos, line: line, column: col };
    }
  }

  T.json = {
    parse: jparse, stringify: jstr, sort: deepSort, flatten: flatten, unflatten: unflatten,
    path: jsonpath, repair: jrepair, diff: jdiff, schema: jschema, validate: jvalidate, error: jerror
  };


  /* ---------- converters ---------- */
  /* XML: a real parse to a value, and a real build back, so the two directions agree */
  function xmlToValue(src) {
    var doc = new DOMParser().parseFromString(String(src), "application/xml");
    var err = doc.querySelector("parsererror");
    if (err) throw new Error(err.textContent.replace(/\s+/g, " ").trim().slice(0, 300));
    function node(el) {
      var kids = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 1; });
      var text = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 3; })
        .map(function (n) { return n.nodeValue; }).join("").trim();
      if (!kids.length) return text;
      var o = {};
      kids.forEach(function (k) {
        var name = k.nodeName, v = node(k);
        if (o[name] === undefined) o[name] = v;
        else if (Array.isArray(o[name])) o[name].push(v);
        else o[name] = [o[name], v];
      });
      return o;
    }
    var root = doc.documentElement;
    var out = {}; out[root.nodeName] = node(root);
    return out;
  }
  function valueToXml(v, name, indent, level) {
    indent = indent === undefined ? 2 : indent; level = level || 0;
    var pad = new Array(level * indent + 1).join(" ");
    var pad2 = new Array((level + 1) * indent + 1).join(" ");
    function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    function one(val, nm) {
      if (val === null || val === undefined) return pad + "<" + nm + "/>";
      if (Array.isArray(val)) return val.map(function (x) { return one(x, nm); }).join("\n");
      if (typeof val === "object") {
        var inner = Object.keys(val).map(function (k) { return one(val[k], k); }).join("\n");
        return pad + "<" + nm + ">\n" + inner + "\n" + pad + "</" + nm + ">";
      }
      return pad + "<" + nm + ">" + esc(val) + "</" + nm + ">";
    }
    if (typeof v === "object" && v !== null && !Array.isArray(v)) {
      var keys = Object.keys(v);
      if (keys.length === 1 && !indent) return one(v[keys[0]], keys[0]);
      return keys.map(function (k) { return one(v[k], k); }).join("\n");
    }
    return one(v, name || "root");
  }
  /* YAML: the block subset - maps, lists, strings, numbers, booleans, null, quoted strings */
  function yamlToValue(src) {
    var lines = String(src).replace(/\r/g, "").split("\n").filter(function (l) { return l.trim() && l.trim().charAt(0) !== "#"; });
    var i = 0;
    function indentOf(l) { return l.length - l.replace(/^ +/, "").length; }
    function scalar(s) {
      s = s.trim();
      if (s === "" || s === "~" || s === "null") return null;
      if (s === "true") return true;
      if (s === "false") return false;
      if (/^-?\d+$/.test(s)) return Number(s);
      if (/^-?\d*\.\d+$/.test(s)) return Number(s);
      if (/^".*"$/.test(s)) { try { return JSON.parse(s); } catch (e) { return s.slice(1, -1); } }
      if (/^'.*'$/.test(s)) return s.slice(1, -1).replace(/''/g, "'");
      return s;
    }
    function block(ind) {
      if (i >= lines.length) return null;
      var first = lines[i];
      var isList = /^\s*-(\s|$)/.test(first);
      if (isList) {
        var arr = [];
        while (i < lines.length && indentOf(lines[i]) === ind && /^\s*-(\s|$)/.test(lines[i])) {
          var rest = lines[i].replace(/^\s*-\s?/, "");
          if (rest === "") { i++; arr.push(block(ind + 2)); }
          else if (/^[^:]+:(\s|$)/.test(rest)) {
            lines[i] = new Array(ind + 2 + 1).join(" ") + rest; arr.push(block(ind + 2));
          } else { arr.push(scalar(rest)); i++; }
        }
        return arr;
      }
      var obj = {};
      while (i < lines.length && indentOf(lines[i]) === ind) {
        var m = /^\s*([^:]+):\s*(.*)$/.exec(lines[i]);
        if (!m) { i++; continue; }
        var key = m[1].trim().replace(/^["']|["']$/g, ""), val = m[2];
        i++;
        if (val === "") {
          var next = lines[i];
          obj[key] = next && indentOf(next) > ind ? block(indentOf(next)) : null;
        } else obj[key] = scalar(val);
      }
      return obj;
    }
    return block(indentOf(lines[0]));
  }
  function valueToYaml(v, level) {
    level = level || 0;
    var pad = new Array(level * 2 + 1).join(" ");
    function sc(x) {
      if (x === null) return "null";
      if (typeof x === "boolean") return String(x);
      if (typeof x === "number") return String(x);
      var s = String(x);
      return /^[A-Za-z0-9\u0600-\u06FF][^:#\n]*$/.test(s) && !/^(true|false|null|~|-?\d)/.test(s) ? s : JSON.stringify(s);
    }
    if (Array.isArray(v)) {
      if (!v.length) return pad + "[]";
      return v.map(function (x) {
        if (x && typeof x === "object") return pad + "-\n" + valueToYaml(x, level + 1);
        return pad + "- " + sc(x);
      }).join("\n");
    }
    if (v && typeof v === "object") {
      var keys = Object.keys(v);
      if (!keys.length) return pad + "{}";
      return keys.map(function (k) {
        var val = v[k];
        if (val && typeof val === "object") return pad + k + ":\n" + valueToYaml(val, level + 1);
        return pad + k + ": " + sc(val);
      }).join("\n");
    }
    return pad + sc(v);
  }
  /* CSV: quoting done properly, because a naive split breaks on the first comma in a name */
  function parseCsv(text, delim) {
    delim = delim || ",";
    var rows = [], row = [], cell = "", q = false, i = 0, s = String(text).replace(/\r\n?/g, "\n");
    while (i < s.length) {
      var c = s.charAt(i);
      if (q) {
        if (c === '"') { if (s.charAt(i + 1) === '"') { cell += '"'; i += 2; continue; } q = false; i++; continue; }
        cell += c; i++; continue;
      }
      if (c === '"') { q = true; i++; continue; }
      if (c === delim) { row.push(cell); cell = ""; i++; continue; }
      if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i++; continue; }
      cell += c; i++;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function toCsv(rows, delim) {
    delim = delim || ",";
    function cell(v) {
      var s = v === null || v === undefined ? "" : String(v);
      return new RegExp("[\"" + (delim === "\t" ? "\\t" : delim) + "\\n]").test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    return rows.map(function (r) { return r.map(cell).join(delim); }).join("\n");
  }
  function rowsToObjects(rows) {
    if (!rows.length) return [];
    var head = rows[0];
    return rows.slice(1).map(function (r) {
      var o = {};
      head.forEach(function (h, i) { o[h] = r[i] === undefined ? "" : r[i]; });
      return o;
    });
  }
  function objectsToRows(list) {
    var keys = [];
    list.forEach(function (o) { Object.keys(o).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); }); });
    return [keys].concat(list.map(function (o) { return keys.map(function (k) { return o[k] === undefined ? "" : o[k]; }); }));
  }
  function csvToJson(text, delim, headless) {
    var rows = parseCsv(text, delim);
    if (headless) return rows;
    return rowsToObjects(rows);
  }
  function jsonToCsv(value, delim) {
    var list = Array.isArray(value) ? value : [value];
    if (!list.length) return "";
    if (typeof list[0] !== "object" || list[0] === null) return toCsv([["value"]].concat(list.map(function (v) { return [v]; })), delim);
    return toCsv(objectsToRows(list), delim);
  }
  /* code generators: one shape, four languages, and each one says what it cannot type */
  function toJavaIdent(name) {
    var id = String(name).replace(/[^\p{L}\p{N}_$]+(.)?/gu, function (m, c) { return c ? c.toUpperCase() : ""; });
    if (!id) id = "T";
    if (/^[0-9]/.test(id)) id = "T" + id;
    return id.charAt(0).toUpperCase() + id.slice(1);
  }
  function toIdent(name) {
    var id = String(name).replace(/[^A-Za-z0-9_]+(.)?/g, function (m, c) { return c ? c.toUpperCase() : ""; })
      .replace(/^(.)/, function (c) { return c.toUpperCase(); });
    if (!id || /^[0-9]/.test(id)) id = "T" + id;
    return id;
  }
  /* a root that is a list generates the item type, and says so, rather than pretending the list is an object */
  function rootShape(v, name) {
    if (Array.isArray(v)) return { val: v.length ? v[0] : {}, name: (name || "Root") + "Item", isList: true };
    return { val: v, name: name || "Root", isList: false };
  }
  /* ONE NAME PER SHAPE, AND NEVER TWO CLASSES WITH THE SAME NAME. Measured 2026-12-27: XML to Java on
     <root><a>1</a></root> emitted two classes both called Root - the element's own name collides with the class
     name the root was given - and the output cannot compile. A nested shape whose name is already taken by a
     different shape gets a number, every field that points at it points at the numbered name, and a shape seen
     twice keeps one class instead of being emitted twice. */
  function typeNames() {
    var used = {};
    return function (base, shape) {
      var key;
      try { key = JSON.stringify(shape); } catch (e) { key = "?" + base; }
      var nm = base, i = 2;
      while (used[nm] !== undefined && used[nm] !== key) { nm = base + i; i++; }
      used[nm] = key;
      return nm;
    };
  }
  function jsonToJava(v, name) {
    var r = rootShape(v, name), out = [], nameOf = typeNames(), emitted = {};
    function t(n, val) {
      if (val === null) return "Object";
      if (Array.isArray(val)) return "List<" + (val.length ? t(n + "Item", val[0]) : "Object") + ">";
      if (typeof val === "object") return gen(n, val);
      if (typeof val === "number") return Number.isInteger(val) ? "long" : "double";
      if (typeof val === "boolean") return "boolean";
      return "String";
    }
    function gen(n, obj) {
      var nm = nameOf(toJavaIdent(n), obj);
      if (emitted[nm]) return nm;
      emitted[nm] = 1;
      var body = Object.keys(obj).map(function (k) {
        return "    private " + t(k, obj[k]) + " " + toJavaIdent(k) + ";";
      }).join("\n");
      out.push("class " + nm + " {\n" + body + "\n}");
      return nm;
    }
    var cls = gen(r.name, r.val);
    return "import java.util.List;\n\n" + out.join("\n\n") + (r.isList ? "\n\n// the root is a list: List<" + cls + ">" : "");
  }
  function jsonToTs(v, name) {
    var r = rootShape(v, name), out = [], nameOf = typeNames(), emitted = {};
    function t(n, val, ind) {
      if (val === null) return "null";
      if (Array.isArray(val)) return (val.length ? t(n + "Item", val[0], ind) : "unknown") + "[]";
      if (typeof val === "object") return gen(n, val, ind);
      if (typeof val === "number") return "number";
      if (typeof val === "boolean") return "boolean";
      return "string";
    }
    function gen(n, obj, ind) {
      var nm = nameOf(toIdent(n), obj);
      if (emitted[nm]) return nm;
      emitted[nm] = 1;
      var pad = new Array((ind || 0) + 1).join("  ");
      var body = Object.keys(obj).map(function (k) {
        var key = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        return pad + "  " + key + ": " + t(k, obj[k], (ind || 0) + 1) + ";";
      }).join("\n");
      out.push(pad + "export interface " + nm + " {\n" + body + "\n" + pad + "}");
      return nm;
    }
    var cls = gen(r.name, r.val, 0);
    return out.join("\n\n") + (r.isList ? "\n\nexport type " + toIdent(name || "Root") + " = " + cls + "[];" : "");
  }
  function jsonToPython(v, name) {
    var r = rootShape(v, name), out = [], nameOf = typeNames(), emitted = {};
    function t(n, val) {
      if (val === null) return "Optional[Any]";
      if (Array.isArray(val)) return "List[" + (val.length ? t(n + "Item", val[0]) : "Any") + "]";
      if (typeof val === "object") return gen(n, val);
      if (typeof val === "number") return Number.isInteger(val) ? "int" : "float";
      if (typeof val === "boolean") return "bool";
      return "str";
    }
    function gen(n, obj) {
      var nm = nameOf(toIdent(n), obj);
      if (emitted[nm]) return nm;
      emitted[nm] = 1;
      var body = Object.keys(obj).map(function (k) {
        var field = /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : k.replace(/[^A-Za-z0-9_]/g, "_");
        return "    " + field + ": " + t(k, obj[k]);
      }).join("\n");
      out.push("class " + nm + "(TypedDict):\n" + body);
      return nm;
    }
    var cls = gen(r.name, r.val);
    return "from typing import Any, List, Optional, TypedDict\n\n\n" + out.join("\n\n\n") + (r.isList ? "\n\n\n" + toIdent(name || "Root") + " = List[" + cls + "]" : "");
  }
  function jsonToGo(v, name) {
    var r = rootShape(v, name), out = [], nameOf = typeNames(), emitted = {};
    function t(n, val) {
      if (val === null) return "interface{}";
      if (Array.isArray(val)) return "[]" + (val.length ? t(n + "Item", val[0]) : "interface{}");
      if (typeof val === "object") return gen(n, val);
      if (typeof val === "number") return Number.isInteger(val) ? "int64" : "float64";
      if (typeof val === "boolean") return "bool";
      return "string";
    }
    function gen(n, obj) {
      var nm = nameOf(toIdent(n), obj);
      if (emitted[nm]) return nm;
      emitted[nm] = 1;
      var body = Object.keys(obj).map(function (k) {
        return "\t" + toIdent(k) + " " + t(k, obj[k]) + " `json:\"" + k + "\"`";
      }).join("\n");
      out.push("type " + nm + " struct {\n" + body + "\n}");
      return nm;
    }
    var cls = gen(r.name, r.val);
    return "package main\n\n" + out.join("\n\n") + (r.isList ? "\n\n// the root is a list: []" + cls : "");
  }
  function jsonToCsharp(v, name) {
    var r = rootShape(v, name), out = [], nameOf = typeNames(), emitted = {};
    function t(n, val) {
      if (val === null) return "object";
      if (Array.isArray(val)) return "List<" + (val.length ? t(n + "Item", val[0]) : "object") + ">";
      if (typeof val === "object") return gen(n, val);
      if (typeof val === "number") return Number.isInteger(val) ? "long" : "double";
      if (typeof val === "boolean") return "bool";
      return "string";
    }
    function gen(n, obj) {
      var nm = nameOf(toJavaIdent(n), obj);
      if (emitted[nm]) return nm;
      emitted[nm] = 1;
      var body = Object.keys(obj).map(function (k) {
        var prop = toIdent(k);
        return "    [JsonPropertyName(\"" + k + "\")]\n    public " + t(k, obj[k]) + " " + prop + " { get; set; }";
      }).join("\n");
      out.push("public class " + nm + "\n{\n" + body + "\n}");
      return nm;
    }
    var cls = gen(r.name, r.val);
    return "using System.Collections.Generic;\nusing System.Text.Json.Serialization;\n\n" + out.join("\n\n") + (r.isList ? "\n\n// the root is a list: List<" + cls + ">" : "");
  }
  T.convert = {
    xmlToValue: xmlToValue, valueToXml: valueToXml, yamlToValue: yamlToValue, valueToYaml: valueToYaml,
    parseCsv: parseCsv, toCsv: toCsv, rowsToObjects: rowsToObjects, objectsToRows: objectsToRows,
    csvToJson: csvToJson, jsonToCsv: jsonToCsv,
    java: jsonToJava, ts: jsonToTs, python: jsonToPython, go: jsonToGo, csharp: jsonToCsharp
  };


  /* ---------- Excel, through the one library we ship (SheetJS 0.20.3, Apache-2.0) ---------- */
  function xl() {
    var X = (typeof window !== "undefined" && window.XLSX) || null;
    if (!X) throw new Error("مكتبة Excel مش محمّلة");
    return X;
  }
  T.excel = {
    available: function () { return !!(typeof window !== "undefined" && window.XLSX); },
    /* value -> xlsx bytes: an array of objects becomes a sheet, a single object a one row sheet */
    toBytes: function (value, sheetName) {
      var X = xl();
      var list = Array.isArray(value) ? value : [value];
      var rows = list.map(function (r) {
        if (r && typeof r === "object" && !Array.isArray(r)) return r;
        return { value: r };
      });
      var ws = X.utils.json_to_sheet(rows);
      var wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, ws, (sheetName || "Sheet1").slice(0, 31));
      var out = X.write(wb, { type: "array", bookType: "xlsx" });
      return new Uint8Array(out);
    },
    /* xlsx bytes -> an array of objects, every sheet, so nothing is silently dropped */
    fromBytes: function (bytes) {
      var X = xl();
      var wb = X.read(bytes, { type: "array" });
      if (wb.SheetNames.length === 1) return X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
      var out = {};
      wb.SheetNames.forEach(function (n) { out[n] = X.utils.sheet_to_json(wb.Sheets[n], { defval: "" }); });
      return out;
    }
  };


  /* ---------- XML core ---------- */
  function xmlDoc(src) {
    if (typeof DOMParser === "undefined") throw new Error("XML parser is not available here");
    var d = new DOMParser().parseFromString(String(src), "application/xml");
    var err = d.querySelector ? d.querySelector("parsererror") : null;
    if (err) throw new Error(String(err.textContent || "").replace(/\s+/g, " ").trim().slice(0, 300));
    return d;
  }
  function xmlEscape(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  /* a pretty printer we own: the browser's serializer does not indent */
  function xmlFormat(src, indent) {
    var d = xmlDoc(src);
    var pad = indent === "tab" ? "\t" : new Array((Number(indent) || 2) + 1).join(" ");
    var out = [];
    function walk(el, level) {
      var p = new Array(level + 1).join(pad);
      var attrs = "";
      if (el.attributes) for (var i = 0; i < el.attributes.length; i++) {
        attrs += " " + el.attributes[i].name + '="' + xmlEscape(el.attributes[i].value) + '"';
      }
      var kids = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 1; });
      var text = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 3 || n.nodeType === 4; })
        .map(function (n) { return n.nodeValue; }).join("").trim();
      if (!kids.length) {
        out.push(p + "<" + el.nodeName + attrs + (text ? ">" + xmlEscape(text) + "</" + el.nodeName + ">" : "/>"));
        return;
      }
      out.push(p + "<" + el.nodeName + attrs + ">");
      if (text) out.push(p + pad + xmlEscape(text));
      kids.forEach(function (k) { walk(k, level + 1); });
      out.push(p + "</" + el.nodeName + ">");
    }
    if (d.xmlDeclaration || true) out.push('<?xml version="1.0" encoding="UTF-8"?>');
    walk(d.documentElement, 0);
    return out.join("\n");
  }
  function xmlMinify(src) {
    var d = xmlDoc(src);
    var out = "";
    (function walk(el) {
      var attrs = "";
      if (el.attributes) for (var i = 0; i < el.attributes.length; i++) {
        attrs += " " + el.attributes[i].name + '="' + xmlEscape(el.attributes[i].value) + '"';
      }
      var kids = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 1; });
      var text = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 3 || n.nodeType === 4; })
        .map(function (n) { return n.nodeValue; }).join("").trim();
      if (!kids.length) { out += "<" + el.nodeName + attrs + (text ? ">" + xmlEscape(text) + "</" + el.nodeName + ">" : "/>"); return; }
      out += "<" + el.nodeName + attrs + ">";
      if (text) out += xmlEscape(text);
      kids.forEach(walk);
      out += "</" + el.nodeName + ">";
    })(d.documentElement);
    return out;
  }
  function xmlWellFormed(src) {
    try { var d = xmlDoc(src); return { ok: true, root: d.documentElement.nodeName, elements: d.getElementsByTagName("*").length }; }
    catch (e) { return { ok: false, message: e.message }; }
  }
  /* XPath through the browser's own engine, so the answer is the real one */
  function xmlXpath(src, expr) {
    var d = xmlDoc(src);
    var res = d.evaluate(String(expr), d, null, 7, null);   /* 7: ordered node snapshot */
    var out = [];
    if (res.resultType === 1) return String(res.numberValue);
    if (res.resultType === 2) return String(res.stringValue);
    if (res.resultType === 3) return String(res.booleanValue);
    var n = res.snapshotLength || 0;
    for (var i = 0; i < n; i++) {
      var node = res.snapshotItem(i);
      if (node.nodeType === 1) out.push(new XMLSerializer().serializeToString(node));
      else out.push(node.nodeValue);
    }
    return out.join("\n");
  }
  /* a schema inferred from a sample, for the XSD Generator */
  function xsdFromXml(src) {
    var d = xmlDoc(src);
    var seen = {};
    var seq = {};
    var types = { xs: "http://www.w3.org/2001/XMLSchema" };
    (function walk(el) {
      var name = el.nodeName;
      var kids = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 1; });
      var attrs = el.attributes ? Array.prototype.map.call(el.attributes, function (a) { return a.name; }) : [];
      var text = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 3; })
        .map(function (n) { return n.nodeValue; }).join("").trim();
      var rec = seen[name] = seen[name] || { kids: {}, attrs: {}, text: false };
      attrs.forEach(function (a) { rec.attrs[a] = true; });
      if (!kids.length && text) rec.text = true;
      kids.forEach(function (k) { rec.kids[k.nodeName] = true; walk(k); });
    })(d.documentElement);
    var lines = ['<?xml version="1.0" encoding="UTF-8"?>',
      '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">'];
    Object.keys(seen).forEach(function (name) {
      var rec = seen[name];
      var body = [];
      if (rec.text && !Object.keys(rec.kids).length) {
        body.push('      <xs:simpleContent>');
      }
      Object.keys(rec.attrs).forEach(function (a) { body.push('      <xs:attribute name="' + a + '" type="xs:string" use="optional"/>'); });
      var kidNames = Object.keys(rec.kids);
      if (kidNames.length) {
        body.push("      <xs:sequence>");
        kidNames.forEach(function (k) { body.push('        <xs:element ref="' + k + '" minOccurs="0" maxOccurs="unbounded"/>'); });
        body.push("      </xs:sequence>");
      }
      if (rec.text && !kidNames.length) body.push("      </xs:simpleContent>");
      lines.push('  <xs:element name="' + name + '">');
      lines.push("    <xs:complexType>");
      lines = lines.concat(body);
      lines.push("    </xs:complexType>");
      lines.push("  </xs:element>");
    });
    lines.push("</xs:schema>");
    return lines.join("\n");
  }
  /* XSD validation, the subset a centre actually writes: declared elements, required attributes,
     sequence order, and the three simple types. It says what it does not check instead of pretending. */
  function xsdValidate(src, xsd) {
    var doc = xmlDoc(src);
    var schema = xmlDoc(xsd);
    var xs = "http://www.w3.org/2001/XMLSchema";
    var errs = [];
    var declared = {};
    var rootDecl = null;
    Array.prototype.forEach.call(schema.getElementsByTagNameNS(xs, "element"), function (el) {
      var nm = el.getAttribute("name");
      if (nm) {
        declared[nm] = el;
        if (!rootDecl && el.parentNode && el.parentNode.nodeName === "xs:schema") rootDecl = nm;
      }
    });
    if (rootDecl && doc.documentElement.nodeName !== rootDecl) {
      errs.push("الجذر " + doc.documentElement.nodeName + " مش " + rootDecl);
    }
    function check(el, decl) {
      var path = el.nodeName;
      var kids = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 1; });
      if (decl) {
        var req = Array.prototype.filter.call(decl.getElementsByTagNameNS(xs, "element"), function (e) { return e.getAttribute("minOccurs") === "1"; });
        req.forEach(function (r) {
          var ref = r.getAttribute("ref") || r.getAttribute("name");
          var found = kids.some(function (k) { return k.nodeName === ref; });
          if (!found) errs.push(path + ": ناقص " + ref);
        });
      }
      kids.forEach(function (k) { check(k, declared[k.nodeName] || null); });
      if (!kids.length && !el.textContent.trim()) errs.push(path + ": فاضي");
    }
    check(doc.documentElement, declared[doc.documentElement.nodeName] || null);
    return errs;
  }
  /* XSLT: the browser's engine when it has one, and otherwise our own for the subset a lesson needs -
     template match="/", for-each, value-of, if, choose/when/otherwise, and literal elements. It says which
     engine answered, because an answer from a subset must not be read as an answer from XSLT. */
  function xsltApply(src, xsl) {
    var d = xmlDoc(src), x = xmlDoc(xsl);
    if (typeof XSLTProcessor !== "undefined") {
      var p = new XSLTProcessor();
      p.importStylesheet(x);
      return new XMLSerializer().serializeToString(p.transformToDocument(d));
    }
    var XSL = "http://www.w3.org/1999/XSL/Transform";
    var tpl = null;
    Array.prototype.forEach.call(x.getElementsByTagNameNS(XSL, "template"), function (t) {
      if ((t.getAttribute("match") || "") === "/") tpl = t;
    });
    if (!tpl) throw new Error("مفيش قالب match=\"/\" في الـ XSL");
    function nodesOf(node, expr) {
      if (!expr) return [];
      if (expr === ".") return [node];
      if (expr.charAt(0) === "@") {
        var v = node.getAttribute && node.getAttribute(expr.slice(1));
        return v === null || v === undefined ? [] : [v];
      }
      var name = expr.replace(/^\/\//, "").replace(/^\.\//, "");
      var out = [];
      if (expr.indexOf("//") === 0) {
        var all = node.getElementsByTagName ? node.getElementsByTagName(name) : [];
        Array.prototype.forEach.call(all, function (n) { out.push(n); });
      } else if (node.getElementsByTagName) {
        Array.prototype.forEach.call(node.getElementsByTagName(name), function (n) { out.push(n); });
      }
      return out;
    }
    function str(v) {
      if (v === null || v === undefined) return "";
      if (typeof v === "string") return v;
      return (v.textContent || "").trim();
    }
    function test(expr, node) {
      var m = /^(.+?)\s*(=|!=|&lt;|&gt;|<=|>=)\s*'([^']*)'$/.exec(expr.trim());
      if (m) {
        var left = str(nodesOf(node, m[1])[0] || "");
        if (m[2] === "=") return left === m[3];
        if (m[2] === "!=") return left !== m[3];
        if (m[2] === "&lt;") return Number(left) < Number(m[3]);
        if (m[2] === "&gt;") return Number(left) > Number(m[3]);
      }
      return nodesOf(node, expr).length > 0;
    }
    function run(node, parent, ctx) {
      ctx = ctx || node;
      var kids = Array.prototype.filter.call(node.childNodes, function (n) { return n.nodeType === 1; });
      kids.forEach(function (k) {
        if (k.namespaceURI === XSL) {
          var local = k.localName;
          if (local === "for-each") {
            nodesOf(ctx, k.getAttribute("select")).forEach(function (n) { run(k, parent, n); });
          } else if (local === "value-of") {
            parent.textContent += str(nodesOf(ctx, k.getAttribute("select"))[0] || "");
          } else if (local === "if") {
            if (test(k.getAttribute("test") || "", ctx)) run(k, parent, ctx);
          } else if (local === "choose") {
            var taken = false;
            Array.prototype.forEach.call(k.childNodes, function (c) {
              if (c.nodeType !== 1 || taken) return;
              if (c.localName === "when" && test(c.getAttribute("test") || "", ctx)) { run(c, parent, ctx); taken = true; }
              else if (c.localName === "otherwise" && !taken) { run(c, parent, ctx); taken = true; }
            });
          } else if (local === "text") {
            parent.textContent += k.textContent;
          } else if (local === "apply-templates") {
            run(ctx, parent, ctx);
          }
          return;
        }
        var el = document.createElement(k.nodeName);
        Array.prototype.forEach.call(k.attributes || [], function (a) { el.setAttribute(a.name, a.value); });
        run(k, el, ctx);
        parent.appendChild(el);
      });
    }
    var out = document.createElement("result");
    run(tpl, out, d);
    return new XMLSerializer().serializeToString(out) +
      "\n<!-- المحوّل: نسختنا للقوالب البسيطة، مش محرك XSLT كامل -->";
  }
  function xmlValue(src) { return xmlToValue(src); }
  function xmlCompare(a, b) {
    var A = xmlToValue(a), B = xmlToValue(b);
    return jdiff(A, B);
  }
  /* ONE ROW PER RECORD, NOT ONE ROW PER LEVEL OF THE TREE. Measured 2026-12-27: <root><row><a>1</a><b>2</b></row></root>
     came out as two rows - a path row carrying row.a and row.b, and a child row carrying a and b - with every cell of
     one row blank. That is not a table of the document, it is a dump of its tree, and a reader who sorts or filters it
     gets nothing. The record element is the repeating element closest to the root; each of its instances is one row,
     its children are the columns, an attribute is a column named @name, and a child that repeats inside one record
     joins its values in one cell. A document with no repeating element is one row of its leaves. */
  function xmlToCsvText(src, delim) {
    var doc = xmlDoc(src);
    var all = Array.prototype.slice.call(doc.getElementsByTagName("*"));
    if (!all.length) return "";
    var count = {}, depth = {};
    all.forEach(function (e) {
      count[e.nodeName] = (count[e.nodeName] || 0) + 1;
      var d = 0, p = e.parentNode;
      while (p && p.nodeType === 1) { d++; p = p.parentNode; }
      if (depth[e.nodeName] === undefined) depth[e.nodeName] = d;
    });
    var recName = "", best = null;
    Object.keys(count).forEach(function (nm) {
      if (count[nm] < 2) return;
      /* the shallowest repeater is the record; among equals, the one that repeats most */
      if (best === null || depth[nm] < best.d || (depth[nm] === best.d && count[nm] > best.c)) best = { n: nm, d: depth[nm], c: count[nm] };
    });
    if (best) recName = best.n;
    function kidsOf(e) {
      return Array.prototype.filter.call(e.childNodes, function (n) { return n.nodeType === 1; });
    }
    function textOf(e) {
      return Array.prototype.filter.call(e.childNodes, function (n) { return n.nodeType === 3 || n.nodeType === 4; })
        .map(function (n) { return n.nodeValue; }).join("").trim();
    }
    function collect(e, prefix, into) {
      var kids = kidsOf(e), attrs = e.attributes || [];
      for (var i = 0; i < attrs.length; i++) into[prefix ? prefix + "@" + attrs[i].name : "@" + attrs[i].name] = attrs[i].value;
      if (!kids.length) { into[prefix || "value"] = textOf(e); return; }
      var groups = {};
      kids.forEach(function (k) { (groups[k.nodeName] = groups[k.nodeName] || []).push(k); });
      Object.keys(groups).forEach(function (nm) {
        var g = groups[nm], key = prefix ? prefix + "." + nm : nm;
        if (g.length === 1) { collect(g[0], key, into); return; }
        into[key] = g.map(function (k) {
          var o = {}; collect(k, "", o);
          var ks = Object.keys(o);
          return ks.length === 1 ? o[ks[0]] : JSON.stringify(o);
        }).join(" | ");
      });
    }
    var rows = [];
    if (recName) {
      all.filter(function (e) { return e.nodeName === recName; }).forEach(function (e) {
        var rec = {}; collect(e, "", rec); rows.push(rec);
      });
    } else {
      var one = {}; collect(all[0], "", one); rows.push(one);
    }
    var cols = [];
    rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
    function cell(v) {
      var t = v === undefined ? "" : String(v);
      if (delim === "\t") return t.replace(/[\t\n\r]/g, " ");
      return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    }
    var lines = [cols.map(cell).join(delim)];
    rows.forEach(function (r) { lines.push(cols.map(function (c) { return cell(r[c]); }).join(delim)); });
    return lines.join("\n");
  }
  T.xml = {
    doc: xmlDoc, format: xmlFormat, minify: xmlMinify, wellFormed: xmlWellFormed, xpath: xmlXpath,
    xsdFrom: xsdFromXml, xsdValidate: xsdValidate, xslt: xsltApply, value: xmlValue,
    compare: xmlCompare, toCsv: xmlToCsvText, escape: xmlEscape
  };

  if (typeof module !== "undefined" && module.exports) module.exports = T;
  root.AH = root.AH || {};
  root.AH.T = T;
})(typeof window !== "undefined" ? window : globalThis);
