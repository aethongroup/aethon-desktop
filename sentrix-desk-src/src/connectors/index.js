'use strict';
const core = require('./core');
const list = [...core, ...require('./data'), ...require('./services'), require('./http'), require('./slack'), require('./smtp'), require('./agent')];
function createRegistry(extra = []) {
  const m = new Map();
  for (const c of [...list, ...extra]) m.set(c.type, c);
  return m;
}
module.exports = { createRegistry };
