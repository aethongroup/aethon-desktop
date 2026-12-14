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
    __name22222222222(validateGraph, "validateGraph");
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
    __name22222222222(reachable, "reachable");
    module.exports = { validateGraph, reachable };
  }
});