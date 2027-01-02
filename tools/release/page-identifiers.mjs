#!/usr/bin/env node
/* A page's inline script can parse and still be dead on its first line.

   2027-01-02: the downloads page carried an honest line - "This list may be behind" - that was in the DOM and
   could never be displayed. The script that reveals it called fetch with a deadline of FETCH_MS, an identifier
   that exists in the generator (tools/release/derive-downloads.mjs, `Number(process.env.FETCH_MS || 30000)`)
   and was never emitted into the page. In the browser it is undefined, so the fetch threw a ReferenceError
   synchronously, inside that script's own try/catch, and said nothing. Two more detectors died the same way:
   the router-down alarm (its readVersion() threw before Promise.all) and the click handler that sends a
   download through our own door (its 2s fallback timer saved the click, so every download quietly went to
   github.com instead).

   check-inline-scripts.mjs could not see any of it: it asks node to PARSE the script, and a ReferenceError is
   not a parse error. A checker that reads code instead of running it can always say yes to a script that
   throws on its first line.

   So this asks the other question: every identifier the page's own scripts reference must be declared by the
   page, or be something the browser itself provides. It reads the code the way the engine would, not by
   running it, because the failure we are hunting is exactly the one a try/catch swallows.

   Exit 0 every referenced identifier is defined, 1 at least one is not (named with its page line),
   3 could not run (a page that could not be read), 4 the page carries no inline script at all.

   usage: node tools/release/page-identifiers.mjs <page.html> [...]
          node tools/release/page-identifiers.mjs --self-test (also --selftest)
*/
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { inlineScripts } from './check-inline-scripts.mjs';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

/* Words that are never a reference to a value. */
const KEYWORDS = new Set(['break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default',
  'delete', 'do', 'else', 'export', 'extends', 'finally', 'for', 'function', 'if', 'import', 'in',
  'instanceof', 'let', 'new', 'return', 'super', 'switch', 'this', 'throw', 'try', 'typeof', 'var', 'void',
  'while', 'with', 'yield', 'await', 'async', 'of', 'static', 'get', 'set', 'true', 'false', 'null']);

/* What the browser puts in scope before the page's own code runs. A name here is not the page's to declare.
   The list is deliberately generous: this check exists to catch a name the PAGE was supposed to emit, and a
   false red on `document` would teach everyone to ignore it. */
const BROWSER_GLOBALS = new Set([
  'window', 'document', 'navigator', 'location', 'history', 'screen', 'self', 'top', 'parent', 'frames',
  'localStorage', 'sessionStorage', 'console', 'fetch', 'Headers', 'Request', 'Response', 'FormData', 'Blob',
  'File', 'FileReader', 'URL', 'URLSearchParams', 'AbortController', 'AbortSignal', 'Event', 'CustomEvent',
  'EventTarget', 'DOMParser', 'XMLHttpRequest', 'WebSocket', 'Image', 'Audio', 'Node', 'Element', 'HTMLElement',
  'MutationObserver', 'IntersectionObserver', 'ResizeObserver', 'customElements', 'getComputedStyle',
  'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback',
  'addEventListener', 'removeEventListener', 'dispatchEvent', 'scrollTo', 'scrollBy', 'open', 'close', 'focus',
  'blur', 'alert', 'confirm', 'prompt', 'print', 'postMessage', 'atob', 'btoa', 'crypto', 'performance',
  'structuredClone', 'queueMicrotask', 'devicePixelRatio', 'innerWidth', 'innerHeight', 'scrollX', 'scrollY',
  'TextEncoder', 'TextDecoder', 'Intl', 'CSS', 'visualViewport', 'matchMedia',
  /* The language's own globals, which a page may use without declaring them. */
  'globalThis', 'undefined', 'NaN', 'Infinity', 'Object', 'Array', 'ArrayBuffer', 'Atomics', 'BigInt',
  'BigInt64Array', 'BigUint64Array', 'Boolean', 'DataView', 'Date', 'decodeURI', 'decodeURIComponent',
  'encodeURI', 'encodeURIComponent', 'Error', 'EvalError', 'Float32Array', 'Float64Array', 'Function',
  'Int8Array', 'Int16Array', 'Int32Array', 'isFinite', 'isNaN', 'JSON', 'Map', 'Math', 'Number', 'parseFloat',
  'parseInt', 'Promise', 'Proxy', 'RangeError', 'ReferenceError', 'Reflect', 'RegExp', 'Set', 'String',
  'Symbol', 'SyntaxError', 'TypeError', 'Uint8Array', 'Uint8ClampedArray', 'Uint16Array', 'Uint32Array',
  'URIError', 'WeakMap', 'WeakRef', 'WeakSet', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval']);

const ID_START = /[A-Za-z_$]/;
const ID_PART = /[A-Za-z0-9_$]/;
const isIdStart = (c) => c !== undefined && (ID_START.test(c) || c > '\u007f');
const isIdPart = (c) => c !== undefined && (ID_PART.test(c) || c > '\u007f');

/* A regex may start after these and nowhere else. Getting this wrong turns a division into a regex and eats
   the rest of the line, so the rule is the conservative one the language itself uses. */
const REGEX_AFTER_KEYWORD = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void',
  'throw', 'case', 'do', 'else', 'yield', 'await']);

function tokenize(code, baseLine = 1) {
  const toks = [];
  let i = 0;
  let line = baseLine;
  const n = code.length;
  const last = () => (toks.length ? toks[toks.length - 1] : null);
  const regexAllowed = () => {
    const t = last();
    if (!t) return true;
    if (t.t === 'id') return REGEX_AFTER_KEYWORD.has(t.v);
    if (t.t === 'num' || t.t === 'str' || t.t === 'regex' || t.t === 'tmpl') return false;
    return !(t.v === ')' || t.v === ']' || t.v === '}');
  };
  const push = (t, v, ln) => toks.push({ t, v, line: ln });

  while (i < n) {
    const c = code[i];
    if (c === '\n') { line += 1; i += 1; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') { i += 1; continue; }
    if (c === '/' && code[i + 1] === '/') { while (i < n && code[i] !== '\n') i += 1; continue; }
    if (c === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) { if (code[i] === '\n') line += 1; i += 1; }
      i += 2;
      continue;
    }
    if (c === '"' || c === "'") {
      const startLine = line;
      i += 1;
      while (i < n && code[i] !== c) {
        if (code[i] === '\\') { if (code[i + 1] === '\n') line += 1; i += 2; continue; }
        if (code[i] === '\n') line += 1;
        i += 1;
      }
      i += 1;
      push('str', '', startLine);
      continue;
    }
    if (c === '`') {
      const startLine = line;
      i += 1;
      let seg = '';
      let segLine = line;
      while (i < n && code[i] !== '`') {
        if (code[i] === '\\') { i += 2; continue; }
        if (code[i] === '\n') { line += 1; i += 1; continue; }
        if (code[i] === '$' && code[i + 1] === '{') {
          i += 2;
          let depth = 1;
          seg = '';
          segLine = line;
          while (i < n && depth > 0) {
            const d = code[i];
            if (d === '{') depth += 1;
            else if (d === '}') { depth -= 1; if (depth === 0) break; }
            if (d === '\n') line += 1;
            seg += d;
            i += 1;
          }
          for (const t of tokenize(seg, segLine)) toks.push(t);
          i += 1;
          continue;
        }
        i += 1;
      }
      i += 1;
      push('tmpl', '', startLine);
      continue;
    }
    if (c === '/' && regexAllowed()) {
      const startLine = line;
      i += 1;
      let inClass = false;
      while (i < n) {
        const d = code[i];
        if (d === '\\') { i += 2; continue; }
        if (d === '\n') break;
        if (d === '[') inClass = true;
        else if (d === ']') inClass = false;
        else if (d === '/' && !inClass) { i += 1; break; }
        i += 1;
      }
      while (i < n && isIdPart(code[i])) i += 1;
      push('regex', '', startLine);
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(code[i + 1] || ''))) {
      const startLine = line;
      while (i < n && /[0-9a-fA-FxXoObBeE._]/.test(code[i])) i += 1;
      push('num', '', startLine);
      continue;
    }
    if (isIdStart(c)) {
      const startLine = line;
      let v = '';
      while (i < n && isIdPart(code[i])) { v += code[i]; i += 1; }
      push('id', v, startLine);
      continue;
    }
    if (c === '?' && code[i + 1] === '.' && !/[0-9]/.test(code[i + 2] || '')) {
      push('punct', '?.', line); i += 2; continue;
    }
    if (c === '=' && code[i + 1] === '>') { push('punct', '=>', line); i += 2; continue; }
    push('punct', c, line);
    i += 1;
  }
  return toks;
}

/* Every name this page's scripts declare anywhere, in any of them: a var in the first script is in scope in
   the third, which is exactly how the downloads page was meant to carry its deadline. Over-declaring is safe
   here - a name wrongly counted as declared is a miss, a name wrongly counted as free is a false red - so
   destructuring and parameter lists declare every identifier they contain. */
function declaredNames(toks) {
  const out = new Set();
  /* One declarator run, read without consuming the outer scan: `var down=function(){ var n=1; }` declares
     down here and n when the outer scan reaches that inner var. The first version of this skipped the run's
     whole body, so a var declared inside any function was invisible - it reported `n`, a name the page does
     declare, which is the false red that would have made the check worth ignoring. */
  const declareRun = (from) => {
    let depth = 0;
    let wantName = true;
    for (let j = from; j < toks.length; j += 1) {
      const t = toks[j];
      if (t.t === 'punct') {
        if (t.v === '(' || t.v === '[' || t.v === '{') depth += 1;
        else if (t.v === ')' || t.v === ']' || t.v === '}') { depth -= 1; if (depth < 0) return; }
        else if (t.v === ',') wantName = true;
        else if (t.v === ';' && depth <= 0) return;
        else if (t.v === '=' && depth === 0) wantName = false;
        continue;
      }
      if (t.t !== 'id') continue;
      if (wantName) {
        const prev = toks[j - 1];
        if (!prev || prev.v !== '.') { out.add(t.v); wantName = false; }
        continue;
      }
      /* A statement keyword ends this declarator: whatever it declares is found by the outer scan. */
      if (depth === 0 && ['function', 'if', 'for', 'while', 'return', 'var', 'let', 'const', 'switch',
        'throw', 'try'].includes(t.v)) return;
    }
  };
  const paramsOf = (openIndex) => {
    let depth = 0;
    for (let j = openIndex; j < toks.length; j += 1) {
      const t = toks[j];
      if (t.t === 'punct' && t.v === '(') depth += 1;
      else if (t.t === 'punct' && t.v === ')') {
        depth -= 1;
        if (depth === 0) return j;
      } else if (t.t === 'id' && depth === 1) {
        const prev = toks[j - 1];
        if (!prev || (prev.v !== '.' && prev.v !== '?.')) out.add(t.v);
      }
    }
    return toks.length;
  };
  for (let i = 0; i < toks.length; i += 1) {
    const t = toks[i];
    if (t.t !== 'id') continue;
    if (t.v === 'var' || t.v === 'let' || t.v === 'const') { declareRun(i + 1); continue; }
    if (t.v === 'function') {
      let j = i + 1;
      if (toks[j] && toks[j].t === 'id') { out.add(toks[j].v); j += 1; }
      if (toks[j] && toks[j].v === '(') { i = paramsOf(j); }
      continue;
    }
    if (t.v === 'class' && toks[i + 1] && toks[i + 1].t === 'id') { out.add(toks[i + 1].v); continue; }
    if (t.v === 'catch' && toks[i + 1] && toks[i + 1].v === '(') { i = paramsOf(i + 1); continue; }
  }
  /* Arrow parameters: `(a, b) =>` and `a =>`. */
  for (let i = 0; i < toks.length; i += 1) {
    if (!(toks[i].t === 'punct' && toks[i].v === '=>')) continue;
    const prev = toks[i - 1];
    if (prev && prev.t === 'id') { out.add(prev.v); continue; }
    if (prev && prev.t === 'punct' && prev.v === ')') {
      let depth = 0;
      for (let j = i - 1; j >= 0; j -= 1) {
        const t = toks[j];
        if (t.t === 'punct' && t.v === ')') depth += 1;
        else if (t.t === 'punct' && t.v === '(') {
          depth -= 1;
          if (depth === 0) { paramsOf(j); break; }
        }
      }
    }
  }
  return out;
}

/* The identifiers a script reads, with the ones that are a property or a key left out. A name used only as a
   property (r.ok) or as an object key ({ok: 1}) is not a reference and must never be reported. */
function referencedNames(toks) {
  const out = [];
  for (let i = 0; i < toks.length; i += 1) {
    const t = toks[i];
    if (t.t !== 'id') continue;
    if (KEYWORDS.has(t.v)) continue;
    const prev = toks[i - 1];
    const next = toks[i + 1];
    if (prev && prev.t === 'punct' && (prev.v === '.' || prev.v === '?.')) continue;
    if (next && next.t === 'punct' && next.v === ':') continue;
    out.push({ name: t.v, line: t.line });
  }
  return out;
}

export function undefinedIdentifiers(html) {
  const scripts = inlineScripts(html);
  if (scripts.length === 0) return { scripts: 0, found: [], declared: new Set() };
  const all = scripts.map((s) => tokenize(s.code, s.startLine));
  const declared = new Set();
  for (const toks of all) for (const name of declaredNames(toks)) declared.add(name);
  const found = [];
  const seen = new Set();
  all.forEach((toks, index) => {
    for (const ref of referencedNames(toks)) {
      if (declared.has(ref.name) || BROWSER_GLOBALS.has(ref.name)) continue;
      const key = `${ref.name}@${ref.line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ name: ref.name, script: index, line: ref.line });
    }
  });
  return { scripts: scripts.length, found, declared };
}

export function check(pagePath) {
  let html;
  try {
    html = readFileSync(pagePath, 'utf8');
  } catch (e) {
    return { rc: 3, why: `${pagePath} could not be read (${e.message}), so whether its scripts reference an identifier the page never defines was not measured` };
  }
  const res = undefinedIdentifiers(html);
  if (res.scripts === 0) return { rc: 4, why: `${pagePath} carries no inline script, so there is nothing for this check to read` };
  if (res.found.length) {
    const named = res.found.map((f) => `${f.name} (page line ${f.line}, inline script ${f.script + 1})`).join(', ');
    return { rc: 1, why: `${pagePath}: ${res.found.length} identifier(s) referenced and never defined by the page: ${named}`, found: res.found };
  }
  return { rc: 0, why: `${pagePath}: every identifier its ${res.scripts} inline script(s) reference is defined`, scripts: res.scripts };
}

const CASES_DECLARED = 9;
const SELF_TEST = process.argv.includes('--self-test') || process.argv.includes('--selftest');
if (IS_PROGRAM && SELF_TEST) {
  let cases = 0;
  const st = (ok, label) => { cases += 1; console.log((ok ? 'ok   ' : 'FAIL ') + label); if (!ok) process.exitCode = 1; };
  const run = (html) => undefinedIdentifiers(html);
  const page = (body) => `<!doctype html><html><body><script>${body}</script></body></html>`;

  /* The defect itself, in the shape it was found: a deadline identifier the generator forgot to emit, inside
     the same try/catch that would have hidden it. */
  const dead = run(page("try{ fetch('versions.json',{signal:AbortSignal.timeout(FETCH_MS)}).then(function(r){return r.json();}).catch(function(){}); }catch(e){}"));
  st(dead.found.length === 1 && dead.found[0].name === 'FETCH_MS', 'a fetch deadline the page never defines is named (FETCH_MS)');

  /* The fix's shape: the name is emitted in an earlier script, so a later script may use it. */
  const carried = run(`<script>var FETCH_MS=30000;</script><script>fetch('v',{signal:AbortSignal.timeout(FETCH_MS)});</script>`);
  st(carried.found.length === 0, 'an identifier declared by an earlier script is in scope in a later one');

  /* Declared in the same script, below its use: var hoisting means the name exists, and this check must not
     red a page for using a name before its declaration. */
  st(run(page('console.log(FETCH_MS); var FETCH_MS = 1;')).found.length === 0, 'a name declared later in the same script is not reported');

  /* A property with that name is not a reference: the page never has to declare it. */
  st(run(page("var r={}; r.FETCH_MS = 1; return r.FETCH_MS;")).found.length === 0, 'a property named like an undefined identifier is not reported');

  /* An object key is not a reference either. */
  st(run(page("var x = {FETCH_MS: 1};")).found.length === 0, 'an object key named like an undefined identifier is not reported');

  /* Comments and strings are not code. */
  st(run(page("/* FETCH_MS */ var s = 'FETCH_MS'; var t = `FETCH_MS`;")).found.length === 0, 'the name inside a comment or a string is not a reference');

  /* Parameters and function-local declarations define their names. */
  st(run(page('function f(a, b){ var c = a + b; return c; } f(1, 2);')).found.length === 0, 'parameters and local vars define their names');

  /* Browser globals are in scope before the page runs. */
  st(run(page("document.addEventListener('click', function(ev){ fetch('/x', {signal: AbortSignal.timeout(2000)}).catch(function(){}); });")).found.length === 0, 'the browser provides document, fetch and AbortSignal');

  /* A page with nothing to read is declared, not passed. */
  st(run('<html><body><p>no scripts</p></body></html>').scripts === 0, 'a page with no inline script is reported as nothing to read');

  const want = CASES_DECLARED;
  st(cases === want, `case count: ${cases} of ${want}`);
  if (process.exitCode) console.log('FAILED');
  else console.log(`page-identifiers: ${cases} cases pass`);
}

if (IS_PROGRAM && !SELF_TEST) {
  const pages = process.argv.slice(2);
  if (pages.length === 0) { console.error('usage: node tools/release/page-identifiers.mjs <page.html> [...] | --self-test'); process.exit(3); }
  let rc = 0;
  for (const p of pages) {
    const res = check(p);
    console.log(`${res.rc === 0 ? 'ok  ' : 'FAIL'} ${res.why}`);
    if (res.rc !== 0) rc = res.rc === 4 ? Math.max(rc, 4) : Math.max(rc, 1);
  }
  process.exit(rc);
}
