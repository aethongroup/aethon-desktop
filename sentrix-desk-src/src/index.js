'use strict';
const path = require('path');
const { Engine } = require('./engine');
const { Scheduler } = require('./scheduler');
const { createServer } = require('./server');

function secretsFromEnv(env = process.env) {
  const s = {};
  for (const [k, v] of Object.entries(env)) if (k.startsWith('SENTRIX_SECRET_')) s[k.slice('SENTRIX_SECRET_'.length)] = v;
  return s;
}

function start(env = process.env) {
  const port = Number(env.PORT || 8787), host = env.HOST || '127.0.0.1';
  const smtp = env.SENTRIX_SMTP_HOST ? { host: env.SENTRIX_SMTP_HOST, port: Number(env.SENTRIX_SMTP_PORT || 587), user: env.SENTRIX_SMTP_USER, pass: env.SENTRIX_SMTP_PASS, from: env.SENTRIX_SMTP_FROM, requireTls: env.SENTRIX_SMTP_REQUIRE_TLS === '1' } : undefined;
  const engine = new Engine({ file: path.join(env.DATA_DIR || './data', 'store.json'), secrets: secretsFromEnv(env), smtp, allowPrivate: env.SENTRIX_ALLOW_PRIVATE === '1', autoResume: env.SENTRIX_AUTO_RESUME === '1', retentionDays: Number(env.SENTRIX_RETENTION_DAYS || 0) });
  const log = (...a) => console.log(new Date().toISOString(), ...a);
  const scheduler = new Scheduler(engine, { log });
  const server = createServer(engine, { apiKey: env.SENTRIX_API_KEY, log, trustProxy: env.SENTRIX_TRUST_PROXY === '1', hookRate: Number(env.SENTRIX_HOOK_RATE || 300), authFailRate: Number(env.SENTRIX_AUTH_FAIL_RATE || 20) });
  if (!env.SENTRIX_API_KEY && host !== '127.0.0.1') log('WARNING: SENTRIX_API_KEY is not set and HOST is not loopback. The management API is open.');
  server.listen(port, host, () => log(`Sentrix engine listening on http://${host}:${port}`));
  scheduler.start();
  const stop = () => { scheduler.stop(); engine.store.flush(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  return { engine, server, scheduler };
}

if (require.main === module) start();
module.exports = { start, secretsFromEnv, Engine, Scheduler, createServer };
