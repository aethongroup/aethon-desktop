var require_buffer = __commonJS({
  "worker/shims/buffer.js"(exports, module) {
    "use strict";
    if (typeof globalThis.Buffer === "undefined") {
      let wrap = /* @__PURE__ */ __name22222222222(function(bytes2) {
        bytes2.toString = function(encoding) {
          if (encoding === "base64") {
            let s = "";
            for (let i = 0; i < bytes2.length; i++)
              s += String.fromCharCode(bytes2[i]);
            return btoa(s);
          }
          return dec.decode(bytes2);
        };
        return bytes2;
      }, "wrap"), from = /* @__PURE__ */ __name22222222222(function(value, encoding) {
        if (typeof value === "string") {
          if (encoding === "base64") {
            const bin = atob(value);
            const out = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++)
              out[i] = bin.charCodeAt(i);
            return wrap(out);
          }
          return wrap(enc3.encode(value));
        }
        if (value instanceof Uint8Array)
          return wrap(value);
        if (Array.isArray(value))
          return wrap(new Uint8Array(value));
        return wrap(new Uint8Array(0));
      }, "from");
      const enc3 = new TextEncoder(), dec = new TextDecoder();
      globalThis.Buffer = {
        from,
        concat(list) {
          let n = 0;
          for (const c of list)
            n += c.length;
          const out = new Uint8Array(n);
          let p = 0;
          for (const c of list) {
            out.set(c, p);
            p += c.length;
          }
          return wrap(out);
        },
        byteLength(s) {
          return enc3.encode(String(s)).length;
        },
        isBuffer: /* @__PURE__ */ __name2222222222((b) => b instanceof Uint8Array, "isBuffer")
      };
    }
    module.exports = globalThis.Buffer;
  }
});