'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const presentation = require('../src/presentation');
const pptx = require('../src/pptx');
const executors = require('../src/executors');
const policy = require('../src/policy');
const describe = require('../src/describe');
const planner = require('../src/planner');
const { makeStep } = require('../src/steps');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-deck-')); }

test('one Arabic line becomes a title, his points, and a slide count', () => {
  const a = presentation.fromLine('اعمل عرض عن خطة المذاكرة: مراجعة الرياضيات، حل تمارين، مراجعة الإنجليزي في 3 سلايدات');
  assert.strictEqual(a.title, 'خطة المذاكرة');
  assert.deepStrictEqual(a.bullets, ['مراجعة الرياضيات', 'حل تمارين', 'مراجعة الإنجليزي']);
  assert.strictEqual(a.count, 3);

  const b = presentation.fromLine('اعملي بريزنتيشن عن خطة الشهر الجاي');
  assert.strictEqual(b.title, 'خطة الشهر الجاي');
  assert.deepStrictEqual(b.bullets, []);

  const c = presentation.fromLine('سوي عرض بريزنتيشن عن السفر');
  assert.strictEqual(c.title, 'السفر', 'the verb and the word عرض do not end up in the title');
});

test('the deck is a title slide and his points, four to a slide unless he asked for a count', () => {
  const four = presentation.slidesFor({ title: 'خطة', bullets: ['أ', 'ب', 'ج', 'د'] });
  assert.strictEqual(four.length, 2);
  assert.deepStrictEqual(four[1].bullets, ['أ', 'ب', 'ج', 'د']);

  const many = presentation.slidesFor({ title: 'خطة', bullets: ['أ', 'ب', 'ج', 'د', 'ه'] });
  assert.strictEqual(many.length, 3);
  assert.deepStrictEqual(many[1].bullets, ['أ', 'ب', 'ج', 'د']);

  const counted = presentation.slidesFor({ title: 'خطة', bullets: ['أ', 'ب', 'ج', 'د', 'ه'], count: 3 });
  assert.strictEqual(counted.length, 3, 'one title slide plus two content slides');
  assert.strictEqual(counted.filter((s) => s.kind === 'content').reduce((n, s) => n + s.bullets.length, 0), 5);

  const empty = presentation.slidesFor({ title: 'خطة', bullets: [] });
  assert.strictEqual(empty.length, 1);
  assert.strictEqual(empty[0].kind, 'title');
});

test('the file is a real pptx package, not a renamed zip of nothing', () => {
  const buf = pptx.build({ slides: [{ kind: 'title', title: 'خطة' }, { kind: 'content', title: 'الخطوات', bullets: ['أ', 'ب'] }] });
  assert.strictEqual(buf.slice(0, 2).toString(), 'PK');
  const text = buf.toString('latin1');
  assert.ok(text.indexOf('ppt/presentation.xml') !== -1);
  assert.ok(text.indexOf('ppt/slides/slide1.xml') !== -1);
  assert.ok(text.indexOf('ppt/slides/slide2.xml') !== -1);
  assert.ok(text.indexOf('ppt/slideMasters/slideMaster1.xml') !== -1);
  assert.ok(text.indexOf('ppt/theme/theme1.xml') !== -1);
  assert.throws(() => pptx.build({ slides: [] }), /at least one slide/);
});

test('Arabic slides are marked RTL and right aligned', () => {
  const xml = pptx.slideXml({ kind: 'content', title: 'الخطوات', bullets: ['نقطة'] });
  assert.match(xml, /rtl="1"/);
  assert.match(xml, /algn="r"/);
  assert.match(xml, /الخطوات/);
});

test('a run writes the deck, opens it, and says how many slides and points', async () => {
  const dir = tmp();
  const p = path.join(dir, 'خطة.pptx');
  const step = makeStep('deck_write', {
    path: p,
    brief: 'اعمل عرض عن خطة المذاكرة: مراجعة الرياضيات، حل تمارين في خطة.pptx',
    title: 'خطة المذاكرة',
    bullets: ['مراجعة الرياضيات', 'حل تمارين']
  });
  const calls = [];
  const r = await presentation.run(step, { workspace: dir, win: { apps: { open: async (x) => { calls.push(x); return { ok: true }; } } } }, {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.via, 'outline');
  assert.strictEqual(r.slides, 2);
  assert.strictEqual(r.points, 2);
  assert.strictEqual(r.opened, true);
  assert.deepStrictEqual(calls, [p]);
  assert.strictEqual(fs.readFileSync(p).slice(0, 2).toString(), 'PK');
  assert.match(r.summary_ar, /سلايدين/);
  assert.match(r.summary_ar, /نقطتين/);
});

test('a deck with no points says it is the title slide only, and does not pretend otherwise', async () => {
  const dir = tmp();
  const p = path.join(dir, 'x.pptx');
  const step = makeStep('deck_write', { path: p, brief: 'اعملي بريزنتيشن عن السفر', title: 'السفر', bullets: [] });
  const r = await presentation.run(step, { workspace: dir, win: { apps: { open: async () => ({ ok: true }) } } }, {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.slides, 1);
  assert.match(r.summary_ar, /سلايد العنوان بس/);
  assert.doesNotMatch(r.summary_ar, /نقطة/);
});

test('when it cannot open the deck it does not claim it did', async () => {
  const dir = tmp();
  const p = path.join(dir, 'y.pptx');
  const step = makeStep('deck_write', { path: p, title: 'خطة', bullets: ['أ'] });
  const r = await presentation.run(step, { workspace: dir, win: { apps: { open: async () => ({ ok: false, reason: 'no_handler' }) } } }, {});
  assert.strictEqual(r.opened, false);
  assert.doesNotMatch(r.summary_ar, /فتحته/);
  assert.match(r.summary_ar, /معرفتش أفتحه/);
});

test('a model outline is used when one is wired, and a broken one falls back', async () => {
  const dir = tmp();
  const step = makeStep('deck_write', { path: path.join(dir, 'm.pptx'), title: 'خطة', bullets: ['أ'] });
  const withModel = await presentation.run(step, {
    workspace: dir,
    win: { apps: { open: async () => ({ ok: true }) } },
    deck: async () => ({ title: 'خطة', slides: [{ kind: 'title', title: 'خطة' }, { kind: 'content', title: 'من الموديل', bullets: ['س'] }] })
  }, {});
  assert.strictEqual(withModel.via, 'model');
  assert.strictEqual(withModel.slides, 2);

  const broken = await presentation.run(makeStep('deck_write', { path: path.join(dir, 'n.pptx'), title: 'خطة', bullets: ['أ'] }), {
    workspace: dir,
    win: { apps: { open: async () => ({ ok: true }) } },
    deck: async () => { throw new Error('model down'); }
  }, {});
  assert.strictEqual(broken.ok, true);
  assert.strictEqual(broken.via, 'outline');
});

test('a deck step only writes a .pptx, inside a folder that exists', () => {
  const dir = tmp();
  assert.strictEqual(presentation.validate({ path: path.join(dir, 'a.pptx') }, dir).ok, true);
  assert.strictEqual(presentation.validate({ path: path.join(dir, 'a.docx') }, dir).reason, 'bad_extension');
  assert.strictEqual(presentation.validate({ path: path.join(dir, 'no', 'a.pptx') }, dir).reason, 'folder_not_found');
  assert.strictEqual(presentation.validate({ path: 'b.pptx' }, dir).path, path.join(dir, 'b.pptx'));
  assert.strictEqual(presentation.validate({ path: null }, dir).reason, 'no_path');
});

test('policy and the card treat a new deck as small and an overwrite as a yes', () => {
  const dir = tmp();
  const fresh = makeStep('deck_write', { path: path.join(dir, 'new.pptx'), title: 'خطة', bullets: ['أ'] });
  assert.strictEqual(policy.classify(fresh, { workspace: dir }), 'low');
  const existing = path.join(dir, 'old.pptx');
  fs.writeFileSync(existing, 'x');
  assert.strictEqual(policy.classify(makeStep('deck_write', { path: existing }), { workspace: dir }), 'durable');
  assert.strictEqual(policy.scopeOf(fresh).kind, 'deck_write');

  const card = describe.consequence(fresh);
  assert.match(card.title_ar, /أعمل new\.pptx/);
  assert.match(card.lines_ar.join(' '), /خطة/);
  assert.match(card.lines_ar.join(' '), /نقطة واحدة/);
  assert.strictEqual(card.irreversible, false);

  const empty = describe.consequence(makeStep('deck_write', { path: path.join(dir, 'e.pptx'), title: 'س', bullets: [] }));
  assert.match(empty.lines_ar.join(' '), /سلايد العنوان بس/);
});

test('one Arabic line plans the deck, and a line with no file name asks for it', () => {
  const plan = planner.planFromRules('اعمل عرض عن خطة الشهر: مذاكرة، جيم في خطة.pptx', {});
  assert.strictEqual(plan.steps[0].kind, 'deck_write');
  assert.strictEqual(plan.steps[0].path, 'خطة.pptx');
  assert.strictEqual(plan.steps[0].title, 'خطة الشهر');
  assert.deepStrictEqual(plan.steps[0].bullets, ['مذاكرة', 'جيم']);
  assert.deepStrictEqual(plan.needs, []);

  const noFile = planner.planFromRules('اعملي بريزنتيشن عن السفر', {});
  assert.deepStrictEqual(noFile.needs, ['file']);

  // "عرض" on its own is not enough to hijack another plan
  assert.notStrictEqual(planner.planFromRules('شوف الشاشة', {}).steps[0].kind, 'deck_write');
});

test('the executor hands back the deck it wrote', async () => {
  const dir = tmp();
  const p = path.join(dir, 'r.pptx');
  const step = makeStep('deck_write', { path: p, title: 'خطة', bullets: ['أ', 'ب'] });
  const r = await executors.run(step, { workspace: dir, win: { apps: { open: async () => ({ ok: true }) } } }, {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.data.slides, 2);
  assert.strictEqual(r.data.points, 2);
  assert.ok(fs.existsSync(p));
});
