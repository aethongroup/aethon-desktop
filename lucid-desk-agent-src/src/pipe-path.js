'use strict';
// Where the pipe lives, per platform. On Windows a named pipe is the only
// option: net given a filesystem path tries to bind a Unix domain socket and
// fails with EACCES. One function so production and tests cannot disagree.
const os = require('os');
const path = require('path');

const DEFAULT_NAME = 'lucid-agent-v1';

function defaultPipePath(opts) {
  const o = opts || {};
  const platform = o.platform || process.platform;
  const name = o.name || DEFAULT_NAME;
  if (platform === 'win32') return '\\\\.\\pipe\\' + name;
  return path.join(o.dir || os.tmpdir(), name + '.sock');
}

function isNamedPipe(p) {
  return typeof p === 'string' && /^\\\\\.\\pipe\\/i.test(p);
}

module.exports = { defaultPipePath, isNamedPipe, DEFAULT_NAME };
