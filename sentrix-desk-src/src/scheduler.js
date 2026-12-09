'use strict';
const cron = require('./cron');

class Scheduler {
  constructor(engine, opts = {}) { this.engine = engine; this.fired = new Set(); this.timer = null; this.log = opts.log || (() => {}); }
  /** Fires every active cron trigger whose expression matches the minute of `date`. Returns started run ids. */
  tick(date = new Date()) {
    const minute = Math.floor(date.getTime() / 60000);
    const ids = [];
    for (const wf of Object.values(this.engine.store.data.workflows)) {
      if (!wf.active) continue;
      const g = wf.versions[wf.versions.length - 1].graph;
      for (const n of g.nodes) {
        if (n.type !== 'trigger.cron') continue;
        const key = `${wf.id}:${n.id}:${minute}`;
        if (this.fired.has(key)) continue;
        let parsed;
        try { parsed = cron.parse(n.params.cron); } catch { continue; }
        if (!cron.matches(parsed, date, n.params.tz)) continue;
        this.fired.add(key);
        let run; try { ({ run } = this.engine.startRun(wf.id, { triggerNodeId: n.id, source: 'cron', payload: { scheduledFor: new Date(minute * 60000).toISOString(), cron: n.params.cron } })); } catch (e) { this.log(`cron skipped ${wf.name}: ${e.message}`); this.noteSkip(wf, e); continue; }
        ids.push(run.id); this.log(`cron fired ${wf.name} (${n.id})`);
      }
    }
    if (this.fired.size > 5000) this.fired = new Set([...this.fired].slice(-1000));
    return ids;
  }
  /** a scheduled run that could not start (plan limit, feature off...) is shown in the Audit tab, once a day per reason */
  noteSkip(wf, e) {
    const key = `${wf.id}:${e.message}:${new Date().toISOString().slice(0, 10)}`; this.skips = this.skips || new Set();
    if (this.skips.has(key)) return; if (this.skips.size > 1000) this.skips.clear(); this.skips.add(key);
    if (this.engine.audit) this.engine.audit('cron.skipped', wf.name, { reason: e.message }, 'scheduler');
  }
  start() {
    let last = Math.floor(Date.now() / 60000); // do not fire for the minute we start in
    this.timer = setInterval(() => { const m = Math.floor(Date.now() / 60000); if (m !== last) { last = m; this.tick(new Date()); } }, 1000);
    if (this.timer.unref) this.timer.unref();
  }
  stop() { clearInterval(this.timer); }
}
module.exports = { Scheduler };
