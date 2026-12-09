'use strict';
// A sound is the only feedback that survives a fullscreen game.
const ps = require('./ps');

async function stopHeard(opts) {
  const o = opts || {};
  return ps.run('notify.ps1', { Mode: 'stop' }, { timeoutMs: o.timeoutMs || 5000 });
}

module.exports = { stopHeard };
