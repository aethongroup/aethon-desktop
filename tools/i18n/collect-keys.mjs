#!/usr/bin/env node
/* Derive a product's English key list from what the app actually asks its translator for.
 *
 * Why: a list maintained beside the app measures a smaller surface than the product has.
 * LUCID's i18n-src.json was 22 strings behind the app; a static scan of the same app produced
 * 345 "findings" that were mostly code fragments. Both were numbers that measured nothing.
 * A static scan is a lower bound by construction, because these apps also call their translator
 * with variables, so this runs the app and records the arguments instead.
 *
 * Why the hook is inside the function: every translator here is closed over. window.L is
 * undefined on EON's page and LUCID's app.js is an IIFE, so nothing injected from index.html can
 * wrap them - an outside injection collects zero keys while the app renders perfectly. The one
 * line has to go inside the translator's body, which makes this a build-time transform of a copy.
 *
 *   node tools/i18n/collect-keys.mjs --product EON
 *   node tools/i18n/collect-keys.mjs --product LUCID --out lucid-web/i18n-keys.json --clicks 80
 *
 * The output is the asked-key list for that build. The walk only visits screens it can reach, so
 * the list is a floor: "a key the app asked for is missing from the packs" is a failure, "a pack
 * key the walk never asked for" is a report.
 */
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve } from 'node:path';
import { spawnSync, spawn } from 'node:child_process';

const arg = (n, d = null) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes('--' + n);

/* Per product: the directory the browser loads, the file holding the translator, the exact text
 * that starts its body, and where the keys file goes. CORTEX is minified and PRISM keeps its app
 * inline in index.html, so neither is listed yet: they need a source-level hook, not a bundle patch,
 * and pretending otherwise would ship a collector that silently records nothing. */
const PRODUCTS = {
  EON: {
    dir: 'eon-android-src/www',
    hook: { file: 'eon.js', find: 'function L(en){' },
    out: 'eon-android-src/www/i18n-keys.json',
  },
  LUCID: {
    dir: 'lucid-web',
    hook: { file: 'app.js', find: 'function packText(s) {' },
    out: 'lucid-web/i18n-keys.json',
  },
};

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

const WALKER = `<script>
document.addEventListener('click', function (e) {
  var a = e.target && e.target.closest ? e.target.closest('a') : null;
  if (a) { var h = a.getAttribute('href') || ''; if (h && h.charAt(0) !== '#') e.preventDefault(); }
}, true);
window.addEventListener('load', function () {
  setTimeout(function () {
    var els = [].slice.call(document.querySelectorAll('button,a,[role=tab],input[type=button]')).slice(0, __CLICKS__);
    var i = 0;
    function step() {
      if (i < els.length) { try { els[i].click(); } catch (e) {} i++; setTimeout(step, 120); }
      else {
        var uniq = {};
        (window.__K || []).forEach(function (x) { if (typeof x === 'string' && x) uniq[x] = 1; });
        // The keys go into the DOM, not document.title: the app updates its own title on state
        // changes and overwrites whatever the walk put there.
        var el = document.createElement('script');
        el.type = 'application/json'; el.id = '__keys';
        el.textContent = JSON.stringify({ asked: (window.__K || []).length, keys: Object.keys(uniq) });
        document.documentElement.appendChild(el);
      }
    }
    step();
  }, 600);
});
</script>`;

function main() {
  const name = arg('product');
  const spec = PRODUCTS[name];
  if (!spec) {
    console.error(`unknown product ${name || '(none)'}; known: ${Object.keys(PRODUCTS).join(', ')}`);
    return 2;
  }
  const root = resolve('.');
  const src = join(root, spec.dir);
  const out = resolve(arg('out', spec.out));
  const clicks = Number(arg('clicks', 60));
  const budget = Number(arg('budget', 20000));
  const chromeTimeout = Number(arg('chrome-timeout', 60000));
  if (!existsSync(src)) { console.error(`no such directory: ${spec.dir}`); return 2; }

  const work = mkdtempSync(join(tmpdir(), 'keys-'));
  cpSync(src, work, { recursive: true });

  const hookFile = join(work, spec.hook.file);
  let text = readFileSync(hookFile, 'utf8');
  const at = text.indexOf(spec.hook.find);
  if (at < 0) { console.error(`hook not found in ${spec.hook.file}: ${spec.hook.find}`); return 2; }
  const line = "try{(window.__K=window.__K||[]).push(arguments[0])}catch(e){}";
  const bodyAt = at + spec.hook.find.length;
  text = text.slice(0, bodyAt) + line + text.slice(bodyAt);
  writeFileSync(hookFile, text);

  // The walker is a file, not an inline script: a page with a content-security policy blocks
  // inline script and the walk then collects nothing while looking like it ran.
  const index = join(work, 'index.html');
  writeFileSync(join(work, '__walk.js'), WALKER.replace(/<\/?script>/g, '').replace('__CLICKS__', String(clicks)));
  writeFileSync(index, readFileSync(index, 'utf8').replace('</body>', '<script src="/__walk.js"></script></body>'));

  const port = 8100 + Math.floor(Math.random() * 800);
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: work, stdio: 'ignore' });
  setTimeout(() => {
    const started = Date.now();
    // chrome's child processes inherit the stdout pipe, so spawnSync on the binary itself never
    // returns; a shell redirect to a file gives us the DOM and a clean exit.
    const domFile = join(work, 'dom.html');
    const cmd = ['google-chrome', '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
      `--user-data-dir=${join(work, '.chrome')}`, '--disable-dev-shm-usage', `--virtual-time-budget=${budget}`,
      '--dump-dom', `http://127.0.0.1:${port}/index.html`, '>', domFile, '2>/dev/null'].join(' ');
    const chrome = spawnSync('sh', ['-c', cmd], { encoding: 'utf8', timeout: chromeTimeout });
    if (has('debug')) console.error(`chrome exit ${chrome.status} signal ${chrome.signal} error ${chrome.error || '-'}`);
    let dom = '';
    try { dom = readFileSync(domFile, 'utf8'); } catch {}
    const ms = Date.now() - started;
    try { server.kill(); } catch {}
    try { rmSync(work, { recursive: true, force: true }); } catch {}
    const m = /<script type="application\/json" id="__keys">(.*?)<\/script>/.exec(dom);
    if (!m) {
      console.error(`${name}: the walk produced no keys (chrome exit ${chrome.status}). Nothing written.`);
      return 1;
    }
    const got = JSON.parse(m[1]);
    if (!got.asked) {
      console.error(`${name}: the walk finished but the translator was never called. The hook is on the wrong function for this product; nothing written.`);
      return 1;
    }
    writeFileSync(out, JSON.stringify({ product: name, clicks, ms, asked: got.asked, keys: got.keys.sort() }, null, 1) + '\n');
    console.log(`${name}: ${got.keys.length} distinct keys from ${got.asked} calls in ${ms} ms -> ${arg('out', spec.out)}`);
    return 0;
  }, 800);
}

const rc = main();
if (typeof rc === 'number') process.exit(rc);
