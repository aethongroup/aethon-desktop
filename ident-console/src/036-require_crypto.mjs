var require_crypto = __commonJS({
  "worker/shims/crypto.js"(exports, module) {
    "use strict";
    function randomBytes(n) {
      const a = new Uint8Array(n);
      crypto.getRandomValues(a);
      let hex2 = "";
      for (let i = 0; i < a.length; i++)
        hex2 += a[i].toString(16).padStart(2, "0");
      return { length: n, toString: /* @__PURE__ */ __name2222222222(() => hex2, "toString") };
    }
    __name(randomBytes, "randomBytes");
    __name2(randomBytes, "randomBytes");
    __name22(randomBytes, "randomBytes");
    __name222(randomBytes, "randomBytes");
    __name2222(randomBytes, "randomBytes");
    __name22222(randomBytes, "randomBytes");
    __name222222(randomBytes, "randomBytes");
    __name2222222(randomBytes, "randomBytes");
    __name22222222(randomBytes, "randomBytes");
    __name222222222(randomBytes, "randomBytes");
    __name2222222222(randomBytes, "randomBytes");
    __name22222222222(randomBytes, "randomBytes");
    function randomUUID() {
      return crypto.randomUUID();
    }
    __name(randomUUID, "randomUUID");
    __name2(randomUUID, "randomUUID");
    __name22(randomUUID, "randomUUID");
    __name222(randomUUID, "randomUUID");
    __name2222(randomUUID, "randomUUID");
    __name22222(randomUUID, "randomUUID");
    __name222222(randomUUID, "randomUUID");
    __name2222222(randomUUID, "randomUUID");
    __name22222222(randomUUID, "randomUUID");
    __name222222222(randomUUID, "randomUUID");
    __name2222222222(randomUUID, "randomUUID");
    __name22222222222(randomUUID, "randomUUID");
    module.exports = { randomBytes, randomUUID };
  }
});