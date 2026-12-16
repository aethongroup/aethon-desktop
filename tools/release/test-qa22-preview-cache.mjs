#!/usr/bin/env node
/* QA-22 in the web tree: the composed-frame cache in the preview, tested without a browser.
   The source under test is the real block and the real drawPreview() from prism/desk-src/app/index.html;
   renderFrame is stubbed because what is being tested is which frames the preview asks to compose and what
   it keeps, not what the pixels look like. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html = fs.readFileSync(new URL('../../prism/desk-src/app/index.html', import.meta.url), 'utf8');
const start = html.indexOf('/* ---------- QA-21/QA-22:');
const end = html.indexOf('function drawSelectionBox(){');
assert.ok(start > 0 && end > start, 'the QA-22 block and drawPreview are in the app');
const source = html.slice(start, end);

const checks = [];
const check = (name, fn) => { try { fn(); checks.push([name, true]); } catch (e) { checks.push([name, false, e]); } };

function harness() {
  const log = { renders: 0, canvases: 0, blits: 0 };
  const ctx = () => ({ setTransform() {}, drawImage() { log.blits++; }, save() {}, restore() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, strokeRect() {}, fillRect() {}, arc() {}, measureText: () => ({ width: 10 }) });
  const document = { createElement() { log.canvases++; return { width: 0, height: 0, getContext: () => ctx() }; } };
  const pv = { width: 0, height: 0 };
  const context = {
    document, pv, pctx: ctx(), Math, JSON, Map, WeakSet, console,
    S: null, renderFrame() { log.renders++; },
    $: () => ({ textContent: '' }), fmtT: (t) => t.toFixed(2), projectEnd: () => 100,
    positionPlayhead() {}, drawSelectionBox() {},
  };
  vm.createContext(context);
  vm.runInContext(source + '\nthis.__api={previewStats,previewCache,previewMemoryReport,previewCacheClear,previewInvalidate,drawPreview,PREVIEW_CACHE_FRAMES,PREVIEW_CACHE_MAX_BYTES,PREVIEW_SPARES_MAX};', context);
  context.log = log;
  for (const k of Object.keys(context.__api)) Object.defineProperty(context, k, { value: context.__api[k], enumerable: true, configurable: true });
  return context;
}
const clip = (id, over) => Object.assign({ id, kind: 'image', start: 0, dur: 100, in: 0, mediaId: null,
  props: { x: .5, y: .5, scale: 1, rot: 0, opacity: 1 }, kf: { x: [], y: [], scale: [], rot: [], opacity: [], volume: [] },
  fx: { brightness: 100 }, fadeIn: 0, fadeOut: 0, volume: 1, blend: 'normal', fit: 'fit', crop: { x: 0, y: 0, w: 1, h: 1 } }, over);
const project = (over) => Object.assign({ W: 640, H: 360, bg: '#000', grid: false, t: 0, playing: false,
  media: {}, tracks: [{ id: 'a', clips: [clip('a')] }, { id: 'b', clips: [clip('b')] }] }, over);

check('A an identical request costs no compose at all', () => {
  const c = harness(); c.S = project({});
  c.S.t = 5; c.drawPreview();
  const renders = c.log.renders;
  c.drawPreview(); c.drawPreview();
  assert.equal(c.log.renders, renders, 'no recompose for an identical request');
  assert.equal(c.previewStats.skips, 2);
});
check('B a frame composed earlier is reused instead of composed again', () => {
  const c = harness(); c.S = project({});
  for (const t of [5, 6, 7, 8]) { c.S.t = t; c.drawPreview(); }
  const renders = c.log.renders;
  c.S.t = 5; c.drawPreview();
  assert.equal(c.log.renders, renders, 'the return visit did not compose');
  assert.ok(c.previewStats.cacheHits + c.previewStats.baseHits >= 1, 'it came out of the cache');
});
check('C the cache is bounded by entries and bytes', () => {
  const c = harness(); c.S = project({});
  for (let t = 1; t <= 10; t++) { c.S.t = t; c.drawPreview(); }
  const r = c.previewMemoryReport();
  assert.equal(c.previewCache.size, c.PREVIEW_CACHE_FRAMES);
  assert.ok(r.cacheBytes <= c.PREVIEW_CACHE_MAX_BYTES);
  assert.equal(r.cacheBytes, c.previewCache.size * r.frameBytes);
  assert.ok(r.evictions >= 10 - c.PREVIEW_CACHE_FRAMES, 'older frames were evicted');
});
check('D a frame larger than half the ceiling is not kept', () => {
  const c = harness();
  c.S = project({ W: 4096, H: 2160 });
  c.S.t = 1; c.drawPreview();
  const r = c.previewMemoryReport();
  assert.equal(c.previewCache.size, 0, 'nothing cached');
  assert.equal(r.cacheBytes, 0);
  assert.equal(c.log.renders, 1, 'it still painted');
  assert.equal(c.log.canvases, 0, 'and no second canvas was allocated for a frame it cannot keep');
});
check('E playback does not fill the cache', () => {
  const c = harness(); c.S = project({ playing: true });
  for (let t = 1; t <= 12; t++) { c.S.t = t; c.drawPreview(); }
  assert.equal(c.previewCache.size, 0);
  assert.equal(c.log.renders, 12, 'every frame was still composed');
});
check('F invalidating the preview releases the cache', () => {
  const c = harness(); c.S = project({});
  for (let t = 1; t <= 3; t++) { c.S.t = t; c.drawPreview(); }
  assert.ok(c.previewCache.size > 0);
  c.previewInvalidate();
  assert.equal(c.previewCache.size, 0);
  assert.equal(c.previewMemoryReport().cacheBytes, 0);
  assert.equal(c.previewMemoryReport().releases, 1);
});
check('G the memory report describes what is held', () => {
  const c = harness(); c.S = project({});
  c.S.t = 1; c.drawPreview();
  const r = c.previewMemoryReport();
  assert.equal(r.frameBytes, 640 * 360 * 4);
  assert.equal(r.entries, 1);
  assert.equal(r.maxFrames, c.PREVIEW_CACHE_FRAMES);
  assert.equal(r.ceilingBytes, c.PREVIEW_CACHE_MAX_BYTES);
});
check('H a changed clip is a different frame, not a cache hit', () => {
  const c = harness(); c.S = project({});
  c.S.t = 5; c.drawPreview();
  const renders = c.log.renders;
  c.S.tracks[0].clips[0].props.scale = 1.4;
  c.drawPreview();
  assert.equal(c.log.renders, renders + 1, 'the edit composed again');
});
check('I a clip that cannot be serialised disables the cache for that draw instead of breaking the preview', () => {
  const c = harness(); c.S = project({});
  const loop = clip('loop'); loop.self = loop;
  c.S.tracks[0].clips = [loop];
  c.S.t = 1; c.drawPreview();
  assert.equal(c.log.renders, 1, 'it still painted');
  assert.equal(c.previewCache.size, 0, 'and kept nothing it could not key');
});

const failed = checks.filter(([, ok]) => !ok);
for (const [name, ok, err] of checks) console.log(`${ok ? 'PASS' : 'FAIL'} ${name}` + (ok ? '' : ': ' + (err && err.message)));
if (failed.length) process.exit(1);
console.log(`QA-22 in the web tree: ${checks.length} checks passed (skip, cache reuse, ceilings, oversize, playback, invalidate, report, edit invalidation, unserialisable clip)`);
