'use strict';
// JSON-file store with atomic writes. Same small interface a SQL store would implement.
const fs = require('fs');
const path = require('path');

class Store {
  constructor(file) {
    this.file = file || null;
    this.data = { workflows: {}, runs: [] };
    this.timer = null;
    if (this.file && fs.existsSync(this.file)) this.data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
  }
  save() {
    if (!this.file || this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 50);
    if (this.timer.unref) this.timer.unref();
  }
  flush() {
    if (!this.file) return;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}
module.exports = { Store };
