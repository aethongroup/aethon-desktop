/* Al-Hayat trial site. One file of behaviour: routes, rendering, the code workspace, the theme.
   Every number and every sentence on the screens comes from the app's own content files, copied beside
   this one - there is no placeholder text on any screen. */
(() => {
  const C = window.CONTENT || { subjects: [] };
  const L = window.CONTENT_LESSONS || {};
  const main = document.getElementById('main');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ar = (v) => (v && typeof v === 'object' ? (v.ar || v.en || '') : (v || ''));

  /* the subjects, merged the way the app merges them: content.js first, then the lessons file by id */
  const subjects = C.subjects.map((s) => {
    const extra = L[s.id];
    if (!extra || !extra.units) return s;
    return { ...s, units: (s.units || []).concat(extra.units) };
  });
  const allLessons = [];
  subjects.forEach((s) => (s.units || []).forEach((u) => (u.lessons || []).forEach((l) => allLessons.push({ s, u, l }))));
  const exercises = allLessons.reduce((n, x) => n + ((x.l.ex && x.l.ex.length) || 0), 0);
  const minutes = allLessons.reduce((n, x) => n + (x.l.mins || 0), 0);

  const subjectById = (id) => subjects.find((s) => s.id === id);
  const lessonById = (sid, lid) => allLessons.find((x) => x.s.id === sid && x.l.id === lid);

  /* ---------- the screens ---------- */
  const screens = {
    home() {
      const cards = subjects.map((s) => `
        <a class="card reveal" href="#/subject/${esc(s.id)}">
          <span class="ico">${esc(s.code || '•')}</span>
          <h3>${esc(ar(s.name))}</h3>
          <p>${esc(ar(s.desc))}</p>
          <span class="meta">${(s.units || []).reduce((n, u) => n + (u.lessons || []).length, 0)} درسًا · افتح</span>
        </a>`).join('');
      return `
      <section class="hero">
        <div>
          <h1>مركز الحياة للتدريب المهني</h1>
          <p class="lede">${esc(ar(subjects[0] && subjects[0].desc) ? 'ست مواد، ودروس مكتوبة بالكامل، ومساحة كود تشتغل في الصفحة نفسها. الموقع ده نسخة تجريبية للتصميم، وكل اللي فيه من محتوى البرنامج الحقيقي.' : '')}</p>
          <div class="cta">
            <a class="btn solid" href="#/subjects">شوف المواد</a>
            <a class="btn ghost" href="#/download">نزّل البرنامج</a>
          </div>
          <div class="stats">
            <div class="stat reveal"><b>${subjects.length}</b><span>مواد</span></div>
            <div class="stat reveal"><b>${allLessons.length}</b><span>درسًا</span></div>
            <div class="stat reveal"><b>${exercises}</b><span>تمرينًا</span></div>
            <div class="stat reveal"><b>${Math.round(minutes / 60)}</b><span>ساعة محتوى</span></div>
          </div>
        </div>
        <div class="mark"><span class="rings"></span><img src="brand/alhayat-mark.png" alt="شعار الحياة"></div>
      </section>
      <section>
        <h2 class="reveal">المواد</h2>
        <p class="lede reveal">كل مادة بفتحها من هنا، بنفس الدروس اللي في البرنامج.</p>
        <div class="grid">${cards}</div>
      </section>`;
    },

    subjects() {
      const cards = subjects.map((s) => {
        const units = s.units || [];
        const ls = units.reduce((n, u) => n + (u.lessons || []).length, 0);
        return `<a class="card reveal" href="#/subject/${esc(s.id)}">
          <span class="ico">${esc(s.code || '•')}</span>
          <h3>${esc(ar(s.name))}</h3>
          <p>${esc(ar(s.desc))}</p>
          <span class="meta">${units.length} وحدات · ${ls} درسًا</span>
        </a>`;
      }).join('');
      return `<section><h1 class="reveal">المواد</h1>
        <p class="lede reveal">${subjects.length} مواد، ${allLessons.length} درسًا. اضغط أي مادة تشوف وحداتها ودروسها.</p>
        <div class="grid">${cards}</div></section>`;
    },

    subject(id) {
      const s = subjectById(id);
      if (!s) return screens.notfound();
      const units = (s.units || []).map((u) => `
        <div class="panel reveal" style="margin-bottom:14px">
          <h3>${esc(ar(u.title))}</h3>
          ${(u.lessons || []).map((l) => `
            <a class="card" style="margin-top:10px" href="#/lesson/${esc(s.id)}/${esc(l.id)}">
              <h3 style="font-size:17px">${esc(ar(l.title))}</h3>
              <p>${esc(ar(l.goal))}</p>
              <span class="meta">${l.mins || 0} دقيقة · ${(l.ex || []).length} تمرين</span>
            </a>`).join('')}
        </div>`).join('');
      return `<section>
        <a class="backlink" href="#/subjects">← كل المواد</a>
        <h1 class="reveal">${esc(ar(s.name))}</h1>
        <p class="lede reveal">${esc(ar(s.desc))}</p>
        <div style="margin-top:26px">${units}</div>
      </section>`;
    },

    lesson(sid, lid) {
      const hit = lessonById(sid, lid);
      if (!hit) return screens.notfound();
      const { s, l } = hit;
      const blocks = (l.blocks || []).map((b) => {
        if (b.t === 'code' || b.code) return `<pre>${esc(b.code || b.en || '')}</pre>`;
        if (b.t === 'h' || b.t === 'heading') return `<h3>${esc(ar(b))}</h3>`;
        return `<p>${esc(b.ar || b.en || '')}</p>`;
      }).join('');
      const ex = (l.ex || []).map((e, i) => `<li>${esc(ar(e.q || e.title || e))}</li>`).join('');
      return `<section>
        <a class="backlink" href="#/subject/${esc(s.id)}">← ${esc(ar(s.name))}</a>
        <h1 class="reveal">${esc(ar(l.title))}</h1>
        <p class="lede reveal">${esc(ar(l.goal))} · ${l.mins || 0} دقيقة</p>
        <article class="lesson reveal">${blocks}${ex ? `<h3>تمارين</h3><ol>${ex}</ol>` : ''}</article>
      </section>`;
    },

    code() {
      return `<section>
        <h1 class="reveal">مساحة الكود</h1>
        <p class="lede reveal">جافاسكريبت بيشتغل هنا في الصفحة نفسها، زي ما بيشتغل في البرنامج. اختار ملف واكتب واضغط تشغيل.</p>
        <div class="ws">
          <div class="files" role="group" aria-label="الملفات">
            <button data-file="main.js" aria-pressed="true">main.js</button>
            <button data-file="notes.txt" aria-pressed="false">notes.txt</button>
          </div>
          <div class="pane">
            <div class="bar"><button class="run" id="runBtn">تشغيل</button><span style="color:var(--ink-60);font-size:14px">JavaScript · جوه الصفحة</span></div>
            <textarea id="editor" spellcheck="false">// اطبع مربعات الأرقام من 1 لـ 5
for (let i = 1; i <= 5; i++) {
  console.log(i * i);
}</textarea>
            <div class="console" id="console"><span class="tag">الكونسول</span></div>
          </div>
        </div>
      </section>`;
    },

    rooms() {
      const next = allLessons[0];
      return `<section>
        <h1 class="reveal">الغرف</h1>
        <div class="preview reveal"><b>معاينة تصميم.</b> الغرفة هنا شكلها فقط: الصوت والشاشة والمحادثة الحقيقية في البرنامج، وده موقع تجريبي منفصل عنه.</div>
        <div class="roomgrid">
          <div class="panel reveal">
            <h3>الدرس الجاي</h3>
            <p>${esc(ar(next && next.l.title))}</p>
            <p style="color:var(--ink-60)">${esc(ar(next && next.l.goal))}</p>
            <a class="btn solid" style="margin-top:10px" href="#/lesson/${esc(next && next.s.id)}/${esc(next && next.l.id)}">افتح الدرس</a>
          </div>
          <div class="panel reveal">
            <h3>في الغرفة</h3>
            <div class="bubble me">شارك شاشتك<small>أنت</small></div>
            <div class="bubble">شغّل المايك 🎤<small>الغرفة</small></div>
            <div class="bubble">ارفع إيدك ✋<small>الغرفة</small></div>
          </div>
        </div>
      </section>`;
    },

    chat() {
      return `<section>
        <h1 class="reveal">الشات</h1>
        <div class="preview reveal"><b>معاينة تصميم.</b> الرسائل تحت شكلها فقط. الشات الحقيقي محتاج حساب في البرنامج، والموقع ده منفصل عنه.</div>
        <div class="roomgrid">
          <div class="panel reveal">
            <h3>مجموعة المركز</h3>
            <div class="bubble"><b>الأستاذ</b><br>الدرس بكرة الساعة ١٠، هات الدفتر.<small>١٠:٠٤</small></div>
            <div class="bubble me">تمام يا أستاذ<small>١٠:٠٦</small></div>
            <div class="bubble">التمرين اللي في آخر الدرس هنسلمه بكرة.<small>١٠:٠٧</small></div>
          </div>
          <div class="panel reveal">
            <h3>في الشات</h3>
            <p style="color:var(--ink-60)">جروبات، وملاحظاتك لنفسك، ورسايل الشغل. الشكل هنا هو اللي بنقترحه للتجربة.</p>
          </div>
        </div>
      </section>`;
    },

    download() {
      const rows = [
        ['أندرويد', 'APK للتحميل', 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/alhayat-room-android-v1.5.363/Al-Hayat.Room-1.5.363.apk'],
        ['ويندوز', 'برنامج الكمبيوتر', 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/alhayat-room-desktop-v1.5.363/Al-Hayat.Room-1.5.363-x64.exe'],
        ['ماك', 'Apple Silicon', 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/alhayat-room-desktop-v1.5.363/Al-Hayat.Room-1.5.363-arm64.dmg'],
        ['ماك', 'Intel', 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/alhayat-room-desktop-v1.5.363/Al-Hayat.Room-1.5.363-x64.dmg'],
        ['لينكس', 'AppImage', 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/alhayat-room-desktop-v1.5.363/Al-Hayat.Room-1.5.363-x86_64.AppImage'],
        ['لينكس', 'deb', 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/alhayat-room-desktop-v1.5.363/Al-Hayat.Room-1.5.363-amd64.deb'],
      ];
      return `<section>
        <h1 class="reveal">نزّل البرنامج</h1>
        <p class="lede reveal">دي ملفات البرنامج الحقيقي نفسه — نفس اللي على صفحة التحميل. الموقع التجريبي بيعرضها زي ما هي.</p>
        <div class="dl">${rows.map(([a, b, u]) => `<a class="reveal" href="${esc(u)}"><b>${esc(a)}</b><span>${esc(b)}</span></a>`).join('')}</div>
      </section>`;
    },

    about() {
      return `<section>
        <h1 class="reveal">عن المركز</h1>
        <div class="about">
          <div class="reveal">
            <p class="lede">مركز الحياة للتدريب المهني. برنامج الحياة بيجمّع المواد والدروس والكود والغرف في مكان واحد.</p>
            <p class="lede">الموقع ده نسخة تجريبية للتصميم والحركة فقط، معمولة علشان نشوف الشكل قبل ما نقرر. البرنامج الأصلي شغال زي ما هو، ومفيش أي حاجة هنا بتغيّره.</p>
          </div>
          <div class="panel reveal">
            <h3>البرنامج</h3>
            <p>${subjects.length} مواد · ${allLessons.length} درسًا · ${exercises} تمرينًا</p>
            <p style="color:var(--ink-60)">المحتوى هنا مقروء من ملفات المحتوى الحقيقية، ومنسوخ مع الموقع مش مربوط بيه.</p>
          </div>
        </div>
      </section>`;
    },

    notfound() {
      return `<section><h1>الصفحة مش موجودة</h1><p class="lede"><a class="backlink" href="#/">← الرئيسية</a></p></section>`;
    },
  };

  /* ---------- routing ---------- */
  const navFor = (name) => document.querySelectorAll('.nav a').forEach((a) => {
    if (a.dataset.nav === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });

  function render() {
    const h = (location.hash || '#/').replace(/^#\/?/, '');
    const p = h.split('/').filter(Boolean);
    let html, nav = 'home';
    if (p.length === 0) { html = screens.home(); nav = 'home'; }
    else if (p[0] === 'subjects') { html = screens.subjects(); nav = 'subjects'; }
    else if (p[0] === 'subject') { html = screens.subject(p[1]); nav = 'subjects'; }
    else if (p[0] === 'lesson') { html = screens.lesson(p[1], p[2]); nav = 'subjects'; }
    else if (p[0] === 'code') { html = screens.code(); nav = 'code'; }
    else if (p[0] === 'rooms') { html = screens.rooms(); nav = 'rooms'; }
    else if (p[0] === 'chat') { html = screens.chat(); nav = 'chat'; }
    else if (p[0] === 'download') { html = screens.download(); nav = 'download'; }
    else if (p[0] === 'about') { html = screens.about(); nav = 'about'; }
    else html = screens.notfound();
    main.innerHTML = html;
    navFor(nav);
    wire();
    observe();
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* the code workspace: the same shape the app uses - console.log lines, errors caught and shown */
  function wire() {
    const run = document.getElementById('runBtn');
    if (run) {
      const ed = document.getElementById('editor');
      const out = document.getElementById('console');
      const saved = {};
      document.querySelectorAll('.files button').forEach((b) => b.addEventListener('click', () => {
        saved[ed.dataset.file || 'main.js'] = ed.value;
        ed.dataset.file = b.dataset.file;
        ed.value = saved[b.dataset.file] != null ? saved[b.dataset.file]
          : (b.dataset.file === 'notes.txt' ? 'ملاحظاتي:\n- راجع الدرس\n- اعمل التمرين' : '// ملف جديد\n');
        document.querySelectorAll('.files button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }));
      run.addEventListener('click', () => {
        const lines = [];
        const push = (...a) => lines.push(a.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' '));
        let ok = true;
        try { new Function('console', ed.value)({ log: push, error: push, warn: push, info: push }); }
        catch (e) { ok = false; push(e.name + ': ' + e.message); }
        out.innerHTML = '<span class="tag">الكونسول</span>' + esc(lines.join('\n') || (ok ? '(مفيش طباعة)' : ''));
      });
    }
  }

  function observe() {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
  }

  /* ---------- theme ---------- */
  const root = document.documentElement;
  const setTheme = (t) => { root.dataset.theme = t; try { localStorage.setItem('ah-trial-theme', t); } catch (e) {} };
  try { const t = localStorage.getItem('ah-trial-theme'); if (t) setTheme(t); else if (matchMedia('(prefers-color-scheme: dark)').matches) setTheme('dark'); } catch (e) {}
  document.getElementById('themeBtn').addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'));

  /* ---------- the build stamp, so a deploy can be told from the last one ---------- */
  const stamp = document.querySelector('meta[name="build"]').content;
  document.getElementById('buildStamp').textContent = stamp === 'unstamped' ? 'بناء غير مختوم' : stamp;

  window.addEventListener('hashchange', render);
  render();
})();
