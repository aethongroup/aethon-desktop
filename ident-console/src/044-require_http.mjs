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
    __name22222222222(guardedFetch, "guardedFetch");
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
    __name22222222222(parseBody, "parseBody");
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
    __name22222222222(statusError, "statusError");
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