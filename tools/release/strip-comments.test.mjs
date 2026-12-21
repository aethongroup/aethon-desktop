#!/usr/bin/env node
/* The scanner's own fault, planted: a require that is only documentation must not count, and a require
   that is really there must. Without the second case the first would pass by finding nothing at all. */
import { stripComments } from './strip-comments.mjs';

const REL = /require\(\s*['"](\.[^'"]*)['"]\s*\)/g;
const count = (src) => [...stripComments(src).matchAll(REL)].length;

const cases = [
  ['a require in a block comment is not a require', "/*\n *   const x = require('../../tools/desktop/shell/updatelog.cjs');\n */\nconst fs = require('fs');", 0],
  ['a require in a line comment is not a require', "// const a = require('./missing');\nconst b = 1;\n", 0],
  ['a relative require in code is still found', "const a = require('./missing');", 1],
  ['a URL in a string does not swallow the code after it', "const u = 'https://x.test/a';\nconst a = require('./missing');", 1],
  ['an absolute require is not this scanner\'s business', "const a = require('electron');", 0],
];
let bad = 0;
for (const [name, src, want] of cases) {
  const got = count(src);
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${got} relative require(s), wanted ${want}`);
}
console.log(bad ? `${bad} of ${cases.length} wrong` : `${cases.length} of ${cases.length} correct`);
process.exit(bad ? 1 : 0);
