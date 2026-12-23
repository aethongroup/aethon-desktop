/* NO NATIVE DIALOGS IN A SHELL-FACING PAGE.
 *
 * The room page runs in three places: a browser, the phone's WebView and the desktop app. prompt(), confirm() and
 * alert() are not the same thing in those three. The phone's shell sets a plain WebChromeClient with no onJsPrompt,
 * so prompt() returns null and the button that called it does nothing at all - measured 2026-12-23: the code
 * screen's «+ مجلد» and «+ ملف» were wired to prompt(), so on the phone they were dead, which is his
 * «والمجلد والملف مش بيدخلني على حاجة». In a headless run the same call blocks the page instead of returning.
 *
 * So the rule is not "do not use dialogs in this one place": it is that a page which ships inside a shell may not
 * call them at all. Input is asked for in the page, and a warning is a line on the screen.
 *
 * What it looks at: the shipped page's own scripts (app.js, workspace.js, code.js, chat.js, explain.js, sim.js,
 * i18n.js, version-check.js), and the packaged copy too when one is given, so a generated bundle cannot smuggle a
 * dialog in after the source was checked.
 *
 * Run: node check/no-native-dialogs.mjs [dir...]
 *      node check/no-native-dialogs.mjs --self-test     planted cases, so the shape of a catch is known
 */
import fs from 'node:fs';
import path from 'node:path';

const SELF = process.argv.includes('--self-test');
const PAGES = ['app.js', 'workspace.js', 'code.js', 'chat.js', 'explain.js', 'sim.js', 'i18n.js', 'version-check.js'];

/* A call, not a mention. `window.prompt` written in a comment is prose; `prompt(` in code is a call. Strings and
   comments are stripped before the scan, because a page that names the rule in a comment must not fail it. */
const strip = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1 ')
  .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
  .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
  .replace(/`(?:[^`\\]|\\.)*`/g, '``');

const CALL = /(^|[^A-Za-z0-9_$.])(?:window\s*\.\s*)?(prompt|confirm|alert)\s*\(/g;

export function findDialogs(src) {
  const hits = [];
  const code = strip(String(src || ''));
  let m;
  CALL.lastIndex = 0;
  while ((m = CALL.exec(code))) {
    const name = m[2];
    const line = code.slice(0, m.index + m[1].length).split('\n').length;
    hits.push({ name, line });
  }
  return hits;
}

if (SELF) {
  let cases = 0, failed = 0;
  const check = (name, ok, detail) => {
    console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name}${ok ? '' : ' -> ' + detail}`);
    if (ok) cases += 1; else failed += 1;
  };
  const one = (s) => findDialogs(s).length;
  check('a bare prompt() is caught', one('const n = prompt("name");') === 1, String(one('const n = prompt("name");')));
  check('window.confirm is caught', one('if (window.confirm("sure?")) go();') === 1, String(one('if (window.confirm("sure?")) go();')));
  check('window . alert with spaces is caught', one('window . alert ("hi")') === 1, String(one('window . alert ("hi")')));
  check('a method called prompt on an object is not the dialog', one('x.prompt("a"); y.confirm(1)') === 0, String(one('x.prompt("a"); y.confirm(1)')));
  check('a word that only ends in prompt is not the dialog', one('reprompt(1); myalert(2)') === 0, String(one('reprompt(1); myalert(2)')));
  check('a mention in a line comment is prose, not a call', one('// never call prompt() here\nconst a = 1;') === 0, String(one('// never call prompt() here\nconst a = 1;')));
  check('a mention in a block comment is prose', one('/* prompt( is banned */\nconst a = 1;') === 0, String(one('/* prompt( is banned */\nconst a = 1;')));
  check('a dialog named inside a string is not a call', one('const s = "prompt(x)";') === 0, String(one('const s = "prompt(x)";')));
  check('the line number is the call\'s own line', (findDialogs('a\nb\nconfirm("x")')[0] || {}).line === 3, JSON.stringify(findDialogs('a\nb\nconfirm("x")')));
  console.log(`${failed ? 'FAIL' : 'PASS'}: ${cases} self-test cases, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

const dirs = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const roots = dirs.length ? dirs : [path.join(import.meta.dirname, '..', 'app')];
let bad = 0, scanned = 0;
for (const root of roots) {
  for (const name of PAGES) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    scanned += 1;
    const hits = findDialogs(fs.readFileSync(file, 'utf8'));
    for (const h of hits) {
      bad += 1;
      console.log(`FAIL: ${path.relative(process.cwd(), file)}:${h.line} calls ${h.name}() - a shell swallows it (the phone has no prompt) or a headless run blocks on it. Ask in the page instead.`);
    }
  }
}
if (!scanned) { console.log('FAIL: no page scripts found to scan'); process.exit(1); }
console.log(bad ? `FAIL: ${bad} native dialog call(s) in a shell-facing page` : `PASS: ${scanned} page scripts, no prompt/confirm/alert calls`);
process.exit(bad ? 1 : 0);
