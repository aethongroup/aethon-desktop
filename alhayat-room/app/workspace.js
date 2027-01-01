/* The room's file workspace.
 *
 * What a student gets here, and why each piece is written the way it is:
 *   - Files and folders that survive closing the app. They live in the shell's own store under one key, so a
 *     cold start finds them where they were left; nothing is kept on the server and nothing is lost when the
 *     connection is.
 *   - Tabs, because a person works on more than one file and losing the place on every switch is the thing
 *     that makes an editor feel like a form.
 *   - An editor with line numbers, the same colouring the room's sample code already uses, completions from
 *     the file's own words plus the language's keywords, and find and replace. The highlighter and the
 *     keyword table are CODE's, not a second copy, so a colour and a suggestion can never disagree.
 *   - Run, on the file in front of you, through the same runners the code section already has.
 *
 * The module is loaded before app.js and touches the shell only when a screen calls it, because a shell that
 * is still booting must not be the reason a script throws.
 */
window.WS = (() => {
  const KEY = "ah.ws";
  const STARTER = "// main.js\n// اكتب الكود هنا وشغّله بالزرار اللي فوق\nfor (let i = 1; i <= 5; i++) {\n  console.log(i * i);\n}\n";

  /* the extension decides which runner answers, and nothing else does */
  const LANG = {
    js: "javascript", mjs: "javascript", cjs: "javascript", json: "javascript", ts: "typescript",
    py: "python", html: "html", htm: "html", css: "html", sh: "bash", sql: "sql", php: "php",
    rb: "ruby", java: "java", c: "c", h: "c", cpp: "cpp", cc: "cpp", cs: "csharp", go: "go",
    rs: "rust", kt: "kotlin", swift: "swift", dart: "dart", r: "r"
  };
  const langOf = (p) => LANG[String(p || "").split(".").pop().toLowerCase()] || null;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  /* The words a beginner reaches for that are not keywords and not yet in the file: without these the list
     only offers what has already been typed, which is the one time a person does not need it. */
  const GLOBALS = {
    javascript: "console log document window Math JSON Array Object String Number Boolean Date Promise setTimeout setInterval addEventListener querySelector querySelectorAll getElementById fetch length push pop shift slice splice map filter reduce forEach find join split replace trim toUpperCase toLowerCase parse stringify keys values entries",
    typescript: "console log document window Math JSON Array Object String Number Boolean Date Promise setTimeout fetch length push map filter reduce forEach join split replace trim parse stringify keys values entries",
    python: "print len range str int float list dict set tuple input open append extend split join strip replace upper lower format keys values items sorted sum min max abs round enumerate zip type isinstance",
    html: "div span class id style href src button input section header footer main",
    bash: "echo cd ls cat grep sed awk export for while do done if then fi",
    sql: "select from where group by order having insert into values update set delete join left right inner on as count sum avg min max distinct limit",
    ruby: "puts print each map select reject length to_s to_i",
    php: "echo print_r var_dump function return foreach array count strlen str_replace",
    java: "System out println String int double boolean class public static void new for while if else return",
    c: "printf scanf int char float double void for while if else return include stdio",
    cpp: "cout cin endl std string vector int double bool for while if else return include iostream",
    csharp: "Console WriteLine string int double bool var class public static void new foreach return",
    go: "fmt Println Printf package main import func var string int float64 for range if else return",
    rust: "fn let mut println main String Vec i32 for in if else return",
    kotlin: "fun val var println main String Int Double for in if else return",
    swift: "func let var print main String Int Double for in if else return",
    dart: "void main print var final String int double for in if else return",
    r: "print cat function for while if else return"
  };

  function fresh() {
    return { v: 1, nodes: [{ p: "main.js", t: STARTER }], tabs: ["main.js"], active: "main.js" };
  }
  let st = null;
  let saveTimer = null;
  /* THE LAST RUN'S OUTPUT, KEPT OUTSIDE THE MARKUP. render() rebuilds the card and wire() re-finds #wsOut, so leaving
     the code screen and coming back used to hand a student an empty console and a lost result - measured on the live
     page 2027-01-01: run, open الغرفة, come back, the five lines were gone. The record names the file it came from,
     because the console has no file name on it and a result from another file would be a lie. */
  let lastOut = null;
  /* WHAT THE + FILE AND + FOLDER BUTTONS ARE ASKING FOR, when they are asking.
     They used to call prompt(). A native dialog is not a thing every shell has: the phone's WebViewClient sets a
     plain WebChromeClient with no onJsPrompt, so prompt() returns null there and both buttons did nothing at all -
     his «والمجلد والملف مش بيدخلني على حاجة». A headless run blocks on it instead. The name is asked for in a field
     inside the tree, so the same code asks the same way in the browser, the phone and the desktop app. */
  let naming = null;                     // null, "file", "dir" or "rename"
let renaming = null;                   // the path being renamed, while naming === "rename"
/* THE TWO QUESTIONS THE OLD THREE BUTTONS WERE ASKING. newSrc is where a new file comes from - "device" by default,
   as he asked («وملأ من الجهاز») - and newDir is where it will be saved, null meaning "the folder the open file is
   in". Both are read by the panel that replaced +ملف, +مجلد and من الجهاز, and both are reset when it closes so the
   next press starts from the same place every time. */
let newSrc = "device";
let newDir = null;
let newPick = false;
let newTyped = "";
/* THE FILE A DELETE IS WAITING ON. Nothing removes a file on the tap that reaches it: the x opens a question that
   names the file, and only the question's own button removes it. Measured 2026-12-26 at a 393x851 touch frame: the x
   sat 8px from the pencil on a 99x22 row and was drawn at opacity:0, so a thumb could delete a file it could not
   see. Two deliberate taps, and the second one says which file it is about. */
let confirming = null;
  function state() {
    if (st) return st;
    try {
      const raw = LS.get(KEY, null);
      if (raw && raw.v === 1 && Array.isArray(raw.nodes) && raw.nodes.length) {
        raw.tabs = Array.isArray(raw.tabs) ? raw.tabs.filter((p) => raw.nodes.some((n) => n.p === p && !n.d)) : [];
        raw.active = raw.tabs.includes(raw.active) ? raw.active : (raw.tabs[0] || null);
        st = raw;
        return st;
      }
    } catch (e) {}
    st = fresh();
    return st;
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { LS.set(KEY, st); } catch (e) {} }, 120);
  }
  const isDir = (p) => /\/$/.test(p);
  const node = (p) => state().nodes.find((n) => n.p === p) || null;
  const files = () => state().nodes.filter((n) => !n.d && !isDir(n.p));

  function open(p) {
    const s = state();
    if (!s.tabs.includes(p)) s.tabs.push(p);
    s.active = p;
    save();
  }
  function closeTab(p) {
    const s = state();
    s.tabs = s.tabs.filter((x) => x !== p);
    if (s.active === p) s.active = s.tabs[s.tabs.length - 1] || null;
    save();
  }
  function write(p, text) {
    const n = node(p);
    if (!n) return;
    n.t = text;
    save();
  }
  /* A TEMPLATE ADDS ITS FILES; IT DOES NOT REPLACE ONE. A student who already wrote main.js and then opens the
     إكسل template keeps main.js and gets the sheet beside it, open. Re-opening the same template rewrites its own
     file only, which is what a template is for - a known-good starting point, not a lock. */
  /* BRING A FILE OR A FOLDER IN FROM THE DEVICE. His words, 26 December 11:32: «الملفات والمجلدات جمب اني بعمل منهم
     جديد افتح الملفات او المجلدات نفسها اللي في الجهاز واحطها في البرنامج» - beside making a new file or folder, open
     the ones already on the device and put them in the program. A folder comes in with its contents, not just its name,
     and once inside it is an ordinary workspace file: editable and runnable like the rest.

     WHERE THE BYTES COME FROM DEPENDS ON WHERE THIS PAGE IS RUNNING. In the desktop package the shell opens the system
     dialog (a file or a folder, both in one dialog) and reads the bytes before handing them over, so a packaged page
     never sees a path it cannot read. In a browser the same button opens the file input, which hands back the bytes
     itself. Neither path invents a path: what arrives is the file's own name and its own text. */
  function ensureDir(s, path) {
    if (!path) return;
    const parts = path.split("/").filter(Boolean);
    let at = "";
    parts.forEach((seg) => { at += seg + "/"; if (!s.nodes.some((n) => n.p === at)) s.nodes.push({ p: at, d: 1, t: "" }); });
  }
  function addImported(items) {
    const s = state();
    let first = null;
    items.forEach((it) => {
      const raw = String(it.path || it.name || "").replace(/^\/+/, "");
      if (!raw) return;
      const isDir = /\/$/.test(raw) || it.dir === true;
      const path = isDir ? raw.replace(/\/*$/, "") + "/" : raw;
      const cut = path.replace(/\/$/, "").lastIndexOf("/");
      if (cut > 0) ensureDir(s, path.slice(0, cut));
      const have = s.nodes.find((n) => n.p === path);
      if (have) { if (!isDir) have.t = String(it.text == null ? "" : it.text); }
      else s.nodes.push(isDir ? { p: path, d: 1, t: "" } : { p: path, t: String(it.text == null ? "" : it.text) });
      if (!isDir && !first) first = path;
    });
    if (first) open(first);
    save();
    render();
  }
  async function pickViaInput() {
    return await new Promise((resolve) => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.multiple = true;
      inp.style.position = "fixed"; inp.style.left = "-1000px"; inp.style.top = "0";
      inp.addEventListener("change", async () => {
        const out = [];
        for (const f of [...(inp.files || [])]) {
          let text = "";
          try { text = await f.text(); } catch (e) { text = ""; }
          const rel = (f.webkitRelativePath && f.webkitRelativePath.length) ? f.webkitRelativePath : f.name;
          out.push({ path: rel, text });
        }
        inp.remove();
        resolve(out);
      });
      document.body.appendChild(inp);
      inp.click();
    });
  }
  async function importFromDevice() {
    const api = window.aethonDesktop;
    let items = null;
    try {
      if (api && typeof api.pickFiles === "function") {
        const res = await api.pickFiles();
        items = Array.isArray(res) ? res : (res && Array.isArray(res.items) ? res.items : null);
        /* WHAT DID NOT COME IN IS SAID, NOT SWALLOWED: a file over the cap or one that is not text is named rather than
           silently missing, because a student who picked five files and got three has to know which two. */
        if (res && !Array.isArray(res) && res.skipped && res.skipped.length) {
          try { console.warn("import skipped: " + res.skipped.join(", ")); } catch (e) {}
        }
      } else items = await pickViaInput();
    } catch (e) { items = null; }
    if (!items || !items.length) return;
    addImported(items);
  }

  function loadTemplate(id) {
    const tpl = ((window.CODE && CODE.templates) || []).find((x) => x.id === id);
    if (!tpl || !tpl.files || !tpl.files.length) return;
    const st = state();
    tpl.files.forEach((f) => {
      const at = st.nodes.findIndex((n) => n.p === f.p);
      if (at >= 0) st.nodes[at].t = f.t; else st.nodes.push({ p: f.p, t: f.t });
      if (st.tabs.indexOf(f.p) < 0) st.tabs.push(f.p);
    });
    st.active = tpl.files[0].p;
    save();
    render();
  }

  function unique(p) {
    if (!node(p)) return p;
    const dot = p.lastIndexOf(".");
    const base = dot > 0 ? p.slice(0, dot) : p;
    const ext = dot > 0 ? p.slice(dot) : "";
    for (let i = 2; i < 500; i++) if (!node(base + i + ext)) return base + i + ext;
    return base + Date.now() + ext;
  }
  /* WHICH LANGUAGE THE CODE SCREEN IS ON, AND THE PICKER THAT SETS IT. The extension of the open file decides
     which runner answers - that rule is older than this control and stays - so choosing a language here opens
     the file of that language, or makes one, and makes it active. A picker that only relabelled the screen
     would leave the run button doing something else, which is the defect he named. */
  const EXT_OF = { javascript: "js", typescript: "ts", python: "py", html: "html", bash: "sh", sql: "sql",
                   php: "php", ruby: "rb", java: "java", c: "c", cpp: "cpp", csharp: "cs", go: "go",
                   rust: "rs", kotlin: "kt", swift: "swift", dart: "dart", r: "r" };
  function currentLang() {
    const s = state();
    const a = s.active && node(s.active) ? s.active : null;
    return (a && langOf(a)) || LS.get("ah.code.lang", "javascript");
  }
  function pickLang(id) {
    const want = String(id || "").trim();
    if (!want) return null;
    LS.set("ah.code.lang", want);
    const s = state();
    const hit = s.nodes.map((n) => n.p).find((p) => langOf(p) === want);
    if (hit) { open(hit); save(); return hit; }
    const name = unique("main." + (EXT_OF[want] || "txt"));
    const meta = ((window.CODE && window.CODE.L) || []).find((l) => l.id === want);
    s.nodes.push({ p: name, t: (meta && meta.starter) || "" });
    open(name);
    save();
    return name;
  }

  function addFile(p) {
    const s = state();
    const name = unique(String(p || "").trim() || "file.js");
    s.nodes.push({ p: name, t: "" });
    open(name);
    save();
    return name;
  }
  function addDir(p) {
    const s = state();
    let name = String(p || "").trim().replace(/\/+$/, "");
    if (!name) name = "folder";
    let full = name + "/";
    let i = 2;
    while (node(full)) full = name + i++ + "/";
    s.nodes.push({ p: full, d: 1, t: "" });
    save();
    return full;
  }
  function remove(p) {
    const s = state();
    const under = (x) => x === p || x.startsWith(p.endsWith("/") ? p : p + "/");
    s.nodes = s.nodes.filter((n) => !under(n.p));
    s.tabs = s.tabs.filter((x) => !under(x));
    if (s.active && under(s.active)) s.active = s.tabs[s.tabs.length - 1] || null;
    if (!s.nodes.length) s.nodes.push({ p: "main.js", t: STARTER });
    save();
  }

  /* RENAMING A FILE IS A REAL EDIT, NOT A LABEL. Measured 2026-12-25: the code section had create, open and delete and
     nothing that renames, so the one thing a student does to a file they already have was missing. The row carries a
     pencil beside its x, the same naming field the create flow uses opens with the current name in it, and the rename
     rewrites the path in the files, the open tabs and the active file at once - then saves, so it survives a restart.
     A folder renames by moving every path under it. */
  function renamePath(from, typed) {
    const s = state();
    const name = String(typed || "").trim().replace(/[\\/]+/g, "").slice(0, 60);
    if (!from || !name) return;
    const cut = from.lastIndexOf("/");
    const dir = cut >= 0 ? from.slice(0, cut + 1) : "";
    const to = dir + name;
    if (to === from) return;
    if (s.nodes.some((n) => n.p === to)) return;
    const under = (x) => x === from || x.startsWith(from + "/");
    const move = (x) => (x === from ? to : to + x.slice(from.length));
    s.nodes = s.nodes.map((n) => (under(n.p) ? Object.assign({}, n, { p: move(n.p) }) : n));
    s.tabs = s.tabs.map((x) => (under(x) ? move(x) : x));
    if (s.active && under(s.active)) s.active = move(s.active);
    save();
  }

  /* ---- the tree: dirs from the paths themselves, so a folder exists because a file is in it, and from
     explicit dir rows, so an empty folder exists too ---- */
  function buildTree() {
    const root = { name: "", dir: true, children: {} };
    const put = (path) => {
      const parts = path.replace(/\/$/, "").split("/");
      let cur = root;
      parts.forEach((part, i) => {
        const last = i === parts.length - 1;
        cur.children[part] = cur.children[part] || { name: part, dir: !last || isDir(path), children: {}, path: parts.slice(0, i + 1).join("/") + (last && isDir(path) ? "/" : "") };
        if (!last || isDir(path)) cur.children[part].dir = true;
        cur = cur.children[part];
      });
    };
    state().nodes.forEach((n) => put(n.p));
    return root;
  }
  /* which folders are closed: remembered per device, because a tree that re-opens itself on every render is the
     same defect as one that never opens */
  const SHUT_KEY = "ah.wssshut";
  function collapsedDirs() { try { const v = LS.get(SHUT_KEY, []); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function toggleDir(p) {
    const cur = collapsedDirs();
    const i = cur.indexOf(p);
    if (i >= 0) cur.splice(i, 1); else cur.push(p);
    try { LS.set(SHUT_KEY, cur); } catch (e) {}
  }

  function treeHTML(nodex, depth) {
    const kids = Object.keys(nodex.children).sort((a, b) => {
      const A = nodex.children[a], B = nodex.children[b];
      if (A.dir !== B.dir) return A.dir ? -1 : 1;
      return a.localeCompare(b);
    });
    return kids.map((k) => {
      const c = nodex.children[k];
      const pad = 6 + depth * 12;
      /* A FOLDER IS A CONTROL, NOT A LABEL. Measured 2026-12-23: every row in the tree had a handler except the
         folder - data-wsdir was rendered and nothing listened - so tapping a folder did nothing at all, which is
         his «والمجلد ... مش بيدخلني على حاجة». A tap opens or closes its children, and the chevron says which. */
      if (c.dir) {
        const shut = collapsedDirs().indexOf(c.path) >= 0;
        return `<div class="ws-dir${shut ? " shut" : ""}" style="padding-left:${pad}px" data-wsdir="${esc(c.path)}" role="button" tabindex="0" aria-expanded="${shut ? "false" : "true"}">`
          + `<i class="ws-dchev">${shut ? "\u25b8" : "\u25be"}</i>${ICON.dir}<span>${esc(c.name)}</span></div>`
          + (shut ? "" : treeHTML(c, depth + 1));
      }
      const on = state().active === c.path ? " on" : "";
      return `<div class="ws-file${on}" style="padding-left:${pad}px" data-wsopen="${esc(c.path)}">${ICON.file}<span>${esc(c.name)}</span><b class="ws-s" data-wsshare="${esc(c.path)}" role="button" tabindex="0" title="${esc(t("ws_share"))}" aria-label="${esc(t("ws_share"))}">⤴</b><b class="ws-r" data-wsrename="${esc(c.path)}" title="${esc(t("ws_rename"))}">✎</b><b class="ws-x" data-wsdel="${esc(c.path)}" role="button" tabindex="0" title="${esc(t("ws_del_ask").replace("{name}", c.name))}">×</b></div>`;
    }).join("");
  }
  const ICON = {
    dir: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    file: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
    /* THE WORD GOES, THE DOOR STAYS. «ايوة هي دي شيلها» - his answer on 2026-12-25, on the pill that opens the files.
       So the control keeps its place in the tab row and its job, and stops printing الملفات: it is the folder mark now,
       drawn at 18px so it reads as files at a glance, with the word kept where a screen reader and a pointer find it. */
    files: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l1.8 2h8A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/></svg>',
    /* THE PHONE'S STRIP. One bare mark per action the desktop column shows as a row: his rule for icons everywhere is
       a symbol with no label and no tile behind it («رموز من فوق»), so the word lives in title and aria-label where a
       pointer and a screen reader find it and the thumb only meets the mark. */
    plus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M12 5.6v12.8M5.6 12h12.8"/></svg>',
    device: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.2" y="2.8" width="11.6" height="18.4" rx="2.4"/><path d="M12 7.6v6.2M9.4 11.4 12 14l2.6-2.6"/></svg>',
    format: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6.4h16M7 12h10M10 17.6h4"/></svg>',
    /* the subject templates: three stacked sheets, the top one whole - a set of starting points, not a page */
    tpl: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2 20.6 7.6 12 12 3.4 7.6z"/><path d="M4.4 12.2 12 16l7.6-3.8"/><path d="M4.4 16.2 12 20l7.6-3.8"/></svg>'
  };

  /* ONE LIST OF THE COMMANDS, WITH THE KEYS. This is the only place the phone and the lesson get their words from, so
     a student reads "Ctrl+/ - تعليق" on the phone and the same line in the lesson, and the row runs the same command
     the key runs. */
  /* ---------- THE COMMANDS: ONE TABLE, THREE READERS ----------
     He asked twice for VS Code's shortcuts on this screen, and on 2026-12-27 named Spck editor beside them:
     «كل اختصارات الكيبورد اللي بتشتغل في vs code و spck editor يشتغلو في شاشة كود الحياة». The two lists disagree in
     three places - Ctrl+D is "add selection to next match" in VS Code and "duplicate line" in Spck, Ctrl+G is
     "go to line" against "find next", Ctrl+L is "select line" against "go to line" - and where they disagree this
     table takes VS Code's binding, because its list is the longer one, its binding is what the lesson teaches, and
     Spck's duplicate line is still here on Shift+Alt+Down, which is VS Code's own copy-line-down.

     THE TABLE IS THE ONLY PLACE A COMMAND IS DEFINED. The keyboard turns a key press into a signature and looks it up
     here; the phone's list draws its rows from here; both call exec(id). A command therefore cannot mean one thing
     under a key and another under a thumb - which is exactly what the old pair of implementations (a keydown handler
     and a runCmd switch) had already started to do, with the phone's list carrying six of the ten commands.

     NO BINDING IS A BARE CHARACTER. Every key below needs Ctrl, Cmd or Alt, so a letter, an Arabic letter or a
     shortcut-less keystroke can never trip a command while somebody types. The one exception is F3, which types
     nothing either. */
  const CMDS = [
    { id: "undo", keys: ["ctrl+z"], n: { ar: "تراجع", en: "Undo", fr: "Annuler" } },
    { id: "redo", keys: ["ctrl+shift+z", "ctrl+y"], n: { ar: "إعادة", en: "Redo", fr: "Rétablir" } },
    { id: "comment", keys: ["ctrl+/"], n: { ar: "تعليق السطر", en: "Comment line", fr: "Commenter la ligne" } },
    { id: "blockcomment", keys: ["shift+alt+a"], n: { ar: "تعليق الكتلة", en: "Block comment", fr: "Commentaire de bloc" } },
    { id: "dup", keys: ["shift+alt+arrowdown", "ctrl+shift+alt+arrowdown"], n: { ar: "نسخ السطر لتحت", en: "Copy line down", fr: "Copier la ligne en bas" } },
    { id: "dupup", keys: ["shift+alt+arrowup", "ctrl+shift+alt+arrowup"], n: { ar: "نسخ السطر لفوق", en: "Copy line up", fr: "Copier la ligne en haut" } },
    { id: "down", keys: ["alt+arrowdown"], n: { ar: "سطر لتحت", en: "Move line down", fr: "Descendre la ligne" } },
    { id: "up", keys: ["alt+arrowup"], n: { ar: "سطر لفوق", en: "Move line up", fr: "Monter la ligne" } },
    { id: "delline", keys: ["ctrl+shift+k"], n: { ar: "امسح السطر", en: "Delete line", fr: "Supprimer la ligne" } },
    { id: "selline", keys: ["ctrl+l"], n: { ar: "حدّد السطر", en: "Select line", fr: "Sélectionner la ligne" } },
    { id: "above", keys: ["ctrl+shift+enter"], n: { ar: "سطر جديد فوق", en: "Insert line above", fr: "Ligne au-dessus" } },
    { id: "below", keys: ["ctrl+alt+enter"], n: { ar: "سطر جديد تحت", en: "Insert line below", fr: "Ligne en dessous" } },
    { id: "indent", keys: ["ctrl+]", "tab"], n: { ar: "زود المسافة", en: "Indent", fr: "Indenter" } },
    { id: "outdent", keys: ["ctrl+[", "shift+tab"], n: { ar: "قلّل المسافة", en: "Outdent", fr: "Désindenter" } },
    { id: "mnext", keys: ["ctrl+d"], n: { ar: "حدّد الظهور اللي بعده", en: "Add next occurrence", fr: "Occurrence suivante" } },
    { id: "mall", keys: ["ctrl+shift+l", "ctrl+f2"], n: { ar: "حدّد كل الظهور", en: "Select all occurrences", fr: "Toutes les occurrences" } },
    { id: "mup", keys: ["ctrl+alt+arrowup"], n: { ar: "مؤشر زيادة فوق", en: "Add cursor above", fr: "Curseur au-dessus" } },
    { id: "mdown", keys: ["ctrl+alt+arrowdown"], n: { ar: "مؤشر زيادة تحت", en: "Add cursor below", fr: "Curseur en dessous" } },
    { id: "suggest", keys: ["ctrl+space"], n: { ar: "اقتراحات", en: "Suggestions", fr: "Suggestions" } },
    { id: "format", keys: ["shift+alt+f", "alt+f"], n: { ar: "نسّق الملف", en: "Format document", fr: "Formater" } },
    { id: "find", keys: ["ctrl+f"], n: { ar: "بحث", en: "Find", fr: "Rechercher" } },
    { id: "replace", keys: ["ctrl+h"], n: { ar: "بحث واستبدال", en: "Find and replace", fr: "Rechercher et remplacer" } },
    { id: "findnext", keys: ["f3"], n: { ar: "النتيجة اللي بعدها", en: "Find next", fr: "Suivant" } },
    { id: "findprev", keys: ["shift+f3"], n: { ar: "النتيجة اللي قبلها", en: "Find previous", fr: "Précédent" } },
    { id: "goto", keys: ["ctrl+g"], n: { ar: "روح للسطر", en: "Go to line", fr: "Aller à la ligne" } },
    { id: "palette", keys: ["ctrl+shift+p", "f1", "ctrl+k"], n: { ar: "كل الأوامر", en: "All commands", fr: "Toutes les commandes" } },
    { id: "files", keys: ["ctrl+b"], n: { ar: "الملفات", en: "Files", fr: "Fichiers" } },
    { id: "save", keys: ["ctrl+s"], n: { ar: "حفظ", en: "Save", fr: "Enregistrer" } },
    { id: "run", keys: ["ctrl+enter"], n: { ar: "شغّل", en: "Run", fr: "Exécuter" } }
  ];
  /* the first binding wins, so the canonical key of a command is the one its row shows */
  const KEYMAP = {};
  CMDS.forEach((c) => c.keys.forEach((k) => { if (!KEYMAP[k]) KEYMAP[k] = c.id; }));
  const cmdOf = (id) => CMDS.find((c) => c.id === id) || null;
  const uiLang = () => String(document.documentElement.lang || "ar").slice(0, 2);
  const nm = (c) => (c && c.n && (c.n[uiLang()] || c.n.ar || c.n.en)) || (c && c.id) || "";
  /* the key a row shows, in the shape a keyboard has it: Ctrl + Shift + Z, Alt + ↓ */
  const KEYLABEL = { arrowup: "↑", arrowdown: "↓", arrowleft: "←", arrowright: "→", space: "Space", enter: "Enter",
    tab: "Tab", backspace: "Backspace", delete: "Delete", escape: "Esc", home: "Home", end: "End" };
  function pretty(sig) {
    return sig.split("+").map((p) => {
      if (p === "ctrl") return "Ctrl";
      if (p === "shift") return "Shift";
      if (p === "alt") return "Alt";
      if (KEYLABEL[p]) return KEYLABEL[p];
      return p.length === 1 ? p : p.toUpperCase();
    }).join(" + ");
  }
  /* A KEY PRESS AS ONE STRING. Ctrl and Cmd are the same modifier here, because the app runs in a WebView on a
     phone, in Electron on a computer and in a browser on both, and a student should not have to know which one
     they are on. Shift is part of the signature only when it changes the meaning, which it does for every entry
     in the table that names it. */
  /* THE POSITION ON THE KEYBOARD, NOT THE LETTER THE LAYOUT PRODUCES. This table is full of letter chords - ctrl+z,
     ctrl+f, ctrl+d - and they were read from ev.key, so on an Arabic keyboard ctrl+z arrives as "ctrl+ئ" and NOT ONE
     of them fires. Measured 2026-12-28 on the room page: the login screen inserted "ي" for a U press, which is the same
     fault one layer up in the update shortcut. ev.code is the physical key and is the same under every layout; ev.key
     stays as the fallback for a WebView that reports no code. */
  const CODE_KEY = (code) => {
    if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
    if (/^Digit[0-9]$/.test(code)) return code.slice(5);
    if (/^F([1-9]|1[0-2])$/.test(code)) return code.toLowerCase();
    return ({ Slash: "/", Backslash: "\\", BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'",
      Comma: ",", Period: ".", Minus: "-", Equal: "=", Backquote: "`", Space: "space",
      ArrowUp: "arrowup", ArrowDown: "arrowdown", ArrowLeft: "arrowleft", ArrowRight: "arrowright",
      Enter: "enter", Tab: "tab", Backspace: "backspace", Delete: "delete", Escape: "escape",
      Home: "home", End: "end", PageUp: "pageup", PageDown: "pagedown" })[code] || "";
  };
  function sigOf(ev) {
    const raw = ev.key || "";
    let k = CODE_KEY(String(ev.code || ""));
    if (!k) k = raw === " " ? "space" : raw.toLowerCase();
    const parts = [];
    if (ev.ctrlKey || ev.metaKey) parts.push("ctrl");
    if (ev.shiftKey) parts.push("shift");
    if (ev.altKey) parts.push("alt");
    parts.push(k);
    return parts.join("+");
  }
  /* ---- the document, and the two ways a command may change it ----
     setDoc records an undo step; setRaw does not, because undo and redo write the document while reading the stack
     they would otherwise clear. Both go through write(), so the file in storage, the colours and the gutter move with
     the text - a command that only moved the caret could claim an edit it never made. */
  function doc() {
    const ta = el.ta;
    if (!ta || ta.disabled) return null;
    const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
    const start = v.lastIndexOf("\n", a - 1) + 1;
    let end = v.indexOf("\n", b); if (end < 0) end = v.length;
    return { ta, v, a, b, start, end, lines: v.slice(start, end).split("\n") };
  }
  function setRaw(value, caret, caretEnd) {
    const ta = el.ta;
    ta.value = value;
    const at = Math.max(0, Math.min(caret, value.length));
    const to = caretEnd == null ? at : Math.max(at, Math.min(caretEnd, value.length));
    ta.selectionStart = at; ta.selectionEnd = to;
    write(state().active, value); paint(); count(); suggest();
  }
  function setDoc(value, caret, caretEnd) {
    const p0 = state().active;
    if (!history[p0]) history[p0] = { past: [], future: [] };
    history[p0].past.push(el.ta.value);
    if (history[p0].past.length > 50) history[p0].past.shift();
    history[p0].future.length = 0;
    setRaw(value, caret, caretEnd);
  }

  /* ---- MORE THAN ONE CARET ----
     The lesson used to say this editor had none, and it said so because it was true. It is true no longer: Ctrl+D
     collects the next occurrence, Ctrl+Shift+L collects all of them, Ctrl+Alt+Up/Down put a caret on the line above or
     below, and while more than one is live the typed character, Backspace, Delete, Enter and Tab are applied to every
     one of them. A textarea holds a single selection, so the extra ones are drawn in their own layer at the same font
     metrics - the same technique the indent guides already use - and the native selection keeps the last one, which is
     the one the keyboard is attached to. Escape drops back to one. */
  let multi = null;
  function clearMulti() { multi = null; if (el.sel) el.sel.innerHTML = ""; }
  function multiSet(ranges, primary) {
    const seen = {};
    const list = [];
    ranges.forEach((r) => {
      const s = Math.max(0, Math.min(r.s, r.e)), e = Math.max(r.s, r.e);
      const k = s + ":" + e;
      if (seen[k]) return;
      seen[k] = 1; list.push({ s, e });
    });
    list.sort((x, y) => x.s - y.s);
    if (list.length < 2) { clearMulti(); return list.length === 1 ? list : []; }
    multi = { ranges: list, primary: Math.max(0, Math.min(primary == null ? list.length - 1 : primary, list.length - 1)) };
    const p = list[multi.primary];
    el.ta.selectionStart = p.s; el.ta.selectionEnd = p.e;
    paintMulti();
    return list;
  }
  let CW = 0;
  function charW() {
    if (CW) return CW;
    const ta = el.ta;
    if (!ta) return 7.2;
    const cs = getComputedStyle(ta);
    const sp = document.createElement("span");
    sp.style.cssText = "position:absolute;visibility:hidden;white-space:pre;font:" + cs.font + ";letter-spacing:0";
    sp.textContent = "MMMMMMMMMM";
    document.body.appendChild(sp);
    CW = sp.getBoundingClientRect().width / 10;
    document.body.removeChild(sp);
    return CW || 7.2;
  }
  /* a column is a count of character cells, and a tab advances to the next multiple of two, which is what the
     editor's tab-size draws */
  function colOf(line, n) {
    let col = 0;
    for (let i = 0; i < n && i < line.length; i++) col += line[i] === "\t" ? 2 - (col % 2) : 1;
    return col;
  }
  function paintMulti() {
    if (!el.sel) return;
    if (!multi || multi.ranges.length < 2) { el.sel.innerHTML = ""; return; }
    const ta = el.ta, v = ta.value, cw = charW();
    const cs = getComputedStyle(ta);
    const lh = parseFloat(cs.lineHeight) || 20;
    const padL = parseFloat(cs.paddingLeft) || 10, padT = parseFloat(cs.paddingTop) || 8;
    const sx = ta.scrollLeft, sy = ta.scrollTop;
    const lines = v.split("\n");
    const offs = [0];
    for (let i = 0; i < lines.length; i++) offs.push(offs[i] + lines[i].length + 1);
    const where = (idx) => {
      const at = Math.max(0, Math.min(idx, v.length));
      let li = lines.length - 1;
      for (let i = 0; i < lines.length; i++) {
        if (at <= offs[i] + lines[i].length) { li = i; break; }
      }
      return { li, col: colOf(lines[li], at - offs[li]) };
    };
    let html = "";
    multi.ranges.forEach((r, i) => {
      const p1 = where(r.s), p2 = where(r.e);
      const cls = "ws-mark" + (i === multi.primary ? " on" : "");
      const box = (li, c1, c2) => {
        const w = Math.max(c2 - c1, 0) * cw;
        const left = padL + c1 * cw - sx, top = padT + li * lh - sy;
        return `<i class="${cls}" style="left:${left.toFixed(1)}px;top:${top.toFixed(1)}px;width:${(w || 2).toFixed(1)}px;height:${lh.toFixed(1)}px"></i>`;
      };
      if (p1.li === p2.li) html += box(p1.li, p1.col, p2.col);
      else {
        html += box(p1.li, p1.col, colOf(lines[p1.li], lines[p1.li].length));
        for (let li = p1.li + 1; li < p2.li; li++) html += box(li, 0, colOf(lines[li], lines[li].length));
        html += box(p2.li, 0, p2.col);
      }
    });
    el.sel.innerHTML = html;
  }
  /* ONE EDIT, APPLIED TO EVERY CARET. The ranges are walked from the end of the document backwards so an edit at one
     caret cannot move the offsets of the ones before it. */
  function applyMulti(kind, text) {
    if (!multi || multi.ranges.length < 2) return false;
    let v = el.ta.value;
    const out = [];
    const list = multi.ranges.slice().sort((x, y) => y.s - x.s);
    list.forEach((r) => {
      let s = r.s, e = r.e, ins = "";
      if (kind === "insert") ins = text;
      else if (kind === "back") {
        if (s === e) { if (s > 0) s -= 1; }
        ins = "";
      } else if (kind === "del") {
        if (s === e) e = Math.min(v.length, e + 1);
        ins = "";
      } else if (kind === "line") ins = "\n";
      else if (kind === "tab") ins = INDENT;
      v = v.slice(0, s) + ins + v.slice(e);
      out.push({ s: s + ins.length, e: s + ins.length });
    });
    out.sort((x, y) => x.s - y.s);
    multi = { ranges: out, primary: out.length - 1 };
    setDoc(v, out[out.length - 1].s);
    paintMulti();
    return true;
  }

  /* ---- THE COMMANDS THEMSELVES ---- */
  /* THE THUMB BAR LIVES ON THE BODY, NOT IN THE CARD. Inside the card a fixed element is positioned against the
     editor, so the bar landed across the card's own hint line instead of the keyboard's edge (measured at 390x844 on
     2026-12-27). One element on the body, made once, is the only way a fixed bar is fixed to the viewport; its five
     buttons carry the same command ids and call the same exec() the keys call. */
  function mountQuick() {
    let bar = document.getElementById("wsQuick");
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = "wsQuick"; bar.className = "ws-quick"; bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", t("ws_cmd_title"));
    /* the command's id is not the icon's name: comment draws the two slashes, delline the bin */
    const ICON_OF = { undo: "undo", comment: "slash", dup: "copy", delline: "trash", palette: "keys" };
    bar.innerHTML = ["undo", "comment", "dup", "delline", "palette"].map((id) => {
      const c = cmdOf(id);
      return `<button type="button" class="ws-q" data-wscmd="${id}" aria-label="${esc(nm(c))}" title="${esc(pretty(c.keys[0]))}">${QICON[ICON_OF[id]] || QICON.keys}</button>`;
    }).join("");
    /* a press here must not take the caret out of the editor, or the bar would close under the thumb that pressed it */
    bar.addEventListener("pointerdown", (ev) => ev.preventDefault());
    bar.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-wscmd]");
      if (!b) return;
      ev.stopPropagation();
      exec(b.dataset.wscmd);
      if (el.ta && !el.ta.disabled) el.ta.focus();
    });
    document.body.appendChild(bar);
    return bar;
  }
  function openPalette() {
    const list = document.getElementById("wsKeys");
    const btn = document.querySelector("[data-wskeys]");
    if (!list) return;
    list.hidden = false;
    if (btn) btn.setAttribute("aria-expanded", "true");
    const f = document.getElementById("wsKeyFilter");
    if (f) { f.value = ""; filterRows(""); f.focus(); try { f.select(); } catch (e) {} }
  }
  function filterRows(q) {
    const list = document.getElementById("wsKeys");
    if (!list) return;
    const needle = String(q || "").trim().toLowerCase();
    let shown = 0;
    [...list.querySelectorAll("[data-wscmd]")].forEach((row) => {
      /* a command is found by its name in any of the app's three languages, or by the keys it is bound to */
      const hay = ((row.getAttribute("data-wsnames") || "") + " " + row.textContent).toLowerCase();
      const hit = !needle || hay.indexOf(needle) >= 0;
      row.hidden = !hit;
      if (hit) shown++;
    });
    const none = list.querySelector(".ws-nocmd");
    if (none) none.hidden = shown > 0;
  }
  function toggleFiles() {
    const sec = document.getElementById("ws");
    if (!sec) return;
    const open = !sec.classList.contains("hide-files");
    sec.classList.toggle("hide-files", open);
    const btn = document.querySelector("[data-wsfiles]");
    if (btn) btn.setAttribute("aria-expanded", open ? "false" : "true");
  }
  function findBar(which) {
    if (!el.bar) return;
    el.bar.hidden = false;
    const f = which === "replace" ? (el.rep || el.find) : el.find;
    if (f) { f.focus(); try { f.select(); } catch (e) {} }
  }
  function findStep(dir) {
    if (!el.find || !el.find.value) {
      const ta = el.ta;
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (sel && el.find && el.bar) { el.find.value = sel; el.bar.hidden = false; count(); }
    }
    if (!el.find || !el.find.value) return;
    dir < 0 ? findPrev() : findNext();
  }

  function exec(id) {
    const keepMulti = id === "mnext" || id === "mall" || id === "mup" || id === "mdown";
    if (!keepMulti) clearMulti();
    const d = doc();
    if (!d) return;
    const { ta, v, a, b, start, end, lines } = d;
    const fam = famOf(langOf(state().active));
    const put = (value, caret, caretEnd) => setDoc(value, caret, caretEnd);
    const lineOf = (idx) => v.slice(0, idx).split("\n").length - 1;

    if (id === "undo" || id === "redo") {
      const p0 = state().active;
      if (!history[p0]) history[p0] = { past: [], future: [] };
      const h = history[p0];
      if (id === "redo") {
        const next = h.future.pop();
        if (next == null) return;
        h.past.push(ta.value);
        setRaw(next, next.length);
      } else {
        const prev = h.past.pop();
        if (prev == null) return;
        h.future.push(ta.value);
        setRaw(prev, prev.length);
      }
      return;
    }
    if (id === "comment" || (id === "blockcomment" && fam === "hash")) {
      /* Python, Ruby, Bash and R have no block comment, so Shift+Alt+A does what Ctrl+/ does there rather than
         inserting a marker the language does not know. */
      const mark = fam === "hash" ? "# " : "// ";
      const all = lines.every((l) => !l.trim() || l.trimStart().startsWith(mark.trim()));
      const out = lines.map((l) => (!l.trim() ? l : all ? l.replace(mark.trim() + " ", "").replace(mark.trim(), "") : mark + l)).join("\n");
      put(v.slice(0, start) + out + v.slice(end), start, start + out.length);
      return;
    }
    if (id === "blockcomment") {
      const open = fam === "markup" ? "<!-- " : "/* ", close = fam === "markup" ? " -->" : " */";
      const sel = v.slice(a, b);
      const wrapped = open + sel + close;
      const already = sel.startsWith(open.trim()) && sel.endsWith(close.trim());
      if (already) {
        const inner = sel.slice(open.trim().length, sel.length - close.trim().length);
        put(v.slice(0, a) + inner + v.slice(b), a, a + inner.length);
      } else {
        put(v.slice(0, a) + wrapped + v.slice(b), a, a + wrapped.length);
      }
      return;
    }
    if (id === "dup" || id === "dupup") {
      const out = lines.concat(lines).join("\n");
      const at = id === "dup" ? start + out.length : start + lines.join("\n").length + 1;
      put(v.slice(0, start) + out + v.slice(end), at);
      return;
    }
    if (id === "up" || id === "down") {
      if (id === "down") {
        const nextEnd = v.indexOf("\n", end + 1);
        if (nextEnd < 0) return;
        const next = v.slice(end + 1, nextEnd);
        const out = next + "\n" + lines.join("\n");
        put(v.slice(0, start) + out + v.slice(nextEnd), start + out.length);
      } else {
        const prevStart = v.lastIndexOf("\n", start - 2) + 1;
        if (prevStart === start) return;
        const prev = v.slice(prevStart, start - 1);
        const out = lines.join("\n") + "\n" + prev;
        put(v.slice(0, prevStart) + out + v.slice(end), prevStart + out.length);
      }
      return;
    }
    if (id === "delline") {
      /* the whole line goes, with its newline: the last line has none, so the newline before it goes instead */
      if (end < v.length) { put(v.slice(0, start) + v.slice(end + 1), Math.min(start, v.length - (end + 1 - start))); }
      else if (start > 0) { put(v.slice(0, start - 1), start - 1); }
      else { put("", 0); }
      return;
    }
    if (id === "selline") {
      if (end < v.length) { ta.setSelectionRange(start, end + 1); } else { ta.setSelectionRange(start, end); }
      return;
    }
    if (id === "above" || id === "below") {
      const ind = (/^[ \t]*/.exec(lines[0]) || [""])[0];
      if (id === "below") {
        const at = end;
        const add = "\n" + ind;
        put(v.slice(0, at) + add + v.slice(at), at + add.length);
      } else {
        const add = ind + "\n";
        put(v.slice(0, start) + add + v.slice(start), start + ind.length);
      }
      return;
    }
    if (id === "indent" || id === "outdent") {
      const out = id === "indent"
        ? lines.map((l) => INDENT + l).join("\n")
        : lines.map((l) => l.replace(/^ {1,2}|^\t/, "")).join("\n");
      /* THE BLOCK STAYS SELECTED. VS Code keeps the selection after an indent, which is what makes Shift+Tab act on
         the lines Tab has just moved; a bare caret here meant the outdent hit one line and the pair was useless. */
      put(v.slice(0, start) + out + v.slice(end), start, start + out.length);
      return;
    }
    if (id === "mnext" || id === "mall") {
      const sel = v.slice(a, b);
      const word = sel || (/[A-Za-z0-9_$\u0600-\u06FF]+/.exec(v.slice(a)) || [""])[0];
      if (!word) return;
      const base = multi && multi.ranges.length ? multi.ranges.slice() : [{ s: a, e: a + (sel ? 0 : word.length) }];
      const hits = [];
      let at = v.indexOf(word, 0);
      while (at >= 0) { hits.push({ s: at, e: at + word.length }); at = v.indexOf(word, at + word.length); }
      if (!hits.length) return;
      if (id === "mall") { multiSet(hits, 0); return; }
      const last = base[base.length - 1];
      const next = hits.find((h) => h.s >= Math.max(last.e, last.s + 1)) || hits[0];
      multiSet(base.concat([next]), base.length);
      return;
    }
    if (id === "mup" || id === "mdown") {
      const base = multi && multi.ranges.length ? multi.ranges.slice() : [{ s: a, e: b }];
      const lead = id === "mdown" ? base[base.length - 1] : base[0];
      const li = lineOf(lead.s);
      const target = id === "mdown" ? li + 1 : li - 1;
      const all = v.split("\n");
      if (target < 0 || target >= all.length) return;
      const col = colOf(all[li], lead.s - (li ? all.slice(0, li).join("\n").length + 1 : 0));
      let idx = target === 0 ? 0 : all.slice(0, target).join("\n").length + 1;
      idx += Math.min(col, all[target].length);
      multiSet(base.concat([{ s: idx, e: idx }]), base.length);
      return;
    }
    if (id === "suggest") { suggest(); return; }
    if (id === "format") { formatAll(); return; }
    if (id === "find") { findBar("find"); return; }
    if (id === "replace") { findBar("replace"); return; }
    if (id === "findnext") { findStep(1); return; }
    if (id === "findprev") { findStep(-1); return; }
    if (id === "goto") {
      naming = "goto"; render();
      const box = document.getElementById("wsNewName");
      if (box) { box.focus(); try { box.select(); } catch (e) {} }
      return;
    }
    if (id === "palette") { openPalette(); return; }
    if (id === "files") { toggleFiles(); return; }
    if (id === "save") {
      const w = document.querySelector(".ws-where");
      if (w) {
        const was = w.textContent;
        w.textContent = t("ws_saved");
        setTimeout(() => { w.textContent = was; }, 1200);
      }
      return;
    }
    if (id === "run") { run(); return; }
  }
  /* THE EDITOR'S HEIGHT IS A WHOLE NUMBER OF LINES. Measured 2026-12-25 on the installed package: the code area ended
     half way through a line and the closing brace under console.log(i * i) was sliced. A height that is not a multiple
     of the line height always slices one, so the code area is rounded down to the nearest whole line after layout. */
  function fitLines() {
    const code = document.querySelector(".ws .ws-code");
    const ta = document.querySelector(".ws .ws-ta");
    if (!code || !ta) return;
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
    const pad = 16;                                   // the 8px padding above and below the text
    /* MEASURE THE LAYOUT, NOT THE LAST MEASUREMENT. The height this function pins was the height it then measured on
       the next resize, so a window that changed size kept the old number and the code ran under the hint - measured
       on 2026-12-27 by turning a 1280x900 render into a 390x844 one: two and a half lines of code with the card's own
       footer drawn across line three. Clearing the pin first makes every measurement a measurement of the layout. */
    code.style.height = "";
    code.style.flex = "";
    /* AND WHAT IS LEFT IS THE COLUMN'S, NOT THE CODE'S OWN LAST HEIGHT. The code sits under the find bar and the thumb
       bar, and both of those can open or close after this ran; the space it may use is the column's height minus
       whatever its siblings currently occupy, which is the only number that stays true when a bar appears. */
    const col = code.parentElement;
    const taken = col ? [...col.children].reduce((sum, c) => (c === code || c.hidden ? sum : sum + c.getBoundingClientRect().height), 0) : 0;
    let avail = (col ? col.getBoundingClientRect().height : code.getBoundingClientRect().height) - taken;
    /* AND NEVER PAST THE CARD'S OWN FOOTER. Measured 2026-12-27 at 390x844 with the update banner on screen: the card
       was 204px, the column 172, the thumb bar 49, and the code was pinned 22px taller than the space left - so line
       three of the file had the card's own hint drawn across it. The hint's top edge is the hard limit. */
    const cardEl = code.closest(".ws");
    const hintEl = cardEl ? cardEl.querySelector(".ws-hint") : null;
    if (hintEl) avail = Math.min(avail, hintEl.getBoundingClientRect().top - code.getBoundingClientRect().top);
    if (avail < lh) return;
    const lines = Math.max(2, Math.floor((avail - pad) / lh));
    /* an explicit height on a flex item is only its basis - the item grows back to fill the line and the slice returns.
       Pinning the flex shorthand is what makes the number stick. */
    code.style.flex = "0 0 auto";
    code.style.height = (lines * lh + pad) + "px";
  }
  window.addEventListener("resize", () => requestAnimationFrame(fitLines));

  /* THE SAME COMMANDS THE KEYS ISSUE, for the touchscreen: each does what its key does, through the same steps, so the
     phone and the desk cannot drift into two behaviours under one name. */
  /* THE THUMB BAR'S MARKS. A command on a phone is reached by a mark, not by a word that has to fit in 40px in
     three languages; the word is in the aria-label and the key is in the title, so a screen reader and a pointer both
     get it. */
  const QICON = {
    undo: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 14.5 4.5 9.5l5-5"/><path d="M4.5 9.5h9a5.5 5.5 0 0 1 0 11H8"/></svg>',
    slash: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M9.5 4 7 20"/><path d="M17 4l-2.5 16"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7 7.5 20h9L17.5 7"/></svg>',
    keys: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2.2"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6 13.4h.01M9.5 13.4h.01M13 13.4h.01M16.5 13.4h.01M7.5 16.2h9"/></svg>'
  };

  /* ONE LIST OF THE COMMANDS, DRAWN FROM THE TABLE. The phone reads this, the lesson's table says the same thing, and
     the row it draws calls exec() with the command's own id - so the thumb and the keyboard run one implementation and
     cannot drift. It is also what Ctrl+Shift+P and F1 open on a computer, filtered by what is typed in the box, which
     is the only part of VS Code's command palette this editor can honestly have. */
  const NONE_MSG = { ar: "مفيش أمر بالاسم ده", en: "No command by that name", fr: "Aucune commande de ce nom" };
  function keyRows() {
    const rows = CMDS.map((c) => {
      const names = [c.n.ar, c.n.en, c.n.fr].filter(Boolean).join(" | ");
      return `<button type="button" data-wscmd="${c.id}" data-wsnames="${esc(names)}"><kbd>${esc(pretty(c.keys[0]))}</kbd><span>${esc(nm(c))}</span></button>`;
    }).join("");
    return rows + `<div class="ws-nocmd" hidden>${esc(NONE_MSG[uiLang()] || NONE_MSG.ar)}</div>`;
  }
  function card() {
    const s = state();
    /* ONE STATE, ONE SOURCE. This is decided here, before the tab and the hint are drawn: if nothing is open and
       there are files, the first one is what is open. It used to be computed twice - null here, and then the
       editor's wiring opened files()[0] after the tab had already been drawn - which is how two frames came out
       saying «مفيش ملف مفتوح» in the tab and «اختار ملف من عمود الملفات» in the hint while main.js sat on screen.
       A student should never have to work out which part of the card is telling the truth. */
    /* NOTHING IS OPEN MEANS NOTHING IS OPEN. An earlier version of this line adopted files()[0] whenever no tab
       was active, which is how a card ended up with an empty tab row and a file's code in the editor: the tab set
       is what "open" means, and a file that exists on disk is not an open file. */
    const active = s.active && node(s.active) && s.tabs.indexOf(s.active) >= 0 ? s.active : null;
    /* THE SAME RULE AS THE HEADER'S TABS: a basename that appears more than once carries its path, so two files called
       main.js - one of them brought in from the device inside a folder - can be told apart. */
    const tabBase = (p) => p.split("/").pop();
    const tabSeen = {};
    s.tabs.forEach((p) => { const b = tabBase(p); tabSeen[b] = (tabSeen[b] || 0) + 1; });
    const tabLabel = (p) => {
      const b = tabBase(p);
      if (tabSeen[b] === 1) return b;
      const parts = p.split("/");
      for (let k = parts.length - 2; k >= 0; k--) {
        const cand = parts.slice(k).join("/");
        if (!s.tabs.some((q) => q !== p && q.endsWith("/" + cand))) return cand;
      }
      return p;
    };
    const tabs = s.tabs.filter((p) => node(p)).map((p) => {
      const on = p === active ? " on" : "";
      const name = tabLabel(p);
      return `<span class="ws-tab${on}" data-wstab="${esc(p)}">${esc(name)}<b data-wsclosetab="${esc(p)}">×</b></span>`;
    }).join("");
    const l = active ? langOf(active) : null;
    /* COLLAPSED BY DEFAULT. Open, this card is taller than the phone, so the conversation above it gets one
       message before the panel starts. A student opening the room wants the room; the files are one tap away
       and the choice is remembered once it is made. */
    /* ON THE CODE SCREEN THE COLUMN IS THE SCREEN. There is no bar to collapse it with and no remembered
       collapsed state: files belong to the code, so the code screen opens with its files in front of it. The
       bar only exists where the card was a guest, which is no longer anywhere. */
    const onCode = /^#\/code/.test(location.hash);
    const wsOpen = onCode || LS.get("ah.wsopen", false);
    /* THE FILE MANAGER IS BACK ON THE CODE SCREEN, BECAUSE HE SAID SO TWICE. At 10:23 he asked for the first code
       screen back and it was built as one class that hid the files column and the tab strip; at 11:17 he said
       «كل اللي انتشال رجعه تاني» - put back everything that was taken away - so the class is gone, with its rules,
       and this screen draws exactly what it drew on 1.5.247: the column with +ملف, +مجلد, the template picker, the
       list, rename and delete, and the open files as tabs inside the window. Nothing else about the screen moves,
       and nothing new is hidden to make room.

       THE STANDING RULE, IN HIS WORDS: «ومتشيلش اي حاجة من البرنامج» - do not remove anything from the program.
       A control is not deleted to make a screen read cleaner; if something needs more room, the room grows. */
    return `<section class="card ws${wsOpen ? "" : " collapsed"}${onCode ? " onc" : ""}" id="ws">
      ${onCode ? "" : `<div class="ws-bar" data-wstoggle="1" role="button" tabindex="0">
        <span class="lbl">${t("ws_files")}</span>
        <i class="ws-chev">${wsOpen ? "\u25b4" : "\u25be"}</i>
        <span class="sp"></span>
      </div>`}
      <div class="ws-body">
        <!-- THE PHONE GETS THE COLUMN, AS SYMBOLS. His words: «القائمة الجانبية في شاشة الكود على الكمبيوتر تكون موجودة
             في الموبايل بس رموز من فوق». Below 900px the column is display:none (styles.css) and its content was behind
             one folder mark in the tab row; this strip is that content as bare marks above the code, inside the card so
             it clears the status bar, and every mark runs the same handler the column's row runs. -->
        ${onCode ? `<div class="ws-strip" role="toolbar" aria-label="${esc(t("ws_files"))}">
          <button type="button" class="ws-sym" data-wsfiles="1" aria-expanded="false" aria-label="${esc(t("ws_files"))}" title="${esc(t("ws_files"))}">${ICON.files}</button>
          <button type="button" class="ws-sym" data-wsnew="ask" aria-label="${esc(t("ws_new"))}" title="${esc(t("ws_new"))}">${ICON.plus}</button>
          <button type="button" class="ws-sym" data-wsimport="1" aria-label="${esc(t("ws_import"))}" title="${esc(t("ws_import_hint"))}">${ICON.device}</button>
          <button type="button" class="ws-sym" data-wsformat="1" aria-label="${esc(t("format_code"))}" title="${esc(t("format_code"))}">${ICON.format}</button>
          ${(() => {
            /* THE SUBJECT TEMPLATES ARE REACHABLE FROM THIS SCREEN. Measured 2026-12-30: the column's own controls are
               not drawn on the code screen at either width (.ws.onc .ws-acts is display:none), so the template list was
               in the markup and no thumb or pointer could open it. It is the fifth bare mark, and its list is the app's
               own panel - the same rows, the theme's surface, no system sheet. */
            const tp = (window.CODE && CODE.templates) || [];
            if (!tp.length) return "";
            const l2 = String(document.documentElement.lang || "ar").slice(0, 2);
            const its = tp.map((x) => ({ v: String(x.id), label: String((x.name && (x.name[l2] || x.name.ar)) || x.id) }));
            return pickerHTML("wsTplStrip", "ws-tpl-pick strip", its, "", t("ws_template"), ICON.tpl);
          })()}
        </div>` : ""}
        <div class="ws-tree">
          <div class="ws-col-h"><span class="lbl">${t("ws_files")}</span><i class="ws-chev" data-wstoggle="1" role="button" tabindex="0">\u25b4</i></div>
          <div class="ws-acts">
            <!-- ONE CONTROL FOR MAKING SOMETHING, NOT THREE. He said the flow was too many buttons at equal weight -
                 «عايزين نختصر الازرار» - so +ملف, +مجلد and من الجهاز are one press now, and the panel it opens asks
                 the two things they were really asking: where it lives, then from the device or empty. The device
                 fill did not go away; it is the default inside that panel. -->
            <button class="btn-sm" data-wsnew="ask">${t("ws_new")}</button>
            <!-- نَسّق: the old build's format button, which re-indented the whole file on demand. The editor already
                 re-indents what is pasted; this is the same re-indent asked for on the file that is already there. -->
            <button class="btn-sm ghost" data-wsformat="1" title="${esc(t("format_code"))}" aria-label="${esc(t("format_code"))}">${esc(t("format_code"))}</button>
            ${(() => { const tp = (window.CODE && CODE.templates) || [];
              if (!tp.length) return "";
              /* «قوالب لكل مادة» - one control, and choosing a subject adds that subject's starting files. A select
                 rather than five more buttons: the column is 196 wide on a computer and 108 on a phone, and five
                 more stacked buttons would be the whole column. */
              /* THE LIST IS DRAWN HERE, NOT BY THE OPERATING SYSTEM. Measured 2026-12-30: a native <select> opens
                 the system's own sheet - white in the dark theme, the system font - and nothing in the stylesheet
                 reaches it, because the open list is not in the document. The rows are the same rows; the panel is
                 the theme's. The control shows the word for "template" again after a choice, because this is an
                 action rather than a setting: it says what pressing it does. */
              const lang2 = String(document.documentElement.lang || "ar").slice(0, 2);
              const items = [{ v: "", label: t("ws_template") }].concat(tp.map((x) => ({
                v: String(x.id),
                label: String((x.name && (x.name[lang2] || x.name.ar)) || x.id),
              })));
              return pickerHTML("wsTpl", "ws-tpl-pick", items, "", t("ws_template")); })()}
            ${onCode ? "" : (() => { const can = !!(state().active && node(state().active)); /* THE RUN CONTROL IS A SYMBOL, NOT A WORD. He asked for it twice - «وخلي تشغيل برمز فقط» - and it is the
               screen's standing rule: a control says what it does with a mark, not with a word that has to fit in a
               46px column in two languages. The label does not disappear, it moves to where a screen reader reads
               it: title for the pointer, aria-label for the assistive tree. */
            return `<button class="run" id="wsRun"${can ? "" : ' disabled aria-disabled="true"'} title="${can ? t("run") : t("ws_no_file")}" aria-label="${can ? t("run") : t("ws_no_file")}">${I.play}</button>`; })()}
            <!-- ON THE CODE SCREEN THE RUN CONTROL IS IN THE HEADER, BESIDE THE LANGUAGES («زر التشغيل يبقى زجاجي
                 والأفضل يبقى جنب اختيار اللغة», 2026-12-24). This column keeps it on every other screen, where the
                 workspace is a panel inside a lesson and the header belongs to the lesson. One id either way, so
                 run() adds .busy to whichever one is drawn. -->
          </div>
          ${naming ? newPanelHTML() : ""}
          ${confirming ? `<div class="ws-del" role="alertdialog" aria-label="${esc(t("ws_del_ask").replace("{name}", confirming.split("/").pop()))}">
            <span class="ws-del-q">${esc(t("ws_del_ask").replace("{name}", confirming.split("/").pop()))}</span>
            <button class="btn-sm stop" data-wsdelok="1">${esc(t("ws_del_yes"))}</button>
            <button class="btn-sm" data-wsdelcancel="1">${esc(t("ws_del_no"))}</button>
          </div>` : ""}
          <div class="ws-list">${treeHTML(buildTree(), 0)}</div>
          ${(() => {
            /* WHERE THE CODE GOES, SAID IN THE EDITOR AND NOT ONLY IN A LEGAL PAGE. Fourteen of the seventeen
               languages are sent to the centre's server to run, because a phone cannot run them; the other three
               run here. A student should not have to open a privacy page to learn that, and the one most likely to
               paste something they should not is the one who never will. The line is derived from the language the
               editor is on, so it cannot drift from what the run button does. */
            /* THE EXPLAINER PARAGRAPH IS OUT OF THE COLUMN. He asked for fewer, quieter controls there and main
               named the prose as part of the noise: a column that explains itself next to its buttons is the
               interface apologising for itself. The same sentence is not lost - the card's own foot line
               (.ws-hint, built from the same language mode) still says where the code runs, and the strip has no
               room for it at all. */
            return "";
          })()}
          <div class="ws-col-f">${files().length} ${files().length === 1 ? t("ws_file_one") : t("ws_file_many")}</div>
        </div>
        <div class="ws-edit">
          <!-- THE OPEN FILES ARE INSIDE THE WINDOW, WHERE main.js WAS. Measured 2026-12-25: he said the pages belong
               inside the code window, in the slot main.js used to sit in - not in a strip above the window and not in
               the shell's header. This row was removed when the header drew a copy of it; the header's copy is gone
               with the strip, so the row is back where the tabs belong and it is the only one. -->
          <!-- THE KEY MARK IS IN THE ROW, NOT OVER IT. Measured 2026-12-26 at 360x800: this row reported 7px tall while
               holding a 44px button and a tab, so the tab was drawn out of the row and the phone's shortcuts button
               landed on top of it - a control hiding a control, with half a folder icon cut off behind it. The row now
               sizes to its tallest child, the tabs scroll in their own box between the two fixed ends, and nothing is
               laid over anything: [folder] [ open files, scrollable ] [keys]. -->
          <div class="ws-tabs" id="wsTabs"><button class="ws-files" data-wsfiles="1" aria-expanded="false" aria-label="${esc(t("ws_files"))}" title="${esc(t("ws_files"))}">${ICON.files}</button><div class="ws-tabrow">${tabs}</div><button type="button" class="ws-keys" data-wskeys="1" aria-expanded="false" aria-label="${esc(t("ws_cmd_title"))}" title="${esc(t("ws_cmd_title"))}">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5.5" width="20" height="13" rx="2.4"/><path d="M5.6 9.2h.01M8.8 9.2h.01M12 9.2h.01M15.2 9.2h.01M18.4 9.2h.01M5.6 12.2h.01M8.8 12.2h.01M12 12.2h.01M15.2 12.2h.01M18.4 12.2h.01M7.4 15.4h9.2"/></svg>
          </button></div>
          <!-- ONE GLYPH, NOT A STRIP. He asked for VS Code's own shortcuts, and he spent the morning making this
               screen quieter - so the phone does not get a row of Arabic buttons that teaches a different vocabulary.
               It gets one small key mark at the edge of the editor that opens a list of the same commands, each row
               showing the key and its name in the words the lesson uses; tapping the row runs the command. -->
          <div class="ws-keylist" id="wsKeys" hidden><input id="wsKeyFilter" class="ws-keyfilter" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(t("ws_find_ph"))}" aria-label="${esc(t("ws_cmd_title"))}">${keyRows()}</div>


          <!-- THE FIND BAR IS DRAWN, WHICH IT WAS NOT. Ctrl+H and the shortcut list's own «بحث» row both reached
               #wsFindBar, #wsFind and #wsRep, and none of the three existed in the markup - so the command the app
               advertised did nothing at all, and Ctrl+F threw on a null element. The bar sits above the code, where
               a search belongs, and closes back to the editor. -->
          <div class="ws-findbar" id="wsFindBar" hidden>
            <div class="fb-row">
              <input id="wsFind" class="ws-find-in" placeholder="${esc(t("ws_find_ph"))}" autocomplete="off" spellcheck="false" aria-label="${esc(t("ws_find"))}">
              <span class="ws-hits" id="wsCount" aria-live="polite"></span>
              <button type="button" class="btn-sm ghost" data-find="close" aria-label="${esc(t("pic_cancel"))}">&#10005;</button>
            </div>
            <div class="fb-row">
              <input id="wsRep" class="ws-find-in" placeholder="${esc(t("ws_rep_ph"))}" autocomplete="off" spellcheck="false" aria-label="${esc(t("ws_replace"))}">
              <button type="button" class="btn-sm ghost" data-find="next" aria-label="${esc(t("ws_next"))}" title="${esc(t("ws_next"))}">&#8595;</button>
              <button type="button" class="btn-sm ghost" data-find="rep" aria-label="${esc(t("ws_replace"))}" title="${esc(t("ws_replace"))}">&#8644;</button>
              <button type="button" class="btn-sm ghost" data-find="all">${esc(t("ws_replace_all"))}</button>
            </div>
          </div>
          <div class="ws-code" id="wsCode">
            <div class="ws-gutter" id="wsGutter"></div>
            <div class="ws-layer">
              <pre class="ws-guides" id="wsGuides" aria-hidden="true"></pre>
              <div class="ws-sel" id="wsSel" aria-hidden="true"></div>
              <pre class="ws-hl" id="wsHl" aria-hidden="true"></pre>
              <textarea class="ws-ta" id="wsTa" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea>
            </div>
            <div class="ws-sug" id="wsSug" hidden></div>
          </div>
        </div>
      </div>
      <div class="ws-out" id="wsOut" hidden></div>
      <div class="ws-hint">${l ? t(CODE.lang(l).mode === "server" ? "ws_runs_server" : "ws_runs_here") + " · " + CODE.lang(l).name : t("ws_pick")}</div>
    </section>`;
  }

  /* ---- the editor ---- */
  let el = {};
  let sugIdx = 0;
  let sugWords = [];

  /* ---------- formatting: where a line sits IS the block it belongs to ----------
     «عايزين كمان نضيف فورمات لكل مكان في الكود عشان مكانه يتظبط والخطوط تبان عشان كل كود لو جوة كود تاني»
     (2026-12-24). Two halves, kept apart on purpose:
       * the TEXT is re-indented per nesting level when it is pasted and when Enter opens a block, so a block's place
         is its depth;
       * the GUIDES are a layer of their own behind the text, one hairline for each level of the line's own indent,
         so a block inside another block is visible without counting spaces. They are not spans spliced into the
         highlighted line: the highlighter's token spans cross line ends inside comments and strings, so splicing
         would have to cut them, and the bidi isolation the line already has is exactly what must not be touched.
     The indentation changes the FILE, which is the same text the checker lints - there is no composed line here that
     the checker could read instead of the source. */
  function famOf(langId) {
    const id = String(langId || "").toLowerCase();
    if (id === "python" || id === "ruby" || id === "r" || id === "bash") return "hash";
    if (id === "html") return "markup";
    if (id === "sql") return "sql";
    return "clike";
  }
  const INDENT = "  ";
  /* leading whitespace is the only thing this rewrites: a block's place is recomputed, its contents are not touched */
  function reindent(text, langId) {
    const fam = famOf(langId);
    if (fam === "markup" || fam === "sql") return text;
    if (fam === "hash") return text.replace(/\t/g, "    ");
    let depth = 0;
    return text.split("\n").map((line) => {
      const t = line.trim();
      if (!t) return "";
      const leadClosers = (t.match(/^[}\])]+/) || [""])[0].length;
      depth = Math.max(0, depth - leadClosers);
      const out = INDENT.repeat(depth) + t;
      const opens = (t.match(/[{[(]/g) || []).length;
      const closes = (t.match(/[}\])]/g) || []).length;
      depth = Math.max(0, depth + opens - closes);
      return out;
    }).join("\n");
  }

  function paintGuides(text) {
    if (!el.guides) return;
    el.guides.innerHTML = text.split("\n").map((ln) => {
      const m = /^[ \t]*/.exec(ln)[0];
      let cols = 0;
      for (const ch of m) cols += ch === "\t" ? 2 : 1;
      const depth = Math.floor(cols / 2);
      return depth ? "<i></i>".repeat(depth) : "";
    }).join("\n") + "\n";
    el.guides.scrollTop = el.ta ? el.ta.scrollTop : 0;
    el.guides.scrollLeft = el.ta ? el.ta.scrollLeft : 0;
  }

  function paint() {
    const p = state().active;
    const n = p ? node(p) : null;
    if (!el.ta || !n) return;
    const l = langOf(p);
    const text = el.ta.value;
    el.hl.innerHTML = l ? CODE.highlight(text, l) : esc(text) + "\n";
    const lines = text.split("\n").length;
    let g = "";
    for (let i = 1; i <= lines; i++) g += i + "\n";
    el.gutter.textContent = g;
    el.hl.scrollTop = el.ta.scrollTop;
    el.hl.scrollLeft = el.ta.scrollLeft;
    el.gutter.scrollTop = el.ta.scrollTop;
    paintGuides(text);
    if (multi) paintMulti();
  }

  function caretXY() {
    /* a mirror of the text up to the caret, so the completion list opens where the word is rather than at
       the corner of the box: the same font, the same width, the same wrapping off */
    const cs = getComputedStyle(el.ta);
    const mir = document.createElement("div");
    mir.style.cssText = "position:absolute;visibility:hidden;white-space:pre;font:" + cs.font + ";padding:" + cs.padding + ";border:0;left:0;top:0";
    const upto = el.ta.value.slice(0, el.ta.selectionStart);
    mir.textContent = upto.replace(/\n$/, "\n ");
    document.body.appendChild(mir);
    const span = document.createElement("span");
    span.textContent = ".";
    mir.appendChild(span);
    const x = span.offsetLeft - el.ta.scrollLeft;
    const y = span.offsetTop - el.ta.scrollTop;
    document.body.removeChild(mir);
    return { x, y, lh: parseFloat(cs.lineHeight) || 18 };
  }

  function suggest() {
    const p = state().active;
    if (!p || !el.sug) return;
    const upto = el.ta.value.slice(0, el.ta.selectionStart);
    const m = /([A-Za-z_$][\w$]*)$/.exec(upto);
    const prefix = m ? m[1] : "";
    if (prefix.length < 2) { el.sug.hidden = true; sugWords = []; return; }
    const lang = langOf(p);
    const pool = new Set((lang && CODE.keywords(lang)) || []);
    if (lang && GLOBALS[lang]) GLOBALS[lang].split(" ").forEach((w) => w && pool.add(w));
    (el.ta.value.match(/[A-Za-z_$][\w$]{1,}/g) || []).forEach((w) => pool.add(w));
    const words = [...pool].filter((w) => w !== prefix && w.toLowerCase().startsWith(prefix.toLowerCase())).sort().slice(0, 6);
    if (!words.length) { el.sug.hidden = true; sugWords = []; return; }
    sugWords = words;
    sugIdx = 0;
    const pos = caretXY();
    el.sug.innerHTML = words.map((w, i) => `<span class="${i === 0 ? "on" : ""}" data-wssug="${esc(w)}">${esc(w)}</span>`).join("");
    el.sug.style.left = Math.max(2, Math.min(pos.x, el.ta.clientWidth - 150)) + "px";
    el.sug.style.top = Math.max(2, pos.y + pos.lh) + "px";
    el.sug.hidden = false;
  }

  function takeSug(i) {
    const w = sugWords[i];
    if (!w) return;
    const ta = el.ta;
    const upto = ta.value.slice(0, ta.selectionStart);
    const m = /([A-Za-z_$][\w$]*)$/.exec(upto);
    const start = ta.selectionStart - (m ? m[1].length : 0);
    ta.setRangeText(w, start, ta.selectionStart, "end");
    el.sug.hidden = true;
    sugWords = [];
    write(state().active, ta.value);
    paint();
  }

  function matches() {
    if (!el.find) return [];   // the find bar is gone; nothing calls this, and a dead call must not throw
    const q = el.find.value;
    const text = el.ta.value;
    if (!q) return [];
    const out = [];
    let i = text.indexOf(q);
    while (i >= 0 && out.length < 500) { out.push(i); i = text.indexOf(q, i + q.length); }
    return out;
  }
  function count() {
    if (!el.count) return;
    const n = matches().length;
    el.count.textContent = el.find && el.find.value ? n + " " + t("ws_hits") : "";
  }
  function findNext() {
    const ms = matches();
    if (!ms.length) { count(); return; }
    const from = el.ta.selectionEnd;
    const at = ms.find((i) => i >= from);
    const pick = at == null ? ms[0] : at;
    el.ta.focus();
    el.ta.setSelectionRange(pick, pick + el.find.value.length);
    const line = el.ta.value.slice(0, pick).split("\n").length;
    el.ta.scrollTop = Math.max(0, (line - 3) * (parseFloat(getComputedStyle(el.ta).lineHeight) || 18));
    paint();
    count();
  }
  function findPrev() {
    const ms = matches();
    if (!ms.length) { count(); return; }
    const from = el.ta.selectionStart;
    const before = ms.filter((i) => i < from);
    const pick = before.length ? before[before.length - 1] : ms[ms.length - 1];
    el.ta.focus();
    el.ta.setSelectionRange(pick, pick + el.find.value.length);
    const line = el.ta.value.slice(0, pick).split("\n").length;
    el.ta.scrollTop = Math.max(0, (line - 3) * (parseFloat(getComputedStyle(el.ta).lineHeight) || 18));
    paint();
    count();
  }
  function replaceOne() {
    const q = el.find.value;
    if (!q) return;
    const s = el.ta.selectionStart, e = el.ta.selectionEnd;
    if (el.ta.value.slice(s, e) === q) {
      el.ta.setRangeText(el.rep.value, s, e, "end");
      write(state().active, el.ta.value);
      paint();
    }
    findNext();
  }
  function replaceAll() {
    const q = el.find.value;
    if (!q) return;
    el.ta.value = el.ta.value.split(q).join(el.rep.value);
    write(state().active, el.ta.value);
    paint();
    count();
  }

  /* نَسّق: the whole file, re-indented by the same rules that indent a paste. One undo step, written through
     write() so the file on disk and the highlight layer move with the text. */
  function formatAll() {
    const p = state().active;
    const n = p ? node(p) : null;
    if (!n) return;
    const out = reindent(n.t, langOf(p));
    if (out === n.t) return;
    write(p, out);
    if (el.ta) el.ta.value = out;
    paint(); count();
  }

  async function run() {
    const p = state().active;
    const n = p ? node(p) : null;
    if (!n) return;
    const l = langOf(p);
    if (!l) { out(t("ws_no_runner"), false); return; }
    const btn = document.getElementById("wsRun");
    if (btn) btn.classList.add("busy");
    /* the app's own language decides the language the error is explained in - «اشرح الخطأ» is a sentence for the
       person reading it, not for the engine that raised it */
    const r = await CODE.run(l, n.t, window.AH_ROOM_BASE || "", document.documentElement.lang || "ar");
    if (btn) btn.classList.remove("busy");
    if (r && r.ok) {
      if (r.frame) { lastOut = { text: "", ok: true, frame: r.frame, path: state().active }; paintOut(); return; }
      out(r.out || "", true);
    } else {
      out((r && r.err) || t("ws_run_failed"), false);
    }
  }
  function out(text, ok) {
    if (!el.out) return;
    lastOut = { text: String(text == null ? "" : text), ok: !!ok, frame: null, path: state().active };
    paintOut();
    reveal();
  }
  /* THE RESULT IS BROUGHT TO THE PERSON. Measured on the live page 2027-01-01 at 390x844: after a run the console
     sat 77px below the end of the screen, so the last lines were only found by a scroll nobody had a reason to try.
     The view's own scroll-padding-bottom (the bar's band) is what puts it above the bar rather than under it. It is
     called again when the screen is drawn with a result already in hand, because coming back to الكود put the view
     at the top and left the console under the bar again - so a next frame, after the card has its height. */
  function reveal() {
    try { requestAnimationFrame(() => { try { el.out.scrollIntoView({ block: "nearest" }); } catch (e) {} }); } catch (e) {}
  }
  /* ONE PAINTER FOR THE CONSOLE, WHETHER THE RESULT JUST ARRIVED OR IS BEING PUT BACK. */
  function paintOut() {
    if (!el.out || !lastOut) return;
    /* a result belongs to the file that produced it: opening another file starts a clean console rather than showing
       one file's output under another file's code */
    if (lastOut.path && state().active && lastOut.path !== state().active) { lastOut = null; el.out.hidden = true; if (el.hint) el.hint.hidden = false; return; }
    el.out.hidden = false;
    el.out.classList.toggle("bad", !lastOut.ok);
    if (lastOut.frame) {
      el.out.innerHTML = `<iframe class="ws-frame" sandbox="allow-scripts"></iframe>`;
      const f = el.out.querySelector("iframe");
      if (f) f.srcdoc = lastOut.frame;
    } else {
      el.out.innerHTML = lastOut.ok && lastOut.text === "" ? "" : `<span class="lbl">${t("console")}</span><pre>${esc(lastOut.text)}</pre>`;
    }
    /* THE RESULT AND THE HINT DO NOT SHARE THE BOTTOM OF THE CARD. The hint tells a student how to run; once
       there is a result, the result is the thing to read, so the hint goes and the console takes its place
       rather than sitting above it and pushing it off the card. The console is scrolled to its end on every
       run, because the last line is the one a student is waiting for. */
    if (el.hint) el.hint.hidden = !el.out.hidden;
    const pre = el.out.querySelector("pre");
    if (pre) pre.scrollTop = pre.scrollHeight;
  }

  /* WHERE A NEW FILE OR FOLDER WILL BE SAVED, AND WHAT IT WILL BE CALLED. The tree is a list of paths, so the answer
     is a prefix: the folder of the file that is open, unless he picked another one in the panel. Nothing here guesses
     a folder - if the open file sits at the root, the answer is the root, and the panel says so in words. */
  function destDir() {
    if (newDir !== null) return newDir;
    const a = String(state().active || "");
    const i = a.lastIndexOf("/");
    return i >= 0 ? a.slice(0, i + 1) : "";
  }
  function newPathPreview() {
    if (naming === "file" && newSrc === "device") return t("ws_root");
    const nm = String(newTyped || "").trim() || (naming === "dir" ? t("ws_folder_name") : t("ws_file_name"));
    return destDir() + nm + (naming === "dir" && !/\/$/.test(nm) ? "/" : "");
  }
  function keepTyped() {
    const box = document.getElementById("wsNewName");
    if (box) newTyped = String(box.value || "");
  }
  function dirList() {
    const here = destDir();
    const seen = [];
    return state().nodes.filter((n) => n.d).map((n) => n.p).filter((p) => p !== here && seen.indexOf(p) < 0 && seen.push(p));
  }
  /* ONE PANEL, TWO QUESTIONS, THREE SHAPES. A place is drawn as a place (a row with a folder mark and the path), a
     source as a choice (two pills, the chosen one filled), and what is being made as neither of those (two words with
     an underline). Main's rule: the two remaining questions must not look like the same button twice. */
  function newPanelHTML() {
    const create = naming === "file" || naming === "dir";
    const fromDevice = naming === "file" && newSrc === "device";
    return `<div class="ws-new">
      ${create ? `<div class="ws-new-kind" role="group" aria-label="${esc(t("ws_new_what"))}">
        <button type="button" class="ws-k" data-wskind="file" aria-pressed="${naming === "file"}">${esc(t("ws_file_one"))}</button>
        <button type="button" class="ws-k" data-wskind="dir" aria-pressed="${naming === "dir"}">${esc(t("ws_folder"))}</button>
      </div>
      <button type="button" class="ws-place" data-wsplace="1" aria-expanded="${newPick ? "true" : "false"}" title="${esc(t("ws_new_where_hint"))}">
        <span class="ws-place-g">${ICON.files}</span>
        <span class="ws-place-p" id="wsNewPath">${esc(newPathPreview())}</span>
        <span class="ws-place-c">${esc(t("ws_change"))}</span>
      </button>
      ${newPick ? `<div class="ws-dirs" role="group" aria-label="${esc(t("ws_new_where"))}">
        <button type="button" class="ws-d" data-wsdest="" aria-pressed="${destDir() === ""}">${esc(t("ws_root"))}</button>
        ${dirList().map((d) => `<button type="button" class="ws-d" data-wsdest="${esc(d)}" aria-pressed="${destDir() === d}">${esc(String(d).replace(/\/$/, ""))}</button>`).join("")}
      </div>` : ""}
      ${naming === "file" ? `<div class="ws-new-src" role="group" aria-label="${esc(t("ws_new_from"))}">
        <button type="button" class="ws-s" data-wssrc="device" aria-pressed="${newSrc === "device"}">${esc(t("ws_import"))}</button>
        <button type="button" class="ws-s" data-wssrc="empty" aria-pressed="${newSrc === "empty"}">${esc(t("ws_new_empty"))}</button>
      </div>` : ""}` : ""}
      ${fromDevice ? `<div class="ws-new-note">${esc(t("ws_new_device_note"))}</div>`
        : `<input id="wsNewName" class="ws-name" autocomplete="off" spellcheck="false"
            placeholder="${esc(t(naming === "dir" ? "ws_folder_name" : naming === "goto" ? "ws_goto_ph" : "ws_file_name"))}" value="${esc(naming === "rename" && renaming ? String(renaming).split("/").pop() : newTyped)}">`}
      <button class="btn-sm" data-wsnewok="1">${esc(t(create && fromDevice ? "ws_pick_device" : "ws_new_ok"))}</button>
      <button class="btn-sm ghost" data-wsnewcancel="1">${esc(t("ws_new_cancel"))}</button>
    </div>`;
  }
  /* The name is taken from the field and the row closes. Enter creates, Escape cancels, and the two buttons do the
     same, so the keyboard and the pointer cannot disagree. */
  function commitName() {
    const box = document.getElementById("wsNewName");
    const kind = naming;
    const typed = box ? String(box.value || "").trim() : "";
    /* GO TO LINE ASKS IN THE PAGE, NOT IN A DIALOG. Measured 2026-12-25 by the room's own dialog gate: two
       window.prompt() calls were still in this file, and a WebView with no onJsPrompt returns null from prompt(), so on
       the phone those controls did nothing at all. The naming field the rename flow already uses is the same box, so the
       question is asked where the student is looking and the answer lands in the editor. */
    if (kind === "goto") {
      naming = null;
      render();
      const ta = document.getElementById("wsTa");
      if (ta) {
        const n = Math.max(1, Math.min(parseInt(typed, 10) || 1, ta.value.split("\n").length));
        const upto = ta.value.split("\n").slice(0, n - 1).join("\n");
        const at = n === 1 ? 0 : upto.length + 1;
        ta.focus(); ta.selectionStart = ta.selectionEnd = at;
        const line = ta.value.slice(0, at).split("\n").length;
        ta.scrollTop = Math.max(0, (line - 3) * 18);
      }
      return;
    }
    /* an empty field is not a cancel: it takes the name the dialog used to offer, which is what a student who just
       pressed the button and pressed Enter expects. Cancel is the other button, or Escape. */
    /* THE DEVICE IS A SOURCE, NOT A BUTTON. Pressing create with the device chosen opens the picker and makes
       nothing: the file that arrives brings its own name and its own bytes. */
    if (kind === "file" && newSrc === "device") {
      naming = null; newTyped = ""; newPick = false; render();
      importFromDevice();
      return;
    }
    const name = typed || (kind === "dir" ? "notes" : "file.js");
    /* WHERE IT LIVES IS PART OF THE NAME. The tree is paths, so the destination the panel showed is the prefix of
       the path that is created - what the screen promised before the press is what exists after it. */
    const dest = (kind === "file" || kind === "dir") ? destDir() : "";
    const from = renaming;
    naming = null;
    newTyped = ""; newDir = null; newPick = false; newSrc = "device";
    renaming = null;
    if (kind === "rename" && from) renamePath(from, name);
    else if (name) {
      kind === "dir" ? addDir(dest + name) : addFile(dest + name);
      /* WHAT WAS MADE, IN THE LOG, SO A GATE CAN ASSERT IT. The workspace is this page's localStorage, so there is no
         file on disk for a harness to stat and a green frame is all a picture can prove. The shell forwards console
         lines to logcat, so one line here is a fact a script can read: the file exists in the workspace and the app
         says which one. */
      try { console.log("AlHayatWs: " + (kind === "dir" ? "folder" : "file") + " created " + dest + name); } catch (e) {}
    }
    render();
    const again = document.getElementById("wsNewName");
    if (again) { again.focus(); try { again.select(); } catch (e) {} }
  }
  function wireName(root) {
    const box = root.querySelector("#wsNewName");
    if (!box || box.__wsName) return;
    box.__wsName = true;
    box.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); commitName(); }
      else if (ev.key === "Escape") { ev.preventDefault(); naming = null; newTyped = ""; render(); }
    });
    /* THE PATH IS ANSWERED WHILE HE TYPES, NOT AFTER HE PRESSES. A destination shown before creation is only worth
       something if it is the destination that will exist, so the line above the field follows the field. */
    box.addEventListener("input", () => {
      newTyped = String(box.value || "");
      const p = document.getElementById("wsNewPath");
      if (p) p.textContent = newPathPreview();
    });
  }

  /* THE FILE, HANDED TO ANDROID. Two routes, in this order, and it says which one it took:
     - the shell's own share sheet, through a bridge call that writes the file into the app's cache and sends it as a
       content:// URI. This is the route that works on the installed app whatever WebView it carries.
     - the web share API, for a browser that has it, with the same File object.
     If neither is there the card says so instead of pretending the press did something. */
  async function shareFile(path) {
    const n = node(path);
    if (!n || n.d || isDir(path)) { say(t("ws_share_no")); return; }
    const text = String(n.t == null ? "" : n.t);
    const name = String(path).split("/").pop();
    const nat = window.AlHayatNative;
    try {
      if (nat && typeof nat.shareText === "function") { nat.shareText(name, text); say(t("ws_shared")); return; }
      if (navigator.canShare && navigator.share) {
        const file = new File([text], name, { type: mimeOf(name) });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: name });
          say(t("ws_shared"));
          return;
        }
      }
      say(t("ws_share_no"));
    } catch (e) {
      /* a cancelled share is an answer, not an error to show */
      if (String(e && e.name) !== "AbortError") say(t("ws_share_no"));
    }
  }

  function mimeOf(name) {
    const ext = String(name).split(".").pop().toLowerCase();
    return ({ js: "text/javascript", mjs: "text/javascript", ts: "text/typescript", json: "application/json",
              py: "text/x-python", html: "text/html", htm: "text/html", css: "text/css", md: "text/markdown",
              txt: "text/plain", sh: "text/x-shellscript", sql: "application/sql", php: "text/x-php" })[ext] || "text/plain";
  }

  /* the card already carries a quiet line for "where this runs"; it says one of these for a moment and goes, the
     same way Ctrl+S says the file is saved rather than raising a toast for every press */
  function say(msg) {
    const w = document.querySelector(".ws-where");
    if (!w) return;
    const was = w.textContent;
    w.textContent = msg;
    setTimeout(() => { w.textContent = was; }, 1600);
  }

  function wire(root) {
    wireName(root);
    el = {
      ta: root.querySelector("#wsTa"), hl: root.querySelector("#wsHl"), gutter: root.querySelector("#wsGutter"),
      sug: root.querySelector("#wsSug"), find: root.querySelector("#wsFind"), rep: root.querySelector("#wsRep"),
      guides: root.querySelector("#wsGuides"), sel: root.querySelector("#wsSel"),
      out: root.querySelector("#wsOut"), count: root.querySelector("#wsCount"), bar: root.querySelector("#wsFindBar"),
      hint: root.querySelector(".ws-hint")
    };
    /* THE CARD'S HEIGHT IS NOT FINAL WHEN THIS RUNS. The live-explanation card under it paints after the render and
       takes height from the card above, so a single measurement inside the first frame pinned a number the layout had
       already outgrown - measured at 390x844 on 2026-12-27: six lines pinned where five fit, and the file's sixth line
       under the card's own hint. A ResizeObserver on the card re-measures whenever the card actually changes size,
       which is the only moment the answer can be right. */
    if (window.ResizeObserver) {
      if (wire.__ro) { try { wire.__ro.disconnect(); } catch (e) {} }
      const cardEl = root.querySelector(".ws");
      if (cardEl) {
        wire.__ro = new ResizeObserver(() => requestAnimationFrame(fitLines));
        try { wire.__ro.observe(cardEl); } catch (e) {}
      }
    }
    /* the console comes back with the screen: the same file's last result, or an empty console if another file is
       the one open now */
    if (lastOut) { paintOut(); reveal(); }
    const active = state().active && node(state().active) ? state().active : null;
    /* THE HEADER'S RUN CONTROL FOLLOWS THE FILE THAT IS OPEN. On the code screen the control is drawn by the view
       (app.js), and the view does not re-render when a file is opened or closed in this card - so the card tells it,
       every time the card is drawn, what it can run. One id and one truth: the state that decides the column's
       button decides this one too. */
    const hb = document.getElementById("wsRun");
    if (hb && hb.classList.contains("run-glass")) {
      const can = !!active;
      hb.disabled = !can;
      hb.setAttribute("aria-disabled", can ? "false" : "true");
      const label = can ? t("run") : t("ws_no_file");
      hb.title = label; hb.setAttribute("aria-label", label);
    }
    if (!active && el.ta) {
      /* NO FILE, NO CODE. The editor used to keep the last file's text after the only tab was closed, so the
         card showed a file's code beside a tab that said no file was open. Empty is the honest state. */
      el.ta.value = "";
      if (el.hl) el.hl.innerHTML = "";
      if (el.gutter) el.gutter.textContent = "";
      el.ta.disabled = true;
    } else if (active && el.ta) {
      el.ta.disabled = false;
      el.ta.value = node(active).t;
      paint();
      /* a file opens at its first line: the panel is short, and a caret left at the end by the last
         session must not decide that a student sees line 40 of a file they have not read yet */
      el.ta.scrollTop = 0; el.ta.scrollLeft = 0;
      el.hl.scrollTop = 0; el.hl.scrollLeft = 0; el.gutter.scrollTop = 0;
    }

    /* ONE LISTENER, NOT ONE PER RENDER. render() replaces the panel's markup and calls wire() again, and wire used
       to add another click listener every time - so by the second render a single tap ran the handler twice. With
       a toggle that is invisible (it opens and closes in the same tap); measured 2026-12-23 on the folder toggle:
       the first tap closed the folder, the second did nothing, because two listeners toggled it twice. */
    if (root.__wsClick) root.removeEventListener("click", root.__wsClick);
    root.__wsClick = (ev) => {
      const q = (s) => ev.target.closest(s);
      const dir = q("[data-wsdir]");
      if (dir) { ev.stopPropagation(); toggleDir(dir.dataset.wsdir); render(); return; }
      /* THE PENCIL IS INSIDE THE FILE ROW, SO IT IS ASKED FIRST. The row itself is the open control, and a click on
         anything inside it opened the file before this check was reached - measured 2026-12-25 in a local drive: the
         pencil was pressed and the naming field never appeared. */
      const ren = q("[data-wsrename]");
      if (ren) { ev.stopPropagation(); renaming = ren.dataset.wsrename; naming = "rename"; render();
                 const b = document.getElementById("wsNewName");
                 if (b) { b.focus(); try { b.select(); } catch (e) {} }
                 return; }
      /* THE x IS INSIDE THE ROW TOO, SO IT IS ASKED BEFORE THE ROW AS WELL. The pencil fix moved the pencil ahead of
         the open control; the delete x sat in the same row and was still asked AFTER it, so pressing x opened the file
         instead of deleting it - driven on 2026-12-25: a created file survived the press and the editor switched to it.
         Both controls inside the row are asked before the row's own open action. */
      /* THE x ASKS; IT DOES NOT REMOVE. Measured 2026-12-26: the x is 8px from the pencil on a phone row and is drawn
         at opacity:0 until a hover that a phone does not have, so one thumb could destroy a file it never saw a control
         for. The first tap names the file and offers the two buttons; remove() is reached only from the button that
         says it deletes, so no single tap on this row can destroy anything. */
      /* A FILE IN THIS APP CANNOT LEAVE IT UNLESS SOMETHING HANDS IT OUT. Measured 2026-12-26: every file lives in one
         localStorage value (KEY = "ah.ws") and there is no download, share or export anywhere in the tree, so a file a
         student writes here can be renamed, run and found again and cannot be sent to anybody. This control is that
         way out: the file goes to Android's own share sheet, the same gesture the recording already uses, so it can
         reach a message, a mail or a folder. It sits beside the pencil, not near the two creation buttons. */
      const sh = q("[data-wsshare]");
      if (sh) { ev.stopPropagation(); shareFile(sh.dataset.wsshare); return; }
      const del = q("[data-wsdel]");
      if (del) { ev.stopPropagation(); confirming = del.dataset.wsdel; naming = null; render(); return; }
      const delok = q("[data-wsdelok]");
      if (delok) { ev.stopPropagation(); const p = confirming; confirming = null; if (p) remove(p); render(); return; }
      const delno = q("[data-wsdelcancel]");
      if (delno) { ev.stopPropagation(); confirming = null; render(); return; }
      const op = q("[data-wsopen]");
      if (op) { open(op.dataset.wsopen); render(); return; }
      const tab = q("[data-wstab]");
      if (tab && !q("[data-wsclosetab]")) { open(tab.dataset.wstab); render(); return; }
      const ct = q("[data-wsclosetab]");
      if (ct) { ev.stopPropagation(); closeTab(ct.dataset.wsclosetab); render(); return; }
      if (q("[data-wsimport]")) { ev.stopPropagation(); importFromDevice(); return; }
      /* the panel's own two questions, asked before the panel's name field so a press on a pill cannot be read as a
         press on the field underneath it */
      const kd = q("[data-wskind]");
      if (kd) { ev.stopPropagation(); keepTyped(); naming = kd.dataset.wskind; render(); return; }
      const sc = q("[data-wssrc]");
      if (sc) { ev.stopPropagation(); keepTyped(); newSrc = sc.dataset.wssrc; render(); return; }
      const pl = q("[data-wsplace]");
      if (pl) { ev.stopPropagation(); keepTyped(); newPick = !newPick; render(); return; }
      const ds = q("[data-wsdest]");
      if (ds) { ev.stopPropagation(); keepTyped(); newDir = ds.dataset.wsdest || ""; newPick = false; render(); return; }
      const nf = q("[data-wsnew]");
      if (nf) {
        naming = nf.dataset.wsnew === "dir" ? "dir" : "file";
        newSrc = "device"; newPick = false; newTyped = "";
        render();
        /* ON THE PHONE THE PANEL IS THE COLUMN, and the column is display:none until the card carries files-open -
           so a press on the strip's + would otherwise open a panel nobody can see. Opening it here is the same
           class the folder mark sets. */
        if (window.innerWidth <= 900) { const sec = document.getElementById("ws"); if (sec) sec.classList.add("files-open"); }
        const box = document.getElementById("wsNewName");
        if (box) { box.focus(); try { box.select(); } catch (e) {} }
        return;
      }
      if (q("[data-wsnewok]")) { commitName(); return; }
      if (q("[data-wsnewcancel]")) { naming = null; render(); return; }
      const cmd = q("[data-wscmd]");
      if (cmd) {
        ev.stopPropagation();
        const list = document.getElementById("wsKeys");
        if (list) { list.hidden = true; const g = document.querySelector("[data-wskeys]"); if (g) g.setAttribute("aria-expanded", "false"); }
        exec(cmd.dataset.wscmd);
        if (el.ta && !el.ta.disabled) el.ta.focus();
        return;
      }
      const keyBtn = q("[data-wskeys]");
      if (keyBtn) {
        ev.stopPropagation();
        const list = document.getElementById("wsKeys");
        if (list) { list.hidden = !list.hidden; keyBtn.setAttribute("aria-expanded", list.hidden ? "false" : "true"); }
        return;
      }
      if (q("[data-wsnext]")) { findNext(); return; }
      if (q("[data-wsrep]")) { replaceOne(); return; }
      if (q("[data-wsrepall]")) { replaceAll(); return; }
      const sg = q("[data-wssug]");
      if (sg) { takeSug(sugWords.indexOf(sg.dataset.wssug)); return; }
      if (ev.target.closest("#wsRun")) { run(); return; }
    };
    root.addEventListener("click", root.__wsClick);

    if (el.ta) {
      el.ta.addEventListener("input", () => {
        write(state().active, el.ta.value);
        paint();
        suggest();
        count();
      });
      /* PASTED CODE IS FORMATTED, NOT DROPPED IN RAW. A block pasted from a lesson, a chat or a file arrives with
         whatever indentation its source had; it takes this editor's own levels instead. */
      el.ta.addEventListener("paste", (ev) => {
        const dt = ev.clipboardData || window.clipboardData;
        const txt = dt ? dt.getData("text") : "";
        if (!txt) return;
        ev.preventDefault();
        const ta = el.ta;
        const before = ta.value.slice(0, ta.selectionStart);
        const body = reindent(txt, langOf(state().active));
        ta.value = before + body + ta.value.slice(ta.selectionEnd);
        ta.selectionStart = ta.selectionEnd = before.length + body.length;
        write(state().active, ta.value); paint(); count();
      });
      el.ta.addEventListener("scroll", () => {
        el.hl.scrollTop = el.ta.scrollTop;
        el.hl.scrollLeft = el.ta.scrollLeft;
        el.gutter.scrollTop = el.ta.scrollTop;
        if (el.guides) { el.guides.scrollTop = el.ta.scrollTop; el.guides.scrollLeft = el.ta.scrollLeft; }
        if (el.sug) el.sug.hidden = true;
      });
      /* A NEW LINE STAYS IN ITS BLOCK. Enter carries the line's own indent, and adds a level when the line it is
         pressed on opens one - the brace for the C-like languages, the colon for Python - which is the half of
         «فورمات لكل مكان» that a person feels while typing. */
      /* ---- THE KEYBOARD: A SIGNATURE, A LOOKUP, THE SAME exec() THE PHONE CALLS ----
         Nothing here decides what a key means; this block only decides whether the editor may claim the key at all.
         Three guards, each for a way a shortcut can eat typing rather than save it:
           * a key pressed while the keyboard is composing a word (an Arabic or Japanese IME reports isComposing, and
             229 on older WebViews) is never claimed - the word being typed is worth more than any command;
           * no binding in the table is a bare character, so an ordinary letter, an Arabic letter or a space can never
             trip a command, and the only non-modifier key claimed is F3;
           * AltGr reports itself as Ctrl+Alt on Windows and types a character, so a Ctrl+Alt press that produced a
             printable character is left alone as well.
         The two keys this editor keeps for itself, and the reason they are not VS Code's: Enter with no modifier keeps
         its auto-indent, and Ctrl+Enter runs the file - the lesson «اختصارات VS Code» has taught that since 2026-12-25,
         so VS Code's insert-line-below lives on Ctrl+Alt+Enter instead and says so in the list. */
      el.ta.addEventListener("input", () => { if (multi) clearMulti(); });
      /* THE THUMB BAR IS ABOVE THE KEYBOARD, NOT IN THE CARD. In the card it took 49 of the 172 pixels a phone leaves
         for the editor - measured at 390x844 with the update banner up, and the file fell to two lines. So it floats:
         it appears when the editor has focus (which is when a keyboard is up), it sits on the keyboard's own edge by
         reading visualViewport, and it costs the layout nothing when nobody is typing. The key mark in the tab row is
         still the way to the whole list with no keyboard at all. */
      const quickBar = mountQuick();
      const placeQuick = () => {
        if (!quickBar) return;
        const vv = window.visualViewport;
        const lift = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
        /* WITH NO KEYBOARD THE BAR STILL HAS TO CLEAR THE APP'S OWN BOTTOM BAR, or it is drawn across it: measured at
           390x844 on 2026-12-27, five marks sitting on top of the seven the app already has. */
        const nav = document.querySelector(".nav");
        const navH = lift ? 0 : Math.round((nav ? nav.getBoundingClientRect().height : 0));
        quickBar.style.bottom = (lift || navH) + "px";
      };
      if (quickBar) quickBar.addEventListener("pointerdown", (ev) => ev.preventDefault());
      el.ta.addEventListener("focus", () => { document.body.classList.add("ws-typing"); placeQuick(); });
      el.ta.addEventListener("blur", () => {
        setTimeout(() => { if (document.activeElement !== el.ta) document.body.classList.remove("ws-typing"); }, 80);
      });
      /* FOCUS MAY ALREADY BE HERE. wire() runs after every render, and a render that happens while the student is in
         the editor rebuilds the textarea and re-focuses it - a focus() on the element that already has focus fires
         nothing, so the bar stayed hidden while the caret was visibly in the code (measured 2026-12-27). The state is
         read, not assumed. */
      const typing = () => { document.body.classList.add("ws-typing"); placeQuick(); };
      el.ta.addEventListener("pointerdown", typing);
      el.ta.addEventListener("keydown", typing);
      if (document.activeElement === el.ta) typing();
      if (window.visualViewport) { window.visualViewport.addEventListener("resize", placeQuick); window.visualViewport.addEventListener("scroll", placeQuick); }
      el.ta.addEventListener("scroll", () => { if (multi) paintMulti(); });
      el.ta.addEventListener("keydown", (ev) => {
        if (ev.isComposing || ev.keyCode === 229) return;
        const mod = ev.ctrlKey || ev.metaKey;
        /* the suggestion list owns these four keys while it is open, because they are how a list is used */
        if (!el.sug.hidden) {
          if (ev.key === "Tab" || ev.key === "Enter") { ev.preventDefault(); takeSug(sugIdx); return; }
          if (ev.key === "ArrowDown") { ev.preventDefault(); sugIdx = (sugIdx + 1) % sugWords.length; [...el.sug.children].forEach((c, i) => c.classList.toggle("on", i === sugIdx)); return; }
          if (ev.key === "ArrowUp") { ev.preventDefault(); sugIdx = (sugIdx - 1 + sugWords.length) % sugWords.length; [...el.sug.children].forEach((c, i) => c.classList.toggle("on", i === sugIdx)); return; }
          if (ev.key === "Escape") { ev.preventDefault(); el.sug.hidden = true; return; }
        }
        /* Escape closes what is open, in the order it was opened, and only then drops the extra carets */
        if (ev.key === "Escape") {
          if (el.bar && !el.bar.hidden) { ev.preventDefault(); el.bar.hidden = true; el.ta.focus(); return; }
          const list = document.getElementById("wsKeys");
          if (list && !list.hidden) {
            ev.preventDefault(); list.hidden = true;
            const g = document.querySelector("[data-wskeys]");
            if (g) g.setAttribute("aria-expanded", "false");
            return;
          }
          if (multi) { ev.preventDefault(); clearMulti(); return; }
          return;
        }
        /* Enter on its own stays the editor's: a new line in its block, one level deeper when the line opens one */
        if (ev.key === "Enter" && !ev.shiftKey && !mod && !ev.altKey) {
          ev.preventDefault();
          if (multi && multi.ranges.length > 1) { applyMulti("line"); return; }
          const ta = el.ta;
          const before = ta.value.slice(0, ta.selectionStart);
          const ls = before.lastIndexOf("\n") + 1;
          const line = before.slice(ls);
          const ind = (/^[ \t]*/.exec(line) || [""])[0];
          const fam = famOf(langOf(state().active));
          const opens = /[{[(:]\s*$/.test(line) && (fam === "hash" ? /:\s*$/.test(line) : /[{[()]\s*$/.test(line));
          const insert = "\n" + ind + (opens ? INDENT : "");
          ta.value = before + insert + ta.value.slice(ta.selectionEnd);
          ta.selectionStart = ta.selectionEnd = before.length + insert.length;
          write(state().active, ta.value); paint(); count(); suggest();
          return;
        }
        const sig = sigOf(ev);
        const cmd = KEYMAP[sig];
        if (cmd) { ev.preventDefault(); exec(cmd); return; }
        /* typing, with more than one caret live */
        if (multi && multi.ranges.length > 1) {
          if (ev.key === "Backspace") { ev.preventDefault(); applyMulti("back"); return; }
          if (ev.key === "Delete") { ev.preventDefault(); applyMulti("del"); return; }
          if (ev.key === "Tab") { ev.preventDefault(); applyMulti("tab"); return; }
          if (ev.key.length === 1 && !mod && !ev.altKey) { ev.preventDefault(); applyMulti("insert", ev.key); return; }
        }
      });
      /* the template select answers to a CHANGE, not to a click inside the card: the value lands after the click, so a
       click handler read the previous value and the template never loaded. */
    /* the template control is the app's own picker now, so it answers to a row press rather than to a change on a
       control the operating system draws. The value comes from the row that was pressed, never from the control. */
    ["wsTpl", "wsTplStrip"].forEach((id) => {
      if (root.querySelector(`[data-pick="${id}"]`)) wirePicker(root, id, (v) => { if (v) loadTemplate(v); });
    });
    if (el.find) el.find.addEventListener("input", count);
    if (el.rep) el.rep.addEventListener("input", count);
    /* THE LIST FILTERS AS YOU TYPE, AND ENTER RUNS THE FIRST ROW LEFT. That is the half of a command palette this
       editor can have: one list of everything it can do, reachable by name from the keyboard and by thumb from the
       key mark. */
    const kf = root.querySelector("#wsKeyFilter");
    if (kf) {
      kf.addEventListener("input", () => filterRows(kf.value));
      kf.addEventListener("keydown", (ev) => {
        const list = document.getElementById("wsKeys");
        if (ev.key === "Escape") { ev.preventDefault(); if (list) list.hidden = true; if (el.ta) el.ta.focus(); return; }
        if (ev.key === "Enter") {
          ev.preventDefault();
          const row = list && [...list.querySelectorAll("[data-wscmd]")].find((r) => !r.hidden);
          if (row) { list.hidden = true; exec(row.dataset.wscmd); if (el.ta && !el.ta.disabled) el.ta.focus(); }
        }
      });
    }
    /* THE BAR'S OWN CONTROLS. One handler for the four of them, because they are four verbs on one bar. */
    root.querySelectorAll("[data-wsformat]").forEach((b) => { b.onclick = () => formatAll(); });
    root.querySelectorAll("[data-find]").forEach((b) => {
      b.onclick = () => {
        const what = b.dataset.find;
        if (what === "next") return findNext();
        if (what === "prev") return findPrev();
        if (what === "rep") return replaceOne();
        if (what === "all") return replaceAll();
        if (what === "close") { el.bar.hidden = true; if (el.ta) el.ta.focus(); return; }
      };
    });
    if (el.find) el.find.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); ev.shiftKey ? findPrev() : findNext(); }
      if (ev.key === "Escape") { ev.preventDefault(); el.bar.hidden = true; if (el.ta) el.ta.focus(); }
    });
    if (el.rep) el.rep.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); replaceOne(); }
      if (ev.key === "Escape") { ev.preventDefault(); el.bar.hidden = true; if (el.ta) el.ta.focus(); }
    });
      /* the textarea is the editor; the highlighted layer is behind it, so a scroll or a resize has to be
         carried across rather than assumed */
      requestAnimationFrame(paint);
    }
  }

  /* THE TABS LIVE IN THE SCREEN'S HEADER NOW, beside the language picker - his words on 2026-12-23: «الصفحات اللي
     بشتغل عليها ... يكونو فوق جمب اختيار اللغة». They are the same tabs, painted twice: the editor keeps its own
     strip and the header gets a copy, so the header does not become a second source of truth about which file is
     open. Both call the same open/close handlers. */
  function paintHeaderTabs() {
    requestAnimationFrame(fitLines);
    const box = document.getElementById("codeTabs");
    if (!box) return;
    /* TWO FILES CALLED main.js ARE NOT TWO TABS CALLED main.js. A folder brought in from the device arrives with its
       own names, and a real project has an index.js in every folder: two tabs reading the same word cannot be told
       apart, and the tab is the only handle a student has on which file he is editing. So when a basename appears more
       than once, every tab that carries it shows its path from the first folder that makes it unique - project/main.js
       beside main.js. A name that is unique keeps the short label it always had. */
    const base = (p) => p.split("/").pop();
    const seen = {};
    state().tabs.forEach((p) => { const b = base(p); seen[b] = (seen[b] || 0) + 1; });
    const label = (p) => {
      const b = base(p);
      if (seen[b] === 1) return b;
      const parts = p.split("/");
      for (let k = parts.length - 2; k >= 0; k--) {
        const cand = parts.slice(k).join("/");
        const clash = state().tabs.some((q) => q !== p && q.endsWith("/" + cand));
        if (!clash) return cand;
      }
      return p;
    };
    const tabs = state().tabs.map((p) => {
      const on = state().active === p ? " on" : "";
      return `<span class="ws-tab${on}" data-wstab="${esc(p)}">${esc(label(p))}<b data-wsclosetab="${esc(p)}">×</b></span>`;
    }).join("");
    box.innerHTML = tabs || `<span class="ws-tab on">${t("ws_no_file")}</span>`;
    if (box.__wsClick) box.removeEventListener("click", box.__wsClick);
    box.__wsClick = (ev) => {
      const tab = ev.target.closest("[data-wstab]");
      const ct = ev.target.closest("[data-wsclosetab]");
      if (ct) { ev.stopPropagation(); closeTab(ct.dataset.wsclosetab); render(); return; }
      if (tab) { open(tab.dataset.wstab); render(); return; }
    };
    box.addEventListener("click", box.__wsClick);
  }

  function render() {
    const host = document.getElementById("wsHost");
    if (!host) return;
    /* THE FILES COLUMN IS OPEN UNTIL IT IS CLOSED, AND A RE-RENDER USED TO CLOSE IT. The column is drawn only while
       the panel carries `files-open` (styles.css: `.ws.files-open .ws-tree{display:block}`), and that class was set
       straight on the element by the files control and never kept anywhere - so every render() replaced the panel
       with markup that did not have it. Measured 2026-12-27 in a headless browser at 360x800: press the files
       control, press «ملف جديد», and the column folds away under the thumb that pressed it, taking the naming field
       with it (the field is in the markup, at zero size). Every action inside the column goes through this render -
       new file, new folder, rename, delete - so on a phone the column closed itself on the first thing a student did
       in it. The class is carried across the replacement here; a column that was closed stays closed, and the markup
       with nothing open is unchanged. */
    const prev = document.getElementById("ws");
    const keepFiles = !!(prev && prev.classList.contains("files-open"));
    host.innerHTML = card();
    if (keepFiles) { const now = document.getElementById("ws"); if (now) now.classList.add("files-open"); }
    wire(host);
    paintHeaderTabs();
    /* the editor's height is a whole number of lines, measured after the card is in the document */
    requestAnimationFrame(fitLines);
  }

  /* one tap on the bar opens or closes the files; the choice is remembered. The buttons inside the bar keep
     their own jobs: a click on one of them is not a click on the bar. */
  document.addEventListener("click", (e) => {
    const bar = e.target && e.target.closest ? e.target.closest("[data-wstoggle]") : null;
    if (!bar) return;
    if (e.target.closest("button[data-wsnew],button#wsRun")) return;
    const sec = document.getElementById("ws");
    if (!sec) return;
    const nowOpen = sec.classList.contains("collapsed");
    sec.classList.toggle("collapsed", !nowOpen);
    try { LS.set("ah.wsopen", nowOpen); } catch (err) {}
    const i = bar.querySelector(".ws-chev");
    if (i) i.textContent = nowOpen ? "\u25b4" : "\u25be";
  });

  /* THE FILES ARE SOMETHING YOU OPEN ON A PHONE. Measured 2026-12-25 on the installed package: the code screen on a
     phone drew the desk's two columns, files down the left and the editor to its right with the code running off the
     edge. The control in the window's own row opens the files over the editor and closes them again; on a desk it is
     not drawn at all and the two columns stay as they were. */
  document.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("[data-wsfiles]") : null;
    if (!btn) return;
    e.preventDefault();
    const sec = document.getElementById("ws");
    if (!sec) return;
    const open = !sec.classList.contains("files-open");
    sec.classList.toggle("files-open", open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  });

  return { card, wire, render, run, format: formatAll, state, currentLang, pickLang, reset: () => { try { LS.set(KEY, fresh()); } catch (e) {} st = null; } };
})();
