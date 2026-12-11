var require_diff = __commonJS({
  "src/diff.js"(exports, module) {
    "use strict";
    var flat = /* @__PURE__ */ __name22222222222((v, path = "", out = {}) => {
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
    var same2 = /* @__PURE__ */ __name22222222222((a, b) => JSON.stringify(a) === JSON.stringify(b), "same2");
    var edgeKey = /* @__PURE__ */ __name22222222222((e) => `${e.from} > ${e.to}${e.port ? " [" + e.port + "]" : ""}`, "edgeKey");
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
    __name22222222222(diffGraphs, "diffGraphs");
    module.exports = { diffGraphs };
  }
});