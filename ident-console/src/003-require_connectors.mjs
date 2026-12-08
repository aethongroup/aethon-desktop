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
    __name22(createRegistry, "createRegistry");
    __name222(createRegistry, "createRegistry");
    __name2222(createRegistry, "createRegistry");
    __name22222(createRegistry, "createRegistry");
    __name222222(createRegistry, "createRegistry");
    __name2222222(createRegistry, "createRegistry");
    __name22222222(createRegistry, "createRegistry");
    __name222222222(createRegistry, "createRegistry");
    __name2222222222(createRegistry, "createRegistry");
    module.exports = { createRegistry };
  }
});
var require_store = __commonJS({
  "src/store.js"(exports, module) {
    "use strict";
    var fs = require_empty();
    var path = require_empty();
    var Store = /* @__PURE__ */ __name2222222222(class {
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
    var Engine2 = /* @__PURE__ */ __name2222222222(class {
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
            await execute({ run, graph: v.graph, startNodeId: trig.id, registry: this.registry, dryRun, engine: this, depth, secrets: this.secrets, smtp: this.smtp, sleep: this.sleep, allowPrivate: this.allowPrivate, prior, agentResume, onUpdate: /* @__PURE__ */ __name222222222(() => this.store.save(), "onUpdate") });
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
        const count = /* @__PURE__ */ __name2222222222((st) => runs.filter((r) => r.status === st).length, "count");
        const avg = /* @__PURE__ */ __name2222222222((a) => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null, "avg");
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
        const q = /* @__PURE__ */ __name2222222222((v) => {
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
    __name22(httpError, "httpError");
    __name222(httpError, "httpError");
    __name2222(httpError, "httpError");
    __name22222(httpError, "httpError");
    __name222222(httpError, "httpError");
    __name2222222(httpError, "httpError");
    __name22222222(httpError, "httpError");
    __name222222222(httpError, "httpError");
    __name2222222222(httpError, "httpError");
    module.exports = { Engine: Engine2, httpError };
  }
});
var require_scheduler = __commonJS({
  "src/scheduler.js"(exports, module) {
    "use strict";
    var cron = require_cron();
    var Scheduler2 = /* @__PURE__ */ __name2222222222(class {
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
    var T = /* @__PURE__ */ __name2222222222((id, x = 20, y = 20) => ({ id, type: "trigger.manual", ui: { x, y } }), "T");
    var N = /* @__PURE__ */ __name2222222222((id, type, params, x, y, extra = {}) => ({ id, type, params, ui: { x, y }, ...extra }), "N");
    var E = /* @__PURE__ */ __name2222222222((from, to, port) => ({ from, to, ...port ? { port } : {} }), "E");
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
    var list = /* @__PURE__ */ __name2222222222(() => TEMPLATES.map((t) => ({ id: t.id, name: t.name, category: t.category, description: t.description, needs: t.needs, nodes: t.graph.nodes.length, runnable: t.runnable })), "list");
    var get = /* @__PURE__ */ __name2222222222((id) => TEMPLATES.find((t) => t.id === id), "get");
    module.exports = { TEMPLATES, list, get };
  }
});