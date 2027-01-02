/* A small simulated program window. The learner presses a tab or a button and
   the check reads what he did to the document, not what he typed in an answer box. */
window.SIM = (() => {
  const dirOf = (x) => /[\u0600-\u06FF]/.test(String(x == null ? "" : x)) ? (document.documentElement.dir === "ltr" ? "ltr" : "rtl") : "auto";

  const APPS = {
    excel: {
      title: { ar: "مصنف1 - Excel", en: "Book1 - Excel" },
      tabs: [
        { id: "home", label: { ar: "الصفحة الرئيسية", en: "Home" }, tools: [
          { id: "bold", label: { ar: "غامق", en: "Bold" }, set: { bold: true } },
          { id: "fill", label: { ar: "تعبئة الخلية", en: "Fill" }, set: { fill: true } },
          { id: "currency", label: { ar: "تنسيق عملة", en: "Currency" }, set: { format: "currency" } },
          { id: "percent", label: { ar: "نسبة مئوية", en: "Percent" }, set: { format: "percent" } }
        ]},
        { id: "insert", label: { ar: "إدراج", en: "Insert" }, tools: [
          { id: "table", label: { ar: "جدول", en: "Table" }, set: { table: true } },
          { id: "chart", label: { ar: "مخطط", en: "Chart" }, set: { chart: true } },
          { id: "pivot", label: { ar: "جدول محوري", en: "PivotTable" }, set: { pivot: true } }
        ]},
        { id: "formulas", label: { ar: "الصيغ", en: "Formulas" }, tools: [
          { id: "sum", label: { ar: "المجموع", en: "Sum" }, set: { formula: "SUM" } },
          { id: "average", label: { ar: "المتوسط", en: "Average" }, set: { formula: "AVERAGE" } }
        ]},
        { id: "view", label: { ar: "عرض", en: "View" }, tools: [
          { id: "freeze", label: { ar: "تجميد الأجزاء", en: "Freeze panes" }, set: { freeze: true } }
        ]}
      ],
      canvas: { ar: "ورقة العمل", en: "Sheet" }
    },
    powerpoint: {
      title: { ar: "عرض1 - PowerPoint", en: "Presentation1 - PowerPoint" },
      tabs: [
        { id: "home", label: { ar: "الصفحة الرئيسية", en: "Home" }, tools: [
          { id: "layout", label: { ar: "تخطيط الشريحة", en: "Slide layout" }, set: { layout: "title" } },
          { id: "bold", label: { ar: "غامق", en: "Bold" }, set: { bold: true } },
          { id: "newslide", label: { ar: "شريحة جديدة", en: "New slide" }, set: { slides: 2 } }
        ]},
        { id: "insert", label: { ar: "إدراج", en: "Insert" }, tools: [
          { id: "picture", label: { ar: "صورة", en: "Picture" }, set: { picture: true } },
          { id: "table", label: { ar: "جدول", en: "Table" }, set: { table: true } },
          { id: "smartart", label: { ar: "SmartArt", en: "SmartArt" }, set: { smartart: true } }
        ]},
        { id: "design", label: { ar: "تصميم", en: "Design" }, tools: [
          { id: "theme", label: { ar: "سمة", en: "Theme" }, set: { theme: true } }
        ]},
        { id: "transitions", label: { ar: "انتقالات", en: "Transitions" }, tools: [
          { id: "fade", label: { ar: "تلاشي", en: "Fade" }, set: { transition: "fade" } }
        ]}
      ],
      canvas: { ar: "الشريحة", en: "Slide" }
    },
    word: {
      /* WORD, BECAUSE IT IS THE FIRST SUBJECT A STUDENT MEETS AND IT HAD NO SIMULATOR AT ALL. The other five
         programs had one; a Word exercise could only be multiple choice or fill-in, which breaks his standing rule
         that an exercise is a hands-on simulation of the program as if training on the computer. The tabs and the
         tools below are Word's own (الصفحة الرئيسية، إدراج، تخطيط، مراجع، مراجعة، عرض), and the canvas is a page
         with a paragraph that answers them: bold makes the text bold, alignment moves it, a bullet list shows
         bullets - so the check reads what he did to the document, not what he typed in a box. */
      title: { ar: "مستند1 - Word", en: "Document1 - Word" },
      tabs: [
        { id: "home", label: { ar: "الصفحة الرئيسية", en: "Home" }, tools: [
          { id: "bold", label: { ar: "غامق", en: "Bold" }, set: { bold: true } },
          { id: "italic", label: { ar: "مائل", en: "Italic" }, set: { italic: true } },
          { id: "underline", label: { ar: "تسطير", en: "Underline" }, set: { underline: true } },
          { id: "size", label: { ar: "حجم الخط", en: "Font size" }, set: { size: "large" } },
          { id: "center", label: { ar: "توسيط", en: "Center" }, set: { align: "center" } },
          { id: "justify", label: { ar: "ضبط", en: "Justify" }, set: { align: "justify" } },
          { id: "bullets", label: { ar: "تعداد نقطي", en: "Bullets" }, set: { bullets: true } }
        ]},
        { id: "insert", label: { ar: "إدراج", en: "Insert" }, tools: [
          { id: "table", label: { ar: "جدول", en: "Table" }, set: { table: true } },
          { id: "picture", label: { ar: "صورة", en: "Picture" }, set: { picture: true } },
          { id: "header", label: { ar: "رأس الصفحة", en: "Header" }, set: { header: true } }
        ]},
        { id: "layout", label: { ar: "تخطيط", en: "Layout" }, tools: [
          { id: "margins", label: { ar: "الهوامش", en: "Margins" }, set: { margins: "normal" } },
          { id: "landscape", label: { ar: "اتجاه الصفحة", en: "Orientation" }, set: { orientation: "landscape" } }
        ]},
        { id: "review", label: { ar: "مراجعة", en: "Review" }, tools: [
          { id: "spelling", label: { ar: "تدقيق إملائي", en: "Spelling" }, set: { spelling: true } },
          { id: "comment", label: { ar: "تعليق", en: "Comment" }, set: { comment: true } }
        ]},
        { id: "view", label: { ar: "عرض", en: "View" }, tools: [
          { id: "ruler", label: { ar: "المسطرة", en: "Ruler" }, set: { ruler: true } },
          { id: "zoom", label: { ar: "تكبير", en: "Zoom" }, set: { zoom: true } }
        ]}
      ],
      canvas: { ar: "الصفحة", en: "Page" }
    },
    access: {
      title: { ar: "قاعدة البيانات1 - Access", en: "Database1 - Access" },
      tabs: [
        { id: "create", label: { ar: "إنشاء", en: "Create" }, tools: [
          { id: "table", label: { ar: "جدول", en: "Table" }, set: { table: true } },
          { id: "query", label: { ar: "استعلام", en: "Query" }, set: { query: true } },
          { id: "form", label: { ar: "نموذج", en: "Form" }, set: { form: true } },
          { id: "report", label: { ar: "تقرير", en: "Report" }, set: { report: true } }
        ]},
        { id: "fields", label: { ar: "حقول", en: "Fields" }, tools: [
          { id: "pk", label: { ar: "مفتاح أساسي", en: "Primary key" }, set: { pk: true } },
          { id: "shorttext", label: { ar: "نص قصير", en: "Short text" }, set: { type: "shorttext" } },
          { id: "number", label: { ar: "رقم", en: "Number" }, set: { type: "number" } }
        ]},
        { id: "datasheet", label: { ar: "ورقة البيانات", en: "Datasheet" }, tools: [
          { id: "sort", label: { ar: "فرز", en: "Sort" }, set: { sort: true } },
          { id: "filter", label: { ar: "تصفية", en: "Filter" }, set: { filter: true } }
        ]}
      ],
      canvas: { ar: "الجدول", en: "Table" }
    },
    outlook: {
      title: { ar: "البريد - Outlook", en: "Mail - Outlook" },
      tabs: [
        { id: "home", label: { ar: "الصفحة الرئيسية", en: "Home" }, tools: [
          { id: "newmail", label: { ar: "رسالة جديدة", en: "New mail" }, set: { compose: true } },
          { id: "reply", label: { ar: "رد", en: "Reply" }, set: { reply: true } },
          { id: "forward", label: { ar: "إعادة توجيه", en: "Forward" }, set: { forward: true } }
        ]},
        { id: "message", label: { ar: "رسالة", en: "Message" }, tools: [
          { id: "attach", label: { ar: "إرفاق ملف", en: "Attach file" }, set: { attach: true } },
          { id: "highimportance", label: { ar: "أهمية عالية", en: "High importance" }, set: { importance: "high" } },
          { id: "cc", label: { ar: "نسخة إلى", en: "Cc" }, set: { cc: true } }
        ]},
        { id: "send", label: { ar: "إرسال", en: "Send" }, tools: [
          { id: "sendnow", label: { ar: "إرسال", en: "Send" }, set: { sent: true } },
          { id: "schedule", label: { ar: "جدولة الإرسال", en: "Delay delivery" }, set: { scheduled: true } }
        ]}
      ],
      canvas: { ar: "الرسالة", en: "Message" }
    },
    onenote: {
      title: { ar: "دفتر1 - OneNote", en: "Notebook1 - OneNote" },
      tabs: [
        { id: "home", label: { ar: "الصفحة الرئيسية", en: "Home" }, tools: [
          { id: "newnotebook", label: { ar: "دفتر جديد", en: "New notebook" }, set: { notebook: true } },
          { id: "newsection", label: { ar: "قسم جديد", en: "New section" }, set: { section: true } },
          { id: "newpage", label: { ar: "صفحة جديدة", en: "New page" }, set: { page: true } }
        ]},
        { id: "insert", label: { ar: "إدراج", en: "Insert" }, tools: [
          { id: "audio", label: { ar: "تسجيل صوتي", en: "Audio recording" }, set: { audio: true } },
          { id: "file", label: { ar: "إرفاق ملف", en: "File printout" }, set: { file: true } },
          { id: "tag", label: { ar: "علامة", en: "Tag" }, set: { tag: true } }
        ]},
        { id: "draw", label: { ar: "رسم", en: "Draw" }, tools: [
          { id: "pen", label: { ar: "قلم", en: "Pen" }, set: { ink: true } }
        ]}
      ],
      canvas: { ar: "الصفحة", en: "Page" }
    }
  };

  const state = {};          // exercise key -> what he has done
  const tabsOpen = {};       // exercise key -> active tab

  function st(key) { return (state[key] = state[key] || {}); }
  function L(o, lang) { return (o && (o[lang] || o.ar)) || ""; }

  const FIELDS = {
    bold: { ar: "غامق", en: "Bold" }, fill: { ar: "تعبئة", en: "Fill" }, format: { ar: "التنسيق", en: "Format" },
    table: { ar: "جدول", en: "Table" }, chart: { ar: "مخطط", en: "Chart" }, pivot: { ar: "جدول محوري", en: "PivotTable" },
    formula: { ar: "الدالة", en: "Function" }, freeze: { ar: "تجميد الأجزاء", en: "Freeze" }, layout: { ar: "التخطيط", en: "Layout" },
    slides: { ar: "الشرائح", en: "Slides" }, picture: { ar: "صورة", en: "Picture" }, smartart: { ar: "SmartArt", en: "SmartArt" },
    theme: { ar: "السمة", en: "Theme" }, transition: { ar: "الانتقال", en: "Transition" }, query: { ar: "استعلام", en: "Query" },
    form: { ar: "نموذج", en: "Form" }, report: { ar: "تقرير", en: "Report" }, pk: { ar: "مفتاح أساسي", en: "Primary key" },
    type: { ar: "نوع الحقل", en: "Field type" }, sort: { ar: "فرز", en: "Sort" }, filter: { ar: "تصفية", en: "Filter" },
    compose: { ar: "رسالة جديدة", en: "New mail" }, attach: { ar: "مرفق", en: "Attachment" }, importance: { ar: "الأهمية", en: "Importance" },
    cc: { ar: "نسخة إلى", en: "Cc" }, sent: { ar: "مُرسلة", en: "Sent" }, scheduled: { ar: "مجدولة", en: "Scheduled" },
    notebook: { ar: "دفتر", en: "Notebook" }, section: { ar: "قسم", en: "Section" }, page: { ar: "صفحة", en: "Page" },
    audio: { ar: "تسجيل صوتي", en: "Audio" }, file: { ar: "ملف مرفق", en: "File" }, tag: { ar: "علامة", en: "Tag" }, ink: { ar: "حبر", en: "Ink" },
    italic: { ar: "مائل", en: "Italic" }, underline: { ar: "تسطير", en: "Underline" }, size: { ar: "حجم الخط", en: "Font size" },
    align: { ar: "المحاذاة", en: "Alignment" }, bullets: { ar: "تعداد نقطي", en: "Bullets" }, header: { ar: "رأس الصفحة", en: "Header" },
    margins: { ar: "الهوامش", en: "Margins" }, orientation: { ar: "اتجاه الصفحة", en: "Orientation" }, spelling: { ar: "تدقيق إملائي", en: "Spelling" },
    comment: { ar: "تعليق", en: "Comment" }, ruler: { ar: "المسطرة", en: "Ruler" }, zoom: { ar: "تكبير", en: "Zoom" }
  };
  const VALUES = { currency: { ar: "عملة", en: "Currency" }, percent: { ar: "نسبة مئوية", en: "Percent" },
    SUM: { ar: "المجموع", en: "SUM" }, AVERAGE: { ar: "المتوسط", en: "AVERAGE" }, title: { ar: "عنوان", en: "Title" },
    fade: { ar: "تلاشي", en: "Fade" }, high: { ar: "عالية", en: "High" }, shorttext: { ar: "نص قصير", en: "Short text" },
    number: { ar: "رقم", en: "Number" }, large: { ar: "كبير", en: "Large" }, center: { ar: "في النص", en: "Center" },
    justify: { ar: "ضبط", en: "Justify" }, landscape: { ar: "أفقي", en: "Landscape" }, normal: { ar: "عادي", en: "Normal" } };

  /* THE PAGE ANSWERS THE TOOLS. A Word exercise is only hands-on if pressing غامق makes the paragraph bold on the
     page, so the page is drawn from what he has done: weight, slant, underline, size, alignment, bullets, and the
     page's own orientation. The text comes from the exercise (ex.text), so the content lane owns the words and this
     owns only how they are set. */
  function wordPage(ex, s, lang) {
    const text = L(ex.text || { ar: "اكتب هنا…", en: "Type here…" }, lang);
    const style = [
      s.bold ? "font-weight:700" : "",
      s.italic ? "font-style:italic" : "",
      s.underline ? "text-decoration:underline" : "",
      s.size === "large" ? "font-size:17px" : "",
      s.align ? "text-align:" + s.align : "text-align:" + (lang === "ar" ? "right" : "left")
    ].filter(Boolean).join(";");
    const body = s.bullets
      ? `<ul class="docul"><li style="${style}" dir="${dirOf(text)}">${text}</li><li style="${style}" dir="auto">${L({ ar: "نقطة تانية", en: "A second point" }, lang)}</li></ul>`
      : `<p style="${style}" dir="${dirOf(text)}">${text}</p>`;
    return `<div class="simdoc ${s.orientation === "landscape" ? "landscape" : ""}">
      ${s.header ? `<div class="dochead" dir="${dirOf(L({ ar: "رأس الصفحة", en: "Header" }, lang))}">${L({ ar: "رأس الصفحة", en: "Header" }, lang)}</div>` : ""}
      ${s.ruler ? `<div class="docruler"></div>` : ""}
      <div class="docbody">${body}</div>
    </div>`;
  }

  function html(ex, key, lang, passed) {
    const app = APPS[ex.app];
    if (!app) return "";
    const s = st(key);
    const active = tabsOpen[key] || app.tabs[0].id;
    const tab = app.tabs.find((t) => t.id === active) || app.tabs[0];
    const done = ex.need || {};
    const lines = Object.keys(done).map((k) => {
      const ok = s[k] === done[k];
      const label = (FIELDS[k] || { ar: k, en: k })[lang] || k;
      const raw = s[k] === undefined ? "—" : s[k];
      const val = raw === true ? "✓" : raw === false ? "—" : ((VALUES[raw] || { ar: raw, en: raw })[lang] || raw);
      return `<span class="simline ${ok ? "ok" : ""}" dir="${dirOf(label + " " + val)}">${ok ? "✓" : "·"} ${label} · ${val}</span>`;
    }).join("");
    const style = document.documentElement.getAttribute("data-simstyle") || "t1";
    const appcls = "app-" + (ex.app || "excel");
    return `<div class="sim ${style} ${appcls} ${passed ? "passed" : ""}">
      <div class="simbar">${window.APPICON ? window.APPICON(ex.app, 15) : ""}<span class="simtitle">${L(app.title, lang)}</span></div>
      <div class="simtabs">${app.tabs.map((t) => `<button data-tab="${t.id}" class="${t.id === active ? "on" : ""}">${L(t.label, lang)}</button>`).join("")}</div>
      <div class="simtools">${tab.tools.map((t) => `<button data-tool="${t.id}">${L(t.label, lang)}</button>`).join("")}</div>
      ${ex.app === "word" ? wordPage(ex, s, lang) : ""}
      <div class="simcanvas"><span class="simcanvas-l">${L(app.canvas, lang)}</span>${lines}
        ${s.__err && ex.errorInside ? `<span class="errbadge" dir="auto">${L({ ar: "خطأ في الخطوة", en: "Wrong step" }, lang)}</span>` : ""}</div>
    </div>`;
  }

  /* returns {ok, msg} where msg explains the wrong move in the learner's language */
  function click(ex, key, data, lang) {
    const app = APPS[ex.app];
    const s = st(key);
    if (data.tab) { tabsOpen[key] = data.tab; return { ok: false, msg: null, redraw: true }; }
    const tabId = tabsOpen[key] || app.tabs[0].id;
    const tab = app.tabs.find((t) => t.id === tabId);
    const tool = tab && tab.tools.find((t) => t.id === data.tool);
    if (!tool) return { ok: false, msg: null };
    Object.assign(s, tool.set);
    s.__err = null;
    const need = ex.need || {};
    const ok = Object.keys(need).every((k) => s[k] === need[k]);
    if (ok) return { ok: true, msg: null };
    const wrong = (ex.wrong && ex.wrong[data.tool]) || (ex.wrong && ex.wrong[tabId]) || null;
    s.__err = wrong || true;
    return { ok: false, msg: wrong ? L(wrong, lang) : L(ex.tryAgain || { ar: "الخطوة دي مش المطلوبة في التمرين. اقرأ المطلوب تاني.", en: "That is not the step this task asks for. Read the task again." }, lang) };
  }

  return { html, click };
})();
