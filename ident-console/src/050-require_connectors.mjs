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
    __name22222222222(createRegistry, "createRegistry");
    module.exports = { createRegistry };
  }
});