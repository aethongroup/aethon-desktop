var require_services = __commonJS({
  "src/connectors/services.js"(exports, module) {
    "use strict";
    var { guardedFetch, parseBody, statusError } = require_http();
    var bad2 = /* @__PURE__ */ __name22222222222((msg) => Object.assign(new Error(msg), { retryable: false }), "bad2");
    var need = /* @__PURE__ */ __name22222222222((...keys) => (p) => keys.filter((k) => p[k] === void 0 || p[k] === null || p[k] === "").map((k) => `params.${k} is required`), "need");
    var q = /* @__PURE__ */ __name22222222222((o) => Object.entries(o).filter(([, v]) => v !== void 0 && v !== null && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&"), "q");
    var basic = /* @__PURE__ */ __name22222222222((u, pw) => `Basic ${typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(`${u}:${pw}`).toString("base64") : btoa(`${u}:${pw}`)}`, "basic");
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
    __name22222222222(api, "api");
    var root = /* @__PURE__ */ __name22222222222((p, dflt) => String(p.baseUrl || dflt).replace(/\/+$/, ""), "root");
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
    __name22222222222(googleToken, "googleToken");
    var google = /* @__PURE__ */ __name22222222222((type, required, build, shape) => {
      const base = api(type, required, build, shape);
      return {
        ...base,
        validate: /* @__PURE__ */ __name2222222222((p) => [...need(...required)(p), ...p.token || p.clientId && p.clientSecret && p.refreshToken ? [] : ["params.token, or params.clientId + clientSecret + refreshToken, is required"]], "validate"),
        run: /* @__PURE__ */ __name2222222222(async (p, ctx, o) => base.run({ ...p, token: await googleToken(p, o) }, ctx, o), "run")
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
        const b64 = /* @__PURE__ */ __name22222222222((str) => typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(str, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(str))), "b64");
        const url64 = /* @__PURE__ */ __name22222222222((str) => b64(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "url64");
        const clean = /* @__PURE__ */ __name22222222222((v) => String(v).replace(/[\r\n]+/g, " "), "clean");
        const to = (Array.isArray(p.to) ? p.to : String(p.to).split(",")).map((x) => clean(x).trim()).filter(Boolean);
        if (!to.length)
          throw bad2("no recipients");
        const head = [`To: ${to.join(", ")}`, `Subject: =?UTF-8?B?${b64(clean(p.subject))}?=`, "MIME-Version: 1.0"];
        let body;
        if (p.html) {
          const bnd = "sx" + Math.random().toString(36).slice(2, 12);
          head.push(`Content-Type: multipart/alternative; boundary="${bnd}"`);
          const part = /* @__PURE__ */ __name22222222222((t, c) => `--${bnd}\r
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
          const tag = /* @__PURE__ */ __name22222222222((s, t) => {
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