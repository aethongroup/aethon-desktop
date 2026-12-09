'use strict';
// Messages to the person running the server (Slack, Discord, Teams... anything that takes {"text": "..."}): SENTRIX_ALERT_WEBHOOK.
const { spawnSync } = require('child_process');
const url = () => process.env.SENTRIX_ALERT_WEBHOOK || '';
const body = (msg) => { const m = `[${process.env.SENTRIX_INSTANCE_NAME || 'sentrix'}] ${msg}`.slice(0, 1800); return JSON.stringify({ text: m, content: m }); };
async function alert(msg) {
  if (!url()) return false;
  try { return (await fetch(url(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: body(msg), signal: AbortSignal.timeout(5000) })).ok; } catch { return false; }
}
/** blocks (up to 6 s) so it can be used right before the process exits */
function alertSync(msg) {
  if (!url()) return false;
  const r = spawnSync(process.execPath, ['-e', "fetch(process.env.U,{method:'POST',headers:{'content-type':'application/json'},body:process.env.B,signal:AbortSignal.timeout(4000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"], { env: { ...process.env, U: url(), B: body(msg) }, timeout: 6000 });
  return r.status === 0;
}
module.exports = { alert, alertSync };
