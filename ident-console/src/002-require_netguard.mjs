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
    __name22(isPrivateHost, "isPrivateHost");
    __name222(isPrivateHost, "isPrivateHost");
    __name2222(isPrivateHost, "isPrivateHost");
    __name22222(isPrivateHost, "isPrivateHost");
    __name222222(isPrivateHost, "isPrivateHost");
    __name2222222(isPrivateHost, "isPrivateHost");
    __name22222222(isPrivateHost, "isPrivateHost");
    __name222222222(isPrivateHost, "isPrivateHost");
    __name2222222222(isPrivateHost, "isPrivateHost");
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
    __name22(checkUrl, "checkUrl");
    __name222(checkUrl, "checkUrl");
    __name2222(checkUrl, "checkUrl");
    __name22222(checkUrl, "checkUrl");
    __name222222(checkUrl, "checkUrl");
    __name2222222(checkUrl, "checkUrl");
    __name22222222(checkUrl, "checkUrl");
    __name222222222(checkUrl, "checkUrl");
    __name2222222222(checkUrl, "checkUrl");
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
    __name22(guardedFetch, "guardedFetch");
    __name222(guardedFetch, "guardedFetch");
    __name2222(guardedFetch, "guardedFetch");
    __name22222(guardedFetch, "guardedFetch");
    __name222222(guardedFetch, "guardedFetch");
    __name2222222(guardedFetch, "guardedFetch");
    __name22222222(guardedFetch, "guardedFetch");
    __name222222222(guardedFetch, "guardedFetch");
    __name2222222222(guardedFetch, "guardedFetch");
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
    __name22(parseBody, "parseBody");
    __name222(parseBody, "parseBody");
    __name2222(parseBody, "parseBody");
    __name22222(parseBody, "parseBody");
    __name222222(parseBody, "parseBody");
    __name2222222(parseBody, "parseBody");
    __name22222222(parseBody, "parseBody");
    __name222222222(parseBody, "parseBody");
    __name2222222222(parseBody, "parseBody");
    function statusError(status, body) {
      const e = new Error(`HTTP ${status}`);
      e.retryable = status >= 500 || status === 429 || status === 408;
      e.output = { status, body };
      return e;
    }
    __name(statusError, "statusError");
    __name2(statusError, "statusError");
    __name22(statusError, "statusError");
    __name222(statusError, "statusError");
    __name2222(statusError, "statusError");
    __name22222(statusError, "statusError");
    __name222222(statusError, "statusError");
    __name2222222(statusError, "statusError");
    __name22222222(statusError, "statusError");
    __name222222222(statusError, "statusError");
    __name2222222222(statusError, "statusError");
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
    var bad2 = /* @__PURE__ */ __name2222222222((msg) => Object.assign(new Error(msg), { retryable: false }), "bad2");
    var need = /* @__PURE__ */ __name2222222222((...keys) => (p) => keys.filter((k) => p[k] === void 0 || p[k] === null || p[k] === "").map((k) => `params.${k} is required`), "need");
    var q = /* @__PURE__ */ __name2222222222((o) => Object.entries(o).filter(([, v]) => v !== void 0 && v !== null && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&"), "q");
    var basic = /* @__PURE__ */ __name2222222222((u, pw) => `Basic ${typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(`${u}:${pw}`).toString("base64") : btoa(`${u}:${pw}`)}`, "basic");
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
    __name22(api, "api");
    __name222(api, "api");
    __name2222(api, "api");
    __name22222(api, "api");
    __name222222(api, "api");
    __name2222222(api, "api");
    __name22222222(api, "api");
    __name222222222(api, "api");
    __name2222222222(api, "api");
    var root = /* @__PURE__ */ __name2222222222((p, dflt) => String(p.baseUrl || dflt).replace(/\/+$/, ""), "root");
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
    __name22(googleToken, "googleToken");
    __name222(googleToken, "googleToken");
    __name2222(googleToken, "googleToken");
    __name22222(googleToken, "googleToken");
    __name222222(googleToken, "googleToken");
    __name2222222(googleToken, "googleToken");
    __name22222222(googleToken, "googleToken");
    __name222222222(googleToken, "googleToken");
    __name2222222222(googleToken, "googleToken");
    var google = /* @__PURE__ */ __name2222222222((type, required, build, shape) => {
      const base = api(type, required, build, shape);
      return {
        ...base,
        validate: /* @__PURE__ */ __name222222222((p) => [...need(...required)(p), ...p.token || p.clientId && p.clientSecret && p.refreshToken ? [] : ["params.token, or params.clientId + clientSecret + refreshToken, is required"]], "validate"),
        run: /* @__PURE__ */ __name222222222(async (p, ctx, o) => base.run({ ...p, token: await googleToken(p, o) }, ctx, o), "run")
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
      // Google. The token is an OAuth access token (short lived). IDENT does not do the OAuth login or refresh yet.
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
        const b64 = /* @__PURE__ */ __name2222222222((str) => typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(str, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(str))), "b64");
        const url64 = /* @__PURE__ */ __name2222222222((str) => b64(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "url64");
        const clean = /* @__PURE__ */ __name2222222222((v) => String(v).replace(/[\r\n]+/g, " "), "clean");
        const to = (Array.isArray(p.to) ? p.to : String(p.to).split(",")).map((x) => clean(x).trim()).filter(Boolean);
        if (!to.length)
          throw bad2("no recipients");
        const head = [`To: ${to.join(", ")}`, `Subject: =?UTF-8?B?${b64(clean(p.subject))}?=`, "MIME-Version: 1.0"];
        let body;
        if (p.html) {
          const bnd = "sx" + Math.random().toString(36).slice(2, 12);
          head.push(`Content-Type: multipart/alternative; boundary="${bnd}"`);
          const part = /* @__PURE__ */ __name2222222222((t, c) => `--${bnd}\r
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
          const tag = /* @__PURE__ */ __name2222222222((s, t) => {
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
    var bad2 = /* @__PURE__ */ __name2222222222((s) => /[\r\n]/.test(String(s)), "bad2");
    function perr(msg, retryable) {
      const e = new Error(msg);
      e.retryable = retryable;
      return e;
    }
    __name(perr, "perr");
    __name2(perr, "perr");
    __name22(perr, "perr");
    __name222(perr, "perr");
    __name2222(perr, "perr");
    __name22222(perr, "perr");
    __name222222(perr, "perr");
    __name2222222(perr, "perr");
    __name22222222(perr, "perr");
    __name222222222(perr, "perr");
    __name2222222222(perr, "perr");
    var addrOf = /* @__PURE__ */ __name2222222222((s) => {
      const m = String(s).match(/<([^<>]+)>/);
      return (m ? m[1] : String(s)).trim();
    }, "addrOf");
    var isAddr = /* @__PURE__ */ __name2222222222((a) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a) || /^[^\s@<>]+@localhost$/.test(a), "isAddr");
    var b64 = /* @__PURE__ */ __name2222222222((s) => Buffer.from(s, "utf8").toString("base64"), "b64");
    var enc3 = /* @__PURE__ */ __name2222222222((s) => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`, "enc3");
    var wrap76 = /* @__PURE__ */ __name2222222222((s) => s.replace(/(.{76})/g, "$1\r\n"), "wrap76");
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
        const part = /* @__PURE__ */ __name2222222222((type, content) => `--${bnd}\r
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
    __name22(buildMessage, "buildMessage");
    __name222(buildMessage, "buildMessage");
    __name2222(buildMessage, "buildMessage");
    __name22222(buildMessage, "buildMessage");
    __name222222(buildMessage, "buildMessage");
    __name2222222(buildMessage, "buildMessage");
    __name22222222(buildMessage, "buildMessage");
    __name222222222(buildMessage, "buildMessage");
    __name2222222222(buildMessage, "buildMessage");
    var Conn = /* @__PURE__ */ __name2222222222(class {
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
    __name22(isLoopback, "isLoopback");
    __name222(isLoopback, "isLoopback");
    __name2222(isLoopback, "isLoopback");
    __name22222(isLoopback, "isLoopback");
    __name222222(isLoopback, "isLoopback");
    __name2222222(isLoopback, "isLoopback");
    __name22222222(isLoopback, "isLoopback");
    __name222222222(isLoopback, "isLoopback");
    __name2222222222(isLoopback, "isLoopback");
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
        const done = /* @__PURE__ */ __name2222222222((s2) => {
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
    __name22(sendMail, "sendMail");
    __name222(sendMail, "sendMail");
    __name2222(sendMail, "sendMail");
    __name22222(sendMail, "sendMail");
    __name222222(sendMail, "sendMail");
    __name2222222(sendMail, "sendMail");
    __name22222222(sendMail, "sendMail");
    __name222222222(sendMail, "sendMail");
    __name2222222222(sendMail, "sendMail");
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
    var bad2 = /* @__PURE__ */ __name2222222222((m) => Object.assign(new Error(m), { retryable: false }), "bad2");
    var PROVIDERS = ["anthropic", "openai", "ollama", "openai-compatible"];
    var TOOLS = ["http", "workflow", "db", "search"];
    var SEARCH = ["brave", "tavily", "serpapi"];
    var list = /* @__PURE__ */ __name2222222222((v) => Array.isArray(v) ? v.filter((x) => typeof x === "string" && x) : [], "list");
    var clip = /* @__PURE__ */ __name2222222222((v, n) => {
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
    var q = /* @__PURE__ */ __name2222222222((o) => Object.entries(o).filter(([, v]) => v !== void 0 && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&"), "q");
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
    var callModel = /* @__PURE__ */ __name2222222222((p, st, tools, o) => (p.provider === "anthropic" ? callAnthropic : callOpenAI)(p, st, tools, o), "callModel");
    var resultMessages = /* @__PURE__ */ __name2222222222((provider, calls, results) => provider === "anthropic" ? [{ role: "user", content: calls.map((c, i) => ({ type: "tool_result", tool_use_id: c.id, content: results[i].content, ...results[i].isError ? { is_error: true } : {} })) }] : calls.map((c, i) => ({ role: "tool", tool_call_id: c.id, content: results[i].content })), "resultMessages");
    async function search(p, query, count, o) {
      const key = p.searchKey, n = Math.min(10, Math.max(1, Number(count) || 5)), root = /* @__PURE__ */ __name2222222222((d) => String(p.searchUrl || d).replace(/\/+$/, ""), "root");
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
    function buildTools(p, ctx, o) {
      const T = /* @__PURE__ */ new Map(), on = new Set(Array.isArray(p.tools) ? p.tools : []);
      const add = /* @__PURE__ */ __name2222222222((name, description, schema, sensitive, run) => T.set(name, { name, description, schema, sensitive, run }), "add");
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
        const rec = /* @__PURE__ */ __name2222222222(() => {
          if (!o.engine || !o.engine.records)
            throw bad2("database tools are not available in this environment");
          return o.engine.records;
        }, "rec");
        const col = /* @__PURE__ */ __name2222222222((a) => {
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
        const needsApproval = /* @__PURE__ */ __name2222222222((c) => approval === "always" || approval === "sensitive" && !!tools.get(c.name) && tools.get(c.name).sensitive(c.args || {}), "needsApproval");
        const exec = /* @__PURE__ */ __name2222222222(async (c) => {
          const t = tools.get(c.name);
          if (!t)
            return { content: `Error: unknown tool "${c.name}"`, isError: true };
          try {
            return { content: clip(await t.run(c.args || {}), 8e3), isError: false };
          } catch (e) {
            return { content: "Error: " + clip(String(e && e.message || e), 500), isError: true };
          }
        }, "exec");
        const record = /* @__PURE__ */ __name2222222222((c, r, how) => {
          st.pending.results.push(r);
          st.trace.push({ tool: c.name, args: clip(c.args, 300), result: clip(r.content, 300), ...r.isError ? { error: true } : {}, ...how ? { approval: how } : {} });
          st.pending.idx++;
        }, "record");
        const finish2 = /* @__PURE__ */ __name2222222222((stopReason) => ({ output: { text: st.text, stopReason, steps: st.iter, usage: { inputTokens: st.usage.in, outputTokens: st.usage.out }, toolCalls: st.trace } }), "finish2");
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