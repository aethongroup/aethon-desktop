var require_api = __commonJS({
  "src/api.js"(exports, module) {
    "use strict";
    async function handleApi2(engine, m, seg, query, readJson, actor = "api") {
      const wait = query.get("wait") !== "0";
      const finish2 = /* @__PURE__ */ __name22222222222(async (run, done) => {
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
            return { status: 400, body: { error: "not an IDENT workflow file: it needs a graph" } };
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
    __name22(handleApi2, "handleApi2");
    __name222(handleApi2, "handleApi2");
    __name2222(handleApi2, "handleApi2");
    __name22222(handleApi2, "handleApi2");
    __name222222(handleApi2, "handleApi2");
    __name2222222(handleApi2, "handleApi2");
    __name22222222(handleApi2, "handleApi2");
    __name222222222(handleApi2, "handleApi2");
    __name2222222222(handleApi2, "handleApi2");
    __name22222222222(handleApi2, "handleApi2");
    module.exports = { handleApi: handleApi2 };
  }
});