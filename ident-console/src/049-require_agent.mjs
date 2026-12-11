var require_agent = __commonJS({
  "src/connectors/agent.js"(exports, module) {
    "use strict";
    var { guardedFetch, parseBody } = require_http();
    var bad2 = /* @__PURE__ */ __name22222222222((m) => Object.assign(new Error(m), { retryable: false }), "bad2");
    var PROVIDERS = ["anthropic", "openai", "ollama", "openai-compatible"];
    var TOOLS = ["http", "workflow", "db", "search"];
    var SEARCH = ["brave", "tavily", "serpapi"];
    var list = /* @__PURE__ */ __name22222222222((v) => Array.isArray(v) ? v.filter((x) => typeof x === "string" && x) : [], "list");
    var clip = /* @__PURE__ */ __name22222222222((v, n) => {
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
    var q = /* @__PURE__ */ __name22222222222((o) => Object.entries(o).filter(([, v]) => v !== void 0 && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&"), "q");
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
    __name22(urlAllowed, "urlAllowed");
    __name222(urlAllowed, "urlAllowed");
    __name2222(urlAllowed, "urlAllowed");
    __name22222(urlAllowed, "urlAllowed");
    __name222222(urlAllowed, "urlAllowed");
    __name2222222(urlAllowed, "urlAllowed");
    __name22222222(urlAllowed, "urlAllowed");
    __name222222222(urlAllowed, "urlAllowed");
    __name2222222222(urlAllowed, "urlAllowed");
    __name22222222222(urlAllowed, "urlAllowed");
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
    __name22(post, "post");
    __name222(post, "post");
    __name2222(post, "post");
    __name22222(post, "post");
    __name222222(post, "post");
    __name2222222(post, "post");
    __name22222222(post, "post");
    __name222222222(post, "post");
    __name2222222222(post, "post");
    __name22222222222(post, "post");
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
    __name22(callAnthropic, "callAnthropic");
    __name222(callAnthropic, "callAnthropic");
    __name2222(callAnthropic, "callAnthropic");
    __name22222(callAnthropic, "callAnthropic");
    __name222222(callAnthropic, "callAnthropic");
    __name2222222(callAnthropic, "callAnthropic");
    __name22222222(callAnthropic, "callAnthropic");
    __name222222222(callAnthropic, "callAnthropic");
    __name2222222222(callAnthropic, "callAnthropic");
    __name22222222222(callAnthropic, "callAnthropic");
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
    __name22(callOpenAI, "callOpenAI");
    __name222(callOpenAI, "callOpenAI");
    __name2222(callOpenAI, "callOpenAI");
    __name22222(callOpenAI, "callOpenAI");
    __name222222(callOpenAI, "callOpenAI");
    __name2222222(callOpenAI, "callOpenAI");
    __name22222222(callOpenAI, "callOpenAI");
    __name222222222(callOpenAI, "callOpenAI");
    __name2222222222(callOpenAI, "callOpenAI");
    __name22222222222(callOpenAI, "callOpenAI");
    var callModel = /* @__PURE__ */ __name22222222222((p, st, tools, o) => (p.provider === "anthropic" ? callAnthropic : callOpenAI)(p, st, tools, o), "callModel");
    var resultMessages = /* @__PURE__ */ __name22222222222((provider, calls, results) => provider === "anthropic" ? [{ role: "user", content: calls.map((c, i) => ({ type: "tool_result", tool_use_id: c.id, content: results[i].content, ...results[i].isError ? { is_error: true } : {} })) }] : calls.map((c, i) => ({ role: "tool", tool_call_id: c.id, content: results[i].content })), "resultMessages");
    async function search(p, query, count, o) {
      const key = p.searchKey, n = Math.min(10, Math.max(1, Number(count) || 5)), root = /* @__PURE__ */ __name22222222222((d) => String(p.searchUrl || d).replace(/\/+$/, ""), "root");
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
    __name22(search, "search");
    __name222(search, "search");
    __name2222(search, "search");
    __name22222(search, "search");
    __name222222(search, "search");
    __name2222222(search, "search");
    __name22222222(search, "search");
    __name222222222(search, "search");
    __name2222222222(search, "search");
    __name22222222222(search, "search");
    function buildTools(p, ctx, o) {
      const T = /* @__PURE__ */ new Map(), on = new Set(Array.isArray(p.tools) ? p.tools : []);
      const add = /* @__PURE__ */ __name22222222222((name, description, schema, sensitive, run) => T.set(name, { name, description, schema, sensitive, run }), "add");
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
        const rec = /* @__PURE__ */ __name22222222222(() => {
          if (!o.engine || !o.engine.records)
            throw bad2("database tools are not available in this environment");
          return o.engine.records;
        }, "rec");
        const col = /* @__PURE__ */ __name22222222222((a) => {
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
    __name22(buildTools, "buildTools");
    __name222(buildTools, "buildTools");
    __name2222(buildTools, "buildTools");
    __name22222(buildTools, "buildTools");
    __name222222(buildTools, "buildTools");
    __name2222222(buildTools, "buildTools");
    __name22222222(buildTools, "buildTools");
    __name222222222(buildTools, "buildTools");
    __name2222222222(buildTools, "buildTools");
    __name22222222222(buildTools, "buildTools");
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
        const needsApproval = /* @__PURE__ */ __name22222222222((c) => approval === "always" || approval === "sensitive" && !!tools.get(c.name) && tools.get(c.name).sensitive(c.args || {}), "needsApproval");
        const exec = /* @__PURE__ */ __name22222222222(async (c) => {
          const t = tools.get(c.name);
          if (!t)
            return { content: `Error: unknown tool "${c.name}"`, isError: true };
          try {
            return { content: clip(await t.run(c.args || {}), 8e3), isError: false };
          } catch (e) {
            return { content: "Error: " + clip(String(e && e.message || e), 500), isError: true };
          }
        }, "exec");
        const record = /* @__PURE__ */ __name22222222222((c, r, how) => {
          st.pending.results.push(r);
          st.trace.push({ tool: c.name, args: clip(c.args, 300), result: clip(r.content, 300), ...r.isError ? { error: true } : {}, ...how ? { approval: how } : {} });
          st.pending.idx++;
        }, "record");
        const finish2 = /* @__PURE__ */ __name22222222222((stopReason) => ({ output: { text: st.text, stopReason, steps: st.iter, usage: { inputTokens: st.usage.in, outputTokens: st.usage.out }, toolCalls: st.trace } }), "finish2");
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