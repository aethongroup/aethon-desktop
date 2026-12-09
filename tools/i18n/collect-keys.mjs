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
 * A COUNT FROM THIS TOOL IS ONLY COMPARABLE TO A RUN WITH THE SAME NETWORK RULES. The chrome it
 * launches is given --host-resolver-rules so external DNS fails fast instead of hanging the browser
 * on hosts this sandbox cannot reach. That means the page loads less and the walk reaches less: EON
 * measured 182 keys from 1,124 calls before that rule and 179 from 842 after it, with no change to
 * the app. Nobody should read that drop as three keys lost. The success line prints the rule it ran
 * under for the same reason.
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
    // Never inside the tree it walks: a run must not leave an untracked file in the source it is
    // measuring, or the next person debugging a dirty build will not think to look at the i18n tool.
    out: null,
  },
  LUCID: {
    dir: 'lucid-web',
    hook: { file: 'app.js', find: 'function packText(s) {' },
    out: null,
  },
  CORTEX: {
    // c(t) is the translator; every key passes through the legacy alias table _f first, so the
    // asked key is the argument before aliasing, which is what the packs are keyed by.
    dir: 'cortex/desk-src/app',
    hook: { file: 'app.js', find: 'function c(t){' },
    out: null,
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
    function keys(what) {
      var el = document.createElement('script');
      el.type = 'application/json'; el.id = '__keys';
      el.textContent = JSON.stringify(what);
      document.documentElement.appendChild(el);
    }
    function step() {
      try {
        if (i < els.length) {
          // Which click the page was on, written into the DOM rather than a console nobody reads:
          // when a click blocks the main thread this attribute is the only record of where it stopped.
          document.documentElement.setAttribute('data-walk', String(i));
          try { els[i].click(); } catch (e) {}
          i++; setTimeout(step, 120);
        } else {
          var uniq = {};
          (window.__K || []).forEach(function (x) { if (typeof x === 'string' && x) uniq[x] = 1; });
          // The keys go into the DOM, not document.title: the app updates its own title on state
          // changes and overwrites whatever the walk put there.
          keys({ asked: (window.__K || []).length, keys: Object.keys(uniq) });
        }
      } catch (e) {
        // A page that throws on click 40 reports click 40 instead of reporting nothing.
        keys({ asked: 0, keys: [], failedAt: i, error: String((e && e.message) || e) });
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
  const out = arg('out') ? resolve(arg('out'))
    : join(tmpdir(), `i18n-keys-${name.toLowerCase()}.json`);
  const clicks = Number(arg('clicks', 60));
  const budget = Number(arg('budget', 20000));
  const chromeTimeout = Number(arg('chrome-timeout', 180000));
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
      `--user-data-dir=${join(work, '.chrome')}`, '--disable-dev-shm-usage', '--disable-background-networking',
      // quoted: this string goes through `sh -c`, and an unquoted * glob-expands to the files in
      // the working directory, which mangles the flag and kills chrome with exit 13.
      `'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'`, `--virtual-time-budget=${budget}`,
      '--dump-dom', `http://127.0.0.1:${port}/index.html`, '>', domFile, '2>/dev/null'].join(' ');
    // The walk's own budget, not a blanket: 300 ms per click plus 30 s for load. A click that blocks
    // the main thread cannot report itself, so the only honest timeout is out here, and the message
    // below must not claim to know which click it was unless the page wrote that down.
    const walkTimeout = Math.min(chromeTimeout, 30000 + clicks * 300);
    const chrome = spawnSync('sh', ['-c', cmd], { encoding: 'utf8', timeout: walkTimeout });
    if (has('debug')) console.error(`chrome exit ${chrome.status} signal ${chrome.signal} error ${chrome.error || '-'}`);
    let dom = '';
    try { dom = readFileSync(domFile, 'utf8'); } catch {}
    const ms = Date.now() - started;
    try { server.kill(); } catch {}
    try { rmSync(work, { recursive: true, force: true }); } catch {}
    const m = /<script type="application\/json" id="__keys">(.*?)<\/script>/.exec(dom);
    if (!m) {
      // A killed browser and an empty walk are different failures and must not share a message:
      // a timeout that reads as "no keys" is the empty-result-looking-clean failure again.
      if (chrome.status === null) {
        let at = null;
        try { const d = readFileSync(domFile, 'utf8'); const mm = /data-walk="(\d+)"/.exec(d); if (mm) at = mm[1]; } catch {}
        const where = at === null
          ? 'The walk stopped at an unknown click: --dump-dom wrote no DOM after the kill, so nothing recorded where it was.'
          : `The page recorded it was on click ${at}.`;
        console.error(`${name}: chrome was killed after ${walkTimeout} ms (signal ${chrome.signal}); this is a timeout, not a zero-key result. ${where} Nothing written.`);
        process.exitCode = 3; return;
      }
      console.error(`${name}: the walk produced no keys (chrome exit ${chrome.status}). Nothing written.`);
      process.exitCode = 1; return;
    }
    const got = JSON.parse(m[1]);
    if (got.failedAt !== undefined) {
      console.error(`${name}: the walk threw on click ${got.failedAt}${got.error ? ': ' + got.error : ''}. Nothing written.`);
      process.exitCode = 1; return;
    }
    if (!got.asked) {
      console.error(`${name}: the walk finished but the translator was never called. The hook is on the wrong function for this product; nothing written.`);
      process.exitCode = 1; return;
    }
    writeFileSync(out, JSON.stringify({ product: name, clicks, ms, asked: got.asked, keys: got.keys.sort() }, null, 1) + '\n');
    // The rule goes on the success line so a copied number carries its conditions with it: the same
    // app measures fewer keys when external hosts are blocked, and a bare count invites the wrong
    // conclusion three weeks later.
    console.log(`${name}: ${got.keys.length} distinct keys from ${got.asked} calls in ${ms} ms -> ${out} [external hosts blocked by --host-resolver-rules: comparable only to a run with the same rule]`);
    return 0;
  }, 800);
}

const rc = main();
if (typeof rc === 'number') process.exit(rc);
