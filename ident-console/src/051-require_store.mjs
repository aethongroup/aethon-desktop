var require_store = __commonJS({
  "src/store.js"(exports, module) {
    "use strict";
    var fs = require_empty();
    var path = require_empty();
    var Store = /* @__PURE__ */ __name22222222222(class {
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