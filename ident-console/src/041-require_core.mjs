var require_core = __commonJS({
  "src/connectors/core.js"(exports, module) {
    "use strict";
    var { get } = require_template();
    var trig = /* @__PURE__ */ __name22222222222((type, validate2) => ({ type, validate: validate2 || (() => []), async run(p, ctx) {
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
    __name22222222222(compare, "compare");
    var OPS = ["eq", "neq", "contains", "startsWith", "gt", "gte", "lt", "lte", "exists", "truthy"];
    var sleepDefault = /* @__PURE__ */ __name22222222222((ms) => new Promise((r) => setTimeout(r, ms)), "sleepDefault");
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
      async run(p, ctx, { registry, signal, allowPrivate, sleep = sleepDefault, redact = /* @__PURE__ */ __name22222222222((v) => v, "redact") }) {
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
      validate: /* @__PURE__ */ __name2222222222((p) => typeof p.title === "string" && p.title ? [] : ["params.title is required"], "validate"),
      async run(p) {
        return { pause: { kind: "approval", title: String(p.title), message: p.message === void 0 ? "" : String(p.message), assignee: p.assignee === void 0 ? "" : String(p.assignee) } };
      }
    };
    var flowCall = {
      type: "flow.call",
      validate: /* @__PURE__ */ __name2222222222((p) => typeof p.workflow === "string" && p.workflow ? p.payload !== void 0 && (typeof p.payload !== "object" || p.payload === null) ? ["params.payload must be an object"] : [] : ["params.workflow (id or name) is required"], "validate"),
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
      validate: /* @__PURE__ */ __name2222222222((p) => p.timeoutMinutes !== void 0 && !(Number(p.timeoutMinutes) > 0 && Number(p.timeoutMinutes) <= 43200) ? ["params.timeoutMinutes must be 1 to 43200"] : [], "validate"),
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
        validate: /* @__PURE__ */ __name2222222222((p) => OPS.includes(p.op) ? [] : [`params.op must be one of ${OPS.join(", ")}`], "validate"),
        async run(p) {
          const r = compare(p.left, p.op, p.right);
          return { output: { result: r }, port: r ? "true" : "false" };
        }
      },
      {
        type: "logic.set",
        validate: /* @__PURE__ */ __name2222222222((p) => p.values && typeof p.values === "object" ? [] : ["params.values must be an object"], "validate"),
        async run(p) {
          return { output: { ...p.values } };
        }
      },
      {
        type: "logic.delay",
        validate: /* @__PURE__ */ __name2222222222((p) => Number(p.ms) >= 0 && Number(p.ms) <= 6e4 ? [] : ["params.ms must be 0-60000"], "validate"),
        async run(p, ctx, { sleep }) {
          await sleep(Number(p.ms));
          return { output: { waitedMs: Number(p.ms) } };
        }
      }
    ];
    module.exports.compare = compare;
  }
});