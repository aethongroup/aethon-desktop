/* The notebook panel: load a person's own files, ask them questions, and get study material - with the
 * passage behind every line.
 *
 * The grounding lives in notebook/*.mjs and is proved there (19 cases, two real documents). This file is
 * the page: it reads the files, calls the model, and draws what survived the citation check. It draws
 * nothing the check rejected - the refusal is shown as a refusal, in the person's language, because a
 * confident answer with no source behind it is the failure this feature exists to prevent.
 *
 * The model call is injected (window.__lucidNotebookModel when set, which is how the tests drive it) and
 * otherwise goes to /api/chat, the same route the chat uses.
 */
import { emptyCorpus, addDocument } from './notebook/corpus.mjs';
import { ask, study } from './notebook/answer.mjs';

const T = {
  en: {
    open: 'Notebook', title: 'Notebook', close: 'Close',
    add: 'Add files', empty: 'No files yet. Add a lecture, a chapter or your notes.',
    ask: 'Ask about your files', placeholder: 'Ask something your files can answer…',
    summary: 'Summary', review: 'Review sheet', questions: 'Questions', notes: 'Notes',
    refuse: 'That is not in your files.', unsupported: 'Nothing in your files supports an answer to that.',
    unparseable: 'The answer could not be read, so it is not shown.', unavailable: 'The model did not answer. Try again.',
    from: 'from', dropNote: 'lines dropped: no passage behind them',
    working: 'Reading your files…', thinking: 'Looking through your files…', added: 'Added', chars: 'characters',
    dropOne: '1 line dropped: no passage behind it',
  },
  ar: {
    open: 'المفكرة', title: 'المفكرة', close: 'إغلاق',
    add: 'أضف ملفات', empty: 'لا ملفات بعد. أضف محاضرة أو فصلًا أو مذكراتك.',
    ask: 'اسأل عن ملفاتك', placeholder: 'اسأل سؤالًا تستطيع ملفاتك الإجابة عنه…',
    summary: 'ملخّص', review: 'ورقة مراجعة', questions: 'أسئلة', notes: 'مذكرات',
    refuse: 'هذا غير موجود في ملفاتك.', unsupported: 'لا يوجد في ملفاتك ما يسند إجابة عن ذلك.',
    unparseable: 'لم تُقرأ الإجابة، لذلك لا تُعرض.', unavailable: 'لم يجب النموذج. جرّب مرة أخرى.',
    from: 'من', dropNote: 'أسطر أُسقطت: لا مقطع وراءها',
    working: 'أقرأ ملفاتك…', thinking: 'أبحث في ملفاتك…', added: 'أُضيف', chars: 'حرفًا',
    dropOne: 'سطر واحد أُسقط: لا مقطع وراءه',
  },
};

function lang() {
  try { return (JSON.parse(localStorage.getItem('lucid.v1') || '{}').lang || 'en').slice(0, 2) === 'ar' ? 'ar' : 'en'; } catch { return 'en'; }
}
function tr(k) { const l = lang(); return (T[l] && T[l][k]) || T.en[k] || k; }

const TEXTY = /\.(txt|md|markdown|csv|json|html?|js|ts|css|srt|vtt)$/i;

/* The real model: the app's own chat route, which already knows how to pick a provider and how to say
 * when none answered. It streams OpenAI-style SSE, so the text is the concatenation of the deltas. */
async function chatModel(messages) {
  const base = (window.__lucidApiBase || '');
  const res = await fetch(base + '/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages, stream: true }),
  });
  if (!res.ok || !res.body) throw new Error('chat ' + res.status);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const j = JSON.parse(payload);
        const d = j && j.choices && j.choices[0] && (j.choices[0].delta || j.choices[0].message);
        if (d && typeof d.content === 'string') out += d.content;
        else if (j && typeof j.text === 'string') out += j.text;
      } catch { /* a partial frame is not an answer */ }
    }
  }
  return out;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

export function mountNotebook(opts) {
  const model = (opts && opts.model) || window.__lucidNotebookModel || chatModel;
  let corpus = emptyCorpus();

  const btn = el('button', 'icon-btn nb-open', '');
  btn.type = 'button';
  btn.title = tr('open');
  btn.setAttribute('aria-label', tr('open'));
  btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 016.5 3H19v18H6.5A2.5 2.5 0 004 18.5z"/><path d="M8 7h7M8 11h7"/></svg>';
  const composer = document.querySelector('.composer');
  const attach = document.getElementById('attachBtn');
  if (composer && attach && attach.parentNode) attach.parentNode.insertBefore(btn, attach.nextSibling);
  else if (composer) composer.appendChild(btn);

  const panel = el('div', 'nb-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.hidden = true;
  panel.innerHTML = `
    <div class="nb-head"><b class="nb-title"></b><button class="nb-x" type="button" aria-label=""></button></div>
    <div class="nb-docs"></div>
    <label class="nb-add"><input type="file" multiple accept=".txt,.md,.markdown,.csv,.json,.html,.htm,.srt,.vtt"><span class="nb-addlabel"></span></label>
    <div class="nb-askrow"><input class="nb-q" type="text" autocomplete="off"><button class="nb-ask" type="button"></button></div>
    <div class="nb-tasks"></div>
    <div class="nb-out" aria-live="polite"></div>
    <div class="nb-status"></div>`;
  document.body.appendChild(panel);
  panel.querySelector('.nb-title').textContent = tr('title');
  panel.querySelector('.nb-x').textContent = '×';
  panel.querySelector('.nb-addlabel').textContent = tr('add');
  panel.querySelector('.nb-q').placeholder = tr('placeholder');
  panel.querySelector('.nb-ask').textContent = tr('ask');
  const tasks = panel.querySelector('.nb-tasks');
  for (const [task, key] of [['summary', 'summary'], ['review', 'review'], ['questions', 'questions'], ['notes', 'notes']]) {
    const b = el('button', 'nb-task', tr(key));
    b.type = 'button';
    b.dataset.task = task;
    tasks.appendChild(b);
  }

  const status = (s) => { panel.querySelector('.nb-status').textContent = s || ''; };
  const out = panel.querySelector('.nb-out');
  const docs = panel.querySelector('.nb-docs');

  function drawDocs() {
    docs.innerHTML = '';
    if (!corpus.docs.length) { docs.appendChild(el('div', 'nb-empty', tr('empty'))); return; }
    for (const d of corpus.docs) {
      const row = el('div', 'nb-doc');
      row.appendChild(el('span', 'nb-docname', d.name));
      row.appendChild(el('span', 'nb-docmeta', d.chars + ' ' + tr('chars')));
      docs.appendChild(row);
    }
  }

  function drawCitations(cites) {
    const wrap = el('div', 'nb-cites');
    for (const c of cites) {
      const card = el('div', 'nb-cite');
      card.appendChild(el('div', 'nb-citedoc', tr('from') + ' · ' + c.doc));
      card.appendChild(el('div', 'nb-citetext', '“' + c.text + '”'));
      wrap.appendChild(card);
    }
    return wrap;
  }

  function drawAnswer(res) {
    out.innerHTML = '';
    if (res.refused) {
      const why = res.reason === 'not-in-files' ? tr('refuse')
        : res.reason === 'unparseable' ? tr('unparseable')
        : res.reason === 'model-unavailable' ? tr('unavailable')
        : tr('unsupported');
      out.appendChild(el('div', 'nb-refusal', why));
      return;
    }
    for (const s of res.sentences || []) {
      const p = el('div', 'nb-answer');
      p.appendChild(el('div', 'nb-sentence', s.text));
      if (s.citations && s.citations.length) p.appendChild(drawCitations(s.citations));
      out.appendChild(p);
    }
    if (res.dropped && res.dropped.length) out.appendChild(el('div', 'nb-dropped', res.dropped.length === 1 ? tr('dropOne') : res.dropped.length + ' ' + tr('dropNote')));
  }

  function drawStudy(res) {
    out.innerHTML = '';
    if (res.refused) {
      out.appendChild(el('div', 'nb-refusal', res.reason === 'not-in-files' ? tr('refuse') : tr('unsupported')));
      return;
    }
    for (const item of res.items || []) {
      if (item.points) {
        const sec = el('div', 'nb-section');
        sec.appendChild(el('h4', 'nb-heading', item.heading || ''));
        for (const pt of item.points) {
          const row = el('div', 'nb-point');
          row.appendChild(el('div', 'nb-sentence', pt.text));
          row.appendChild(drawCitations(pt.citations));
          sec.appendChild(row);
        }
        out.appendChild(sec);
      } else {
        const row = el('div', 'nb-point');
        row.appendChild(el('div', 'nb-sentence', item.text));
        row.appendChild(drawCitations(item.citations));
        out.appendChild(row);
      }
    }
    if (res.dropped && res.dropped.length) out.appendChild(el('div', 'nb-dropped', res.dropped.length === 1 ? tr('dropOne') : res.dropped.length + ' ' + tr('dropNote')));
  }

  async function addFiles(files) {
    const list = [...(files || [])];
    if (!list.length) return;
    status(tr('working'));
    for (const f of list) {
      if (!TEXTY.test(f.name)) continue;
      const text = await f.text();
      corpus = addDocument(corpus, { id: f.name + ':' + text.length, name: f.name, text });
    }
    drawDocs();
    status(corpus.passages.length ? corpus.passages.length + ' passages' : '');
  }

  async function askIt(asked) {
    /* The question can be passed in - the tests and a proof ask without typing, and the button asks with
     * what is in the field. Reading only the field meant a programmatic ask returned undefined and drew
     * nothing, which is how the first harness screenshot came back with an empty panel. */
    const q = String(asked != null ? asked : panel.querySelector('.nb-q').value).trim();
    if (!q || !corpus.passages.length) return;
    status(tr('thinking'));
    const res = await ask(corpus, q, model, { lang: lang() });
    status('');
    drawAnswer(res);
    /* The panel is a bottom sheet: an answer drawn below the fold is an answer the person has to hunt for. */
    try { out.scrollIntoView({ block: 'nearest' }); panel.scrollTop = panel.scrollHeight; } catch (e) {}
    return res;
  }

  async function studyIt(task) {
    if (!corpus.passages.length) return;
    status(tr('thinking'));
    const res = await study(corpus, task, model, { lang: lang() });
    status('');
    drawStudy(res);
    try { out.scrollIntoView({ block: 'nearest' }); panel.scrollTop = panel.scrollHeight; } catch (e) {}
    return res;
  }

  btn.addEventListener('click', () => { panel.hidden = !panel.hidden; });
  panel.querySelector('.nb-x').addEventListener('click', () => { panel.hidden = true; });
  panel.querySelector('input[type=file]').addEventListener('change', (e) => addFiles(e.target.files));
  panel.querySelector('.nb-ask').addEventListener('click', askIt);
  panel.querySelector('.nb-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') askIt(); });
  tasks.addEventListener('click', (e) => { const b = e.target.closest('.nb-task'); if (b) studyIt(b.dataset.task); });

  drawDocs();

  /* The hook the tests and a proof use: seed a document, ask, read the DOM. Nothing here clicks anything
   * a person would not - it is the same functions the buttons call. */
  const api = {
    open() { panel.hidden = false; return api; },
    addText(name, text) { corpus = addDocument(corpus, { id: name + ':' + String(text).length, name, text }); drawDocs(); return api; },
    ask: askIt,
    study: studyIt,
    corpus: () => corpus,
    panel,
  };
  window.__lucidNotebook = api;
  return api;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && !window.__lucidNotebookMounted) {
  window.__lucidNotebookMounted = true;
  const go = () => { try { mountNotebook(); } catch (e) { console.warn('[notebook] mount failed', e); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
}
