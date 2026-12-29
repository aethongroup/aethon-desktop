#!/usr/bin/env node
/*
 * The shared account control must always carry an accessible name, whatever the host page declares.
 *
 * WHY THIS IS A GATE AND NOT A PARAGRAPH. datum-account.js is loaded by five products (LUCID, PRISM, CORTEX,
 * REDLINE, EON) and draws the only sign-in control any of them has. Until 2026-12-29 it removed that control's
 * aria-label and blanked its visible label whenever the host page had not declared a language, on the reasoning
 * that an English word on a page that has not said it is English is worse than no word. Measured on the live
 * LUCID page that day: with lang removed, the control read back aria-label=null and no text at all. A screen
 * reader user cannot find a control that announces nothing, so sign-in was unreachable - a door that does not
 * open, which is worse than a door with the wrong sign.
 *
 * HOW IT LOOKS. It runs the real script - fetched from the URL the products load, or read from a file - against
 * a stub DOM built from what the script actually touches, in two states: a page that declares a language, and a
 * page that declares none. In both, the control must come back with a name. The stub is a stand-in for a browser
 * and is not one; what it proves is that the script's own branches cannot leave the control nameless, which is
 * the defect this gate exists for.
 *
 * usage:
 *   account-control-name.mjs                       check the live component the products load
 *   account-control-name.mjs --script FILE         check a candidate file before it is deployed
 *   account-control-name.mjs --self-test           prove the gate catches a nameless control
 *   account-control-name.mjs --write               record today's finding in the baseline
 *
 * exit: 0 the control carries a name in both states, 1 it does not (the finding), 3 could not run.
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const LIVE = 'https://datumhq.pages.dev/datum-account.js';
const BASELINE = join(ROOT, 'tools', 'release', 'account-control-name.baseline.txt');
const LOCALE = 'ar-EG';   // a locale that is not English, so a name taken from it cannot be confused with the fallback

function El(tag) {
  const el = {
    tagName: tag.toUpperCase(),
    children: [],
    attrs: {},
    style: {},
    dataset: {},
    classList: {
      _s: new Set(),
      add(...c) { c.forEach((x) => this._s.add(x)); },
      remove(...c) { c.forEach((x) => this._s.delete(x)); },
      toggle(c, on) { if (on === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else { on ? this._s.add(c) : this._s.delete(c); } },
      contains(c) { return this._s.has(c); },
    },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    removeAttribute(k) { delete this.attrs[k]; },
    hasAttribute(k) { return k in this.attrs; },
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    insertBefore(c) { this.children.unshift(c); c.parentNode = this; return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    focus() {}, blur() {}, click() {}, closest() { return null; },
    getBoundingClientRect() { return { width: 120, height: 36, top: 0, left: 0, right: 120, bottom: 36, x: 0, y: 0 }; },
    querySelector(sel) { return find(this, sel); },
    querySelectorAll(sel) { const out = []; walk(this, (n) => { if (matches(n, sel)) out.push(n); }); return out; },
    get firstElementChild() { return this.children[0] || null; },
    get textContent() { return this._text !== undefined ? this._text : this.children.map((c) => c.textContent).join(''); },
    set textContent(v) { this._text = String(v); this.children = []; },
    set innerHTML(html) { this.children = []; this._text = undefined; this._html = html; parseInto(this, html); },
    get innerHTML() { return this._html || ''; },
  };
  return el;
}

function parseInto(parent, html) {
  const rx = /<(span|svg|circle|path|div|button)\b([^>]*)>/g;
  let m;
  while ((m = rx.exec(html))) {
    const el = El(m[1]);
    const cls = /class="([^"]*)"/.exec(m[2]);
    if (cls) cls[1].split(/\s+/).filter(Boolean).forEach((c) => el.classList.add(c));
    const aria = /aria-label="([^"]*)"/.exec(m[2]);
    if (aria) el.setAttribute('aria-label', aria[1]);
    if (/aria-hidden="true"/.test(m[2])) el.setAttribute('aria-hidden', 'true');
    parent.appendChild(el);
  }
}

function walk(node, fn) { fn(node); node.children.forEach((c) => walk(c, fn)); }
function matches(node, sel) {
  if (sel.startsWith('.')) return node.classList.contains(sel.slice(1));
  // [attr] and [attr=value]: the component and its fixtures both ask for the mount by its data attribute.
  const attr = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel);
  if (attr) {
    const v = node.getAttribute(attr[1]);
    return attr[2] === undefined ? v !== null : v === attr[2];
  }
  return node.tagName.toLowerCase() === sel.toLowerCase();
}
function find(node, sel) {
  let hit = null;
  walk(node, (n) => { if (!hit && matches(n, sel)) hit = n; });
  return hit;
}

/* One run: the script text, and the lang the host page declares ('none' for a page that declares nothing). */
function runOnce(src, lang) {
  const html = El('html');
  const body = El('body');
  if (lang !== 'none') html.setAttribute('lang', lang);
  const mount = El('span');
  mount.setAttribute('data-datum-account', '');
  body.appendChild(mount);

  const document = {
    documentElement: html,
    body,
    head: El('head'),
    readyState: 'complete',
    createElement: (t) => El(t),
    createTextNode: (t) => ({ textContent: t, children: [] }),
    getElementById: () => null,
    querySelector: (s) => find(body, s) || find(html, s),
    querySelectorAll: (s) => { const out = []; walk(body, (n) => { if (matches(n, s)) out.push(n); }); return out; },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    cookie: '',
  };
  const win = {
    document,
    navigator: { language: LOCALE, languages: [LOCALE] },
    location: { href: 'https://lucid-aethon.pages.dev/', hostname: 'lucid-aethon.pages.dev', pathname: '/', search: '', hash: '' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    fetch: () => Promise.reject(new Error('no network in the stub')),
    setTimeout, clearTimeout, setInterval, clearInterval,
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    requestAnimationFrame: (f) => setTimeout(f, 0),
    console,
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    CustomEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o || {}); } },
    Event: class { constructor(t) { this.type = t; } },
    getSelection: () => null,
  };

  const names = ['window', 'document', 'navigator', 'location', 'localStorage', 'sessionStorage', 'matchMedia',
    'getComputedStyle', 'fetch', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
    'requestAnimationFrame', 'console', 'MutationObserver', 'ResizeObserver', 'CustomEvent', 'Event', 'getSelection',
    'innerWidth', 'innerHeight', 'devicePixelRatio'];
  const args = [win, document, win.navigator, win.location, win.localStorage, win.sessionStorage, win.matchMedia,
    win.getComputedStyle, win.fetch, setTimeout, clearTimeout, setInterval, clearInterval, win.requestAnimationFrame,
    console, win.MutationObserver, win.ResizeObserver, win.CustomEvent, win.Event, win.getSelection, 390, 844, 2];
  try {
    new Function(...names, 'with (window) { ' + src + '\n}')(...args);
  } catch (e) {
    return { error: String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ') };
  }
  const btn = find(body, 'button') || (mount.children.length ? mount.children[0] : null);
  const lbl = btn ? find(btn, '.lbl') : null;
  return {
    tag: btn ? btn.tagName : null,
    aria: btn ? btn.getAttribute('aria-label') : null,
    lbl: lbl ? lbl.textContent : null,
    title: btn ? btn.getAttribute('title') : null,
    name: btn ? String((btn.getAttribute('aria-label') || '') + ' ' + (btn.textContent || '')).trim() : '',
  };
}

function named(r) {
  return !r.error && !!r.name;
}

function check(src, label) {
  const declared = runOnce(src, 'en');
  const absent = runOnce(src, 'none');
  const ok = named(declared) && named(absent);
  const line = `  ${label}\n`
    + `    page declares lang="en": aria-label=${JSON.stringify(declared.aria)} label=${JSON.stringify(declared.lbl)}\n`
    + `    page declares nothing:     aria-label=${JSON.stringify(absent.aria)} label=${JSON.stringify(absent.lbl)}`;
  return { ok, line, declared, absent };
}

function readBaseline() {
  try {
    return readFileSync(BASELINE, 'utf8').split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
  } catch {
    return [];
  }
}

function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'acct-name-'));
  let bad = 0, total = 0;
  const good = `(function(){
    var mount=document.querySelector('[data-datum-account]');
    var btn=document.createElement('button');
    mount.appendChild(btn);
    btn.innerHTML='<span class="lbl"></span>';
    var ar=/^ar/.test((document.documentElement.getAttribute('lang')||navigator.language||'en'));
    var word=ar?'\\u062a\\u0633\\u062c\\u064a\\u0644 \\u0627\\u0644\\u062f\\u062e\\u0648\\u0644':'Sign in';
    btn.querySelector('.lbl').textContent=word;
    btn.setAttribute('aria-label',word);
  })();`;
  // The shape the live component had: no lang on the page means no name at all.
  const defect = `(function(){
    var mount=document.querySelector('[data-datum-account]');
    var btn=document.createElement('button');
    mount.appendChild(btn);
    btn.innerHTML='<span class="lbl"></span>';
    var declared=!!((document.documentElement.getAttribute('lang')||document.body.getAttribute('lang')||'').trim());
    btn.querySelector('.lbl').textContent = declared ? 'Sign in' : '';
    if (declared) btn.setAttribute('aria-label','Sign in'); else btn.removeAttribute('aria-label');
  })();`;
  const files = { 'good.js': good, 'defect.js': defect };
  for (const [name, src] of Object.entries(files)) writeFileSync(join(dir, name), src);
  try {
    const g = check(readFileSync(join(dir, 'good.js'), 'utf8'), 'a control that always names itself');
    total++; if (g.ok) console.log('ok   the gate passes a control that always names itself'); else { bad++; console.log('FAIL the gate refused a good control\n' + g.line); }
    const d = check(readFileSync(join(dir, 'defect.js'), 'utf8'), 'the live defect');
    total++; if (!d.ok) console.log('ok   the gate refuses the shape the live component had'); else { bad++; console.log('FAIL the gate passed a nameless control\n' + d.line); }
    // and a script that throws must be could-not-run, never a pass
    const broken = check('this is not javascript', 'broken');
    total++; if (!broken.ok) console.log('ok   a script that does not run is a refusal, not a pass'); else { bad++; console.log('FAIL a broken script passed'); }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(`self-test: ${total - bad}/${total}`);
  return bad === 0 ? 0 : 1;
}

const argv = process.argv.slice(2);
if (argv.includes('--self-test')) process.exit(selfTest());

let src, label;
if (argv.includes('--script')) {
  const p = argv[argv.indexOf('--script') + 1];
  try {
    src = readFileSync(p, 'utf8');
    label = p;
  } catch (e) {
    console.log(`COULD-NOT-RUN: ${p} could not be read (${e.message}), so nothing is claimed about the control`);
    process.exit(3);
  }
} else {
  label = LIVE;
  try {
    const r = await fetch(LIVE, { redirect: 'follow' });
    if (!r.ok) {
      console.log(`COULD-NOT-RUN: ${LIVE} answered ${r.status}, so the control was not measured`);
      process.exit(3);
    }
    src = await r.text();
  } catch (e) {
    console.log(`COULD-NOT-RUN: ${LIVE} could not be fetched (${e.message}), so the control was not measured`);
    process.exit(3);
  }
}

const res = check(src, label);
const recorded = readBaseline();
if (argv.includes('--write')) {
  writeFileSync(BASELINE, [
    '# The shared account control as it is deployed, when it does not name itself on a page that declares no language.',
    '# THIS LIST MAY ONLY SHRINK: when the fix is deployed, delete the line so the gate reports it stale.',
    res.ok ? '' : `nameless-without-lang  # ${label}`,
    '',
  ].join('\n'));
  console.log(res.ok ? 'the deployed control names itself in both states; the baseline is empty'
                     : `recorded: the deployed control is nameless on a page that declares no language (${label})`);
  process.exit(0);
}

if (res.ok) {
  if (recorded.length) {
    console.log(`FAIL: the baseline still records a nameless control, and ${label} now names itself in both states. `
      + 'Delete the line, so the list keeps meaning what it says.');
    process.exit(1);
  }
  console.log(`PASS: the account control names itself with and without a declared page language (${label})`);
  process.exit(0);
}
console.log(res.line);
if (recorded.length) {
  console.log(`KNOWN: the control is nameless on a page that declares no language, which is the recorded state (${label})`);
  process.exit(0);
}
console.log('FAIL: the account control has no accessible name in at least one state. A screen reader user cannot '
  + 'find a control that announces nothing, so sign-in is unreachable. The name must come from the host page when '
  + 'it declares a language, and from navigator.language otherwise.');
process.exit(1);
