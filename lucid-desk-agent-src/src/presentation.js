'use strict';
// A presentation from one Arabic line. The deck is built from what he said: his
// words become the title and the bullets, chunked across slides. With a model
// wired in, the model's outline is used and the card says so. Nothing is
// invented, and a deck with no points is reported as exactly that.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const pptx = require('./pptx');
const { countAr } = require('./describe');

const BULLETS_PER_SLIDE = 4;
const MAX_SLIDES = 20;

function resolvePath(p, workspace) {
  if (!p) return p;
  const isAbs = path.isAbsolute(p) || /^[a-z]:[\\/]/i.test(p);
  if (isAbs) return p;
  return path.join(workspace || process.cwd(), p);
}

function validate(step, workspace) {
  const s = step || {};
  const p = resolvePath(s.path, workspace);
  if (!p) return { ok: false, reason: 'no_path', hint_ar: 'محتاج أعرف اسم ملف العرض.' };
  if (path.extname(p).toLowerCase() !== '.pptx') {
    return { ok: false, reason: 'bad_extension', hint_ar: 'العرض لازم يكون بصيغة pptx: ' + path.basename(p), path: p };
  }
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) return { ok: false, reason: 'folder_not_found', hint_ar: 'المجلد مش موجود: ' + dir, path: p };
  return { ok: true, path: p, exists: fs.existsSync(p) };
}

// What he actually said, taken apart: a topic, the points after a colon, and a
// slide count if he named one.
function fromLine(text) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  const countMatch = raw.match(/(\d+)\s*(?:سلايد|سلايدات|شريحة|شرائح|slides?)/i);
  const count = countMatch ? Number(countMatch[1]) : null;

  let topic = '';
  // No bare "ل" here: it matches the "ل" inside "اعمل" and swallows the verb.
  const about = raw.match(/(?:عن|حول|بخصوص|بشأن)\s+(.+)$/);
  if (about) topic = about[1];
  else topic = raw;

  // Drop the verb and the file name from the topic.
  topic = topic
    .replace(/["\u00ab\u201c][^"\u00bb\u201d]{1,120}["\u00bb\u201d]/g, ' ')
    .replace(/[\p{L}\p{N}_\-()]+\.pptx/giu, ' ')
    .replace(/^(?:اعمل|أعمل|اعملي|سوي|جهز|حضر|هات)\s+/u, '')
    .replace(/^(?:عرض|بريزنتيشن|presentation|deck|سلايدات)\s+/iu, '')
    .replace(/^عن\s+/u, '')
    .replace(/\s*(?:في|على)\s*\d+\s*(?:سلايد|سلايدات|شريحة|شرائح|slides?).*$/iu, '')
    .replace(/\s+/g, ' ')
    .trim();

  let bullets = [];
  const colon = topic.indexOf(':');
  if (colon !== -1) {
    const points = topic.slice(colon + 1);
    topic = topic.slice(0, colon).trim();
    bullets = points
      .replace(/\s*(?:في|على)\s*\d+\s*(?:سلايد|سلايدات|شريحة|شرائح|slides?).*$/iu, '')
      .split(/[،,\n]|\s+و\s+/)
      .map((b) => b.replace(/^[-•*]\s*/, '').replace(/\s+(?:في|على|مع|من)\s*$/u, '').trim())
      .filter((b) => b.length >= 2);
  }
  topic = topic.replace(/[،,:]\s*$/, '').trim();
  if (!topic) topic = 'عرض';
  return { title: topic, bullets, count };
}

function slidesFor(plan) {
  const p = plan || {};
  const title = String(p.title || 'عرض');
  const bullets = (p.bullets || []).map((b) => String(b)).filter(Boolean);
  const slides = [{ kind: 'title', title, subtitle: p.subtitle || '' }];
  if (!bullets.length) return slides;

  let chunks = [];
  for (let i = 0; i < bullets.length; i += BULLETS_PER_SLIDE) {
    chunks.push(bullets.slice(i, i + BULLETS_PER_SLIDE));
  }
  // If he asked for a slide count, spread the points over that many slides
  // instead of filling four to a page.
  if (p.count && p.count > 1 && p.count <= MAX_SLIDES) {
    const contentSlides = Math.min(p.count - 1, bullets.length);
    chunks = [];
    const per = Math.ceil(bullets.length / contentSlides);
    for (let i = 0; i < bullets.length; i += per) chunks.push(bullets.slice(i, i + per));
  }
  const total = Math.min(chunks.length, MAX_SLIDES);
  for (let i = 0; i < total; i++) {
    slides.push({
      kind: 'content',
      title: total === 1 ? title : title + ' (' + (i + 1) + ')',
      bullets: chunks[i]
    });
  }
  return slides;
}

async function run(step, deps, ctx) {
  const d = deps || {};
  const c = ctx || {};
  const v = validate(step, d.workspace);
  if (!v.ok) return v;

  let plan;
  let via = 'outline';
  if (Array.isArray(step.slides) && step.slides.length) {
    plan = { title: step.title || (step.slides[0] && step.slides[0].title) || 'عرض', bullets: [], slides: step.slides };
  } else {
    plan = fromLine(step.brief || '');
    if (step.title) plan.title = String(step.title);
    if (Array.isArray(step.bullets) && step.bullets.length) plan.bullets = step.bullets.map((b) => String(b));
    if (step.count) plan.count = step.count;
    if (typeof d.deck === 'function' && (step.brief || plan.bullets.length)) {
      try {
        const made = await d.deck(step.brief || '', { title: plan.title, bullets: plan.bullets, count: plan.count });
        if (made && Array.isArray(made.slides) && made.slides.length) {
          plan = { title: made.title || plan.title, bullets: plan.bullets, count: plan.count, slides: made.slides };
          via = 'model';
        }
      } catch (e) {
        via = 'outline';
      }
    }
  }

  const slides = plan.slides || slidesFor(plan);
  if (!slides.length) return { ok: false, reason: 'empty_deck', hint_ar: 'مفيش سلايدات أعملها.' };
  let buf;
  try {
    buf = pptx.build({ slides: slides.slice(0, MAX_SLIDES) });
  } catch (e) {
    return { ok: false, reason: 'build_failed', hint_ar: 'مش عرفت أبني ملف العرض.', detail: String(e && e.message) };
  }
  try {
    await fsp.writeFile(v.path, buf);
  } catch (e) {
    return { ok: false, reason: 'write_failed', hint_ar: 'مش عارف أكتب الملف: ' + path.basename(v.path), path: v.path, detail: String(e && e.message) };
  }

  const opened = await openIt(v.path, d, c);
  const contentSlides = slides.filter((s) => s.kind !== 'title').length;
  const points = slides.reduce((n, s) => n + (s.bullets ? s.bullets.length : 0), 0);
  let summary;
  if (!contentSlides) {
    summary = 'عملت ' + path.basename(v.path) + ' بسلايد العنوان بس، لأنك ما قلتش لي نقط أحطها. ابعتلي النقط وأنا أضيفها.';
  } else {
    summary = 'عملت ' + path.basename(v.path) + ' فيه ' +
      countAr(slides.length, 'سلايد واحد', 'سلايدين', 'سلايدات', 'سلايد') + ' و ' +
      countAr(points, 'نقطة واحدة', 'نقطتين', 'نقاط', 'نقطة') + ' من كلامك' +
      (opened.ok ? ' وفتحته.' : '. معرفتش أفتحه، بس الملف اتحفظ.');
  }
  return {
    ok: true,
    via,
    path: v.path,
    slides: slides.length,
    points,
    bytes: buf.length,
    opened: opened.ok,
    open_reason: opened.reason || null,
    overwritten: v.exists,
    summary_ar: summary
  };
}

async function openIt(p, deps, ctx) {
  const apps = deps.win && deps.win.apps;
  if (!apps || typeof apps.open !== 'function') return { ok: false, reason: 'no_apps_bridge' };
  try {
    const r = await apps.open(p, { signal: ctx.signal });
    return r && r.ok ? { ok: true } : { ok: false, reason: (r && r.reason) || 'open_failed' };
  } catch (e) {
    return { ok: false, reason: 'open_failed' };
  }
}

module.exports = { run, validate, fromLine, slidesFor, resolvePath, BULLETS_PER_SLIDE };
