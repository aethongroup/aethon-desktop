var require_scheduler = __commonJS({
  "src/scheduler.js"(exports, module) {
    "use strict";
    var cron = require_cron();
    var Scheduler2 = /* @__PURE__ */ __name22222222222(class {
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