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
  /* WHAT THE + FILE AND + FOLDER BUTTONS ARE ASKING FOR, when they are asking.
     They used to call prompt(). A native dialog is not a thing every shell has: the phone's WebViewClient sets a
     plain WebChromeClient with no onJsPrompt, so prompt() returns null there and both buttons did nothing at all -
     his «والمجلد والملف مش بيدخلني على حاجة». A headless run blocks on it instead. The name is asked for in a field
     inside the tree, so the same code asks the same way in the browser, the phone and the desktop app. */
  let naming = null;                     // null, "file", "dir" or "rename"
let renaming = null;                   // the path being renamed, while naming === "rename"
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
    files: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l1.8 2h8A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/></svg>'
  };

  /* ONE LIST OF THE COMMANDS, WITH THE KEYS. This is the only place the phone and the lesson get their words from, so
     a student reads "Ctrl+/ - تعليق" on the phone and the same line in the lesson, and the row runs the same command
     the key runs. */
  function keyRows() {
    const R = [
      ["comment", "Ctrl + /", t("ws_cmd_comment")],
      ["dup", "Shift + Alt + ↓", t("ws_cmd_dup")],
      ["up", "Alt + ↑", t("ws_cmd_up")],
      ["down", "Alt + ↓", t("ws_cmd_down")],
      ["goto", "Ctrl + G", t("ws_cmd_goto")],
      ["find", "Ctrl + H", t("ws_find")],
    ];
    return R.map(([cmd, key, name]) =>
      `<button type="button" data-wscmd="${cmd}"><kbd>${esc(key)}</kbd><span>${esc(name)}</span></button>`).join("");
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
    const avail = code.getBoundingClientRect().height;
    if (avail < lh) return;
    const lines = Math.max(4, Math.floor((avail - pad) / lh));
    /* an explicit height on a flex item is only its basis - the item grows back to fill the line and the slice returns.
       Pinning the flex shorthand is what makes the number stick. */
    code.style.flex = "0 0 auto";
    code.style.height = (lines * lh + pad) + "px";
  }
  window.addEventListener("resize", () => requestAnimationFrame(fitLines));

  /* THE SAME COMMANDS THE KEYS ISSUE, for the touchscreen: each does what its key does, through the same steps, so the
     phone and the desk cannot drift into two behaviours under one name. */
  function runCmd(what) {
    const ta = document.getElementById("wsTa");
    if (!ta) return;
    const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
    const start = v.lastIndexOf("\n", a - 1) + 1;
    let end = v.indexOf("\n", b); if (end < 0) end = v.length;
    const lines = v.slice(start, end).split("\n");
    const put = (value, caret) => {
      ta.value = value;
      ta.selectionStart = ta.selectionEnd = Math.max(0, Math.min(caret, value.length));
      write(state().active, value); paint(); count(); suggest();
    };
    if (what === "comment") {
      const mark = famOf(langOf(state().active)) === "hash" ? "# " : "// ";
      const all = lines.every((l) => !l.trim() || l.trimStart().startsWith(mark.trim()));
      const out = lines.map((l) => (!l.trim() ? l : all ? l.replace(mark.trim() + " ", "").replace(mark.trim(), "") : mark + l)).join("\n");
      put(v.slice(0, start) + out + v.slice(end), start + out.length);
    } else if (what === "dup") {
      const out = lines.concat(lines).join("\n");
      put(v.slice(0, start) + out + v.slice(end), start + out.length);
    } else if (what === "up") {
      const prevStart = v.lastIndexOf("\n", start - 2) + 1;
      if (prevStart === start) return;
      const prev = v.slice(prevStart, start - 1);
      const out = lines.join("\n") + "\n" + prev;
      put(v.slice(0, prevStart) + out + v.slice(end), prevStart + out.length);
    } else if (what === "down") {
      const nextEnd = v.indexOf("\n", end + 1);
      if (nextEnd < 0) return;
      const next = v.slice(end + 1, nextEnd);
      const out = next + "\n" + lines.join("\n");
      put(v.slice(0, start) + out + v.slice(nextEnd), start + out.length);
    } else if (what === "goto") {
      naming = "goto"; render();
      const box = document.getElementById("wsNewName");
      if (box) { box.focus(); try { box.select(); } catch (e) {} }
    } else if (what === "find") {
      const bar = document.querySelector(".ws-findbar, #wsFindBar");
      if (bar) bar.hidden = false;
      const f = document.getElementById("wsFind");
      if (f) { f.focus(); try { f.select(); } catch (e) {} }
    }
  }

  /* one undo stack per file, written by setDoc's callers below */
  const history = {};

  /* ---- the card ---- */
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
    return `<section class="card ws${wsOpen ? "" : " collapsed"}" id="ws">
      ${onCode ? "" : `<div class="ws-bar" data-wstoggle="1" role="button" tabindex="0">
        <span class="lbl">${t("ws_files")}</span>
        <i class="ws-chev">${wsOpen ? "\u25b4" : "\u25be"}</i>
        <span class="sp"></span>
      </div>`}
      <div class="ws-body">
        <div class="ws-tree">
          <div class="ws-col-h"><span class="lbl">${t("ws_files")}</span><i class="ws-chev" data-wstoggle="1" role="button" tabindex="0">\u25b4</i></div>
          <div class="ws-acts">
            <button class="btn-sm" data-wsnew="file">${t("ws_new_file")}</button>
            <button class="btn-sm ghost" data-wsnew="dir">${t("ws_new_folder")}</button>
            <button class="btn-sm ghost" data-wsimport="1" title="${esc(t("ws_import_hint"))}">${t("ws_import")}</button>
            <!-- نَسّق: the old build's format button, which re-indented the whole file on demand. The editor already
                 re-indents what is pasted; this is the same re-indent asked for on the file that is already there. -->
            <button class="btn-sm ghost" data-wsformat="1" title="${esc(t("format_code"))}" aria-label="${esc(t("format_code"))}">${esc(t("format_code"))}</button>
            ${(() => { const tp = (window.CODE && CODE.templates) || [];
              if (!tp.length) return "";
              /* «قوالب لكل مادة» - one control, and choosing a subject adds that subject's starting files. A select
                 rather than five more buttons: the column is 196 wide on a computer and 108 on a phone, and five
                 more stacked buttons would be the whole column. */
              return `<select class="ws-tpl" id="wsTpl" aria-label="${esc(t("ws_template"))}" title="${esc(t("ws_template"))}">
                <option value="">${esc(t("ws_template"))}</option>
                ${tp.map((x) => `<option value="${esc(x.id)}">${esc((x.name && (x.name[String(document.documentElement.lang || 'ar').slice(0,2)] || x.name.ar)) || x.id)}</option>`).join("")}
              </select>`; })()}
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
          ${naming ? `<div class="ws-new">
            <input id="wsNewName" class="ws-name" autocomplete="off" spellcheck="false"
              placeholder="${esc(t(naming === "dir" ? "ws_folder_name" : naming === "goto" ? "ws_goto_ph" : "ws_file_name"))}" value="${naming === "rename" && renaming ? esc(renaming.split("/").pop()) : ""}"
              value="">
            <button class="btn-sm" data-wsnewok="1">${esc(t("ws_new_ok"))}</button>
            <button class="btn-sm ghost" data-wsnewcancel="1">${esc(t("ws_new_cancel"))}</button>
          </div>` : ""}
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
            try {
              /* THE ACTIVE FILE'S LANGUAGE, NOT THE LAST ONE PICKED. It read ah.code.lang first and that is a
                 remembered choice, so with main.js open after a bash session the warning said the file was sent to
                 the server while the editor footer said JavaScript - two answers on one screen, measured on the
                 live page. The extension of the open file is what decides how it runs, so that is what is read;
                 a file with no extension falls back to the remembered language. */
              const act = state().active;
              const ext = (langOf(act) || LS.get("ah.code.lang", "javascript"));
              const m = window.CODE.lang(ext).mode;
              return `<div class="ws-where">${m === "server" ? t("code_on_server") : t("code_in_app")}</div>`;
            } catch (e) { return ""; }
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
          <div class="ws-keylist" id="wsKeys" hidden>${keyRows()}</div>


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
      if (r.frame) { out("", true); if (el.out) el.out.innerHTML = `<iframe class="ws-frame" sandbox="allow-scripts"></iframe>`; const f = el.out.querySelector("iframe"); if (f) f.srcdoc = r.frame; return; }
      out(r.out || "", true);
    } else {
      out((r && r.err) || t("ws_run_failed"), false);
    }
  }
  function out(text, ok) {
    if (!el.out) return;
    el.out.hidden = false;
    el.out.classList.toggle("bad", !ok);
    el.out.innerHTML = ok && text === "" ? "" : `<span class="lbl">${t("console")}</span><pre>${esc(text)}</pre>`;
    /* THE RESULT AND THE HINT DO NOT SHARE THE BOTTOM OF THE CARD. The hint tells a student how to run; once
       there is a result, the result is the thing to read, so the hint goes and the console takes its place
       rather than sitting above it and pushing it off the card. The console is scrolled to its end on every
       run, because the last line is the one a student is waiting for. */
    if (el.hint) el.hint.hidden = !el.out.hidden;
    const pre = el.out.querySelector("pre");
    if (pre) pre.scrollTop = pre.scrollHeight;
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
    const name = typed || (kind === "dir" ? "notes" : "file.js");
    const from = renaming;
    naming = null;
    renaming = null;
    if (kind === "rename" && from) renamePath(from, name);
    else if (name) {
      kind === "dir" ? addDir(name) : addFile(name);
      /* WHAT WAS MADE, IN THE LOG, SO A GATE CAN ASSERT IT. The workspace is this page's localStorage, so there is no
         file on disk for a harness to stat and a green frame is all a picture can prove. The shell forwards console
         lines to logcat, so one line here is a fact a script can read: the file exists in the workspace and the app
         says which one. */
      try { console.log("AlHayatWs: " + (kind === "dir" ? "folder" : "file") + " created " + name); } catch (e) {}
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
      else if (ev.key === "Escape") { ev.preventDefault(); naming = null; render(); }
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
      guides: root.querySelector("#wsGuides"),
      out: root.querySelector("#wsOut"), count: root.querySelector("#wsCount"), bar: root.querySelector("#wsFindBar"),
      hint: root.querySelector(".ws-hint")
    };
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
      const nf = q("[data-wsnew]");
      if (nf) {
        naming = nf.dataset.wsnew === "dir" ? "dir" : "file";
        render();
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
        runCmd(cmd.dataset.wscmd);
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
      el.ta.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && !ev.shiftKey && el.sug.hidden) {
          const ta = el.ta;
          const before = ta.value.slice(0, ta.selectionStart);
          const ls = before.lastIndexOf("\n") + 1;
          const line = before.slice(ls);
          const ind = (/^[ \t]*/.exec(line) || [""])[0];
          const fam = famOf(langOf(state().active));
          const opens = /[{[(:]\s*$/.test(line) && (fam === "hash" ? /:\s*$/.test(line) : /[{[()]\s*$/.test(line));
          const insert = "\n" + ind + (opens ? INDENT : "");
          ev.preventDefault();
          ta.value = before + insert + ta.value.slice(ta.selectionEnd);
          ta.selectionStart = ta.selectionEnd = before.length + insert.length;
          write(state().active, ta.value); paint(); count(); suggest();
          return;
        }
        if (ev.key === "Tab" && !el.sug.hidden && sugWords.length) { ev.preventDefault(); takeSug(sugIdx); return; }
        if (ev.key === "ArrowDown" && !el.sug.hidden) { ev.preventDefault(); sugIdx = (sugIdx + 1) % sugWords.length; [...el.sug.children].forEach((c, i) => c.classList.toggle("on", i === sugIdx)); return; }
        if (ev.key === "ArrowUp" && !el.sug.hidden) { ev.preventDefault(); sugIdx = (sugIdx - 1 + sugWords.length) % sugWords.length; [...el.sug.children].forEach((c, i) => c.classList.toggle("on", i === sugIdx)); return; }
        if (ev.key === "Escape") { el.sug.hidden = true; return; }
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "f") { ev.preventDefault(); if (!el.bar) return; el.bar.hidden = false; el.find.focus(); return; }
        /* THE SHORTCUTS ARE BEHAVIOUR, NOT A LESSON. «ودي كمان بتطبق في شاشة الكود في البرنامج» - his words on
           2026-12-25 - so the editor does what the lesson will teach, and the lesson documents what the editor really
           does. Where a shortcut cannot exist on a touchscreen the lesson says so; nothing here pretends to a key that
           does nothing. Each of these edits the document through write(), so the file on disk and the highlight layer
           move with the text rather than a handler claiming it happened. */
        const mod = ev.ctrlKey || ev.metaKey;
        const lineBounds = () => {
          const v = el.ta.value, a = el.ta.selectionStart, b = el.ta.selectionEnd;
          const start = v.lastIndexOf("\n", a - 1) + 1;
          let end = v.indexOf("\n", b); if (end < 0) end = v.length;
          return { v, start, end, a, b };
        };
        /* undo and redo write the document without touching the stack they are reading, or every undo would clear
           the redo it just created */
        const setRaw = (value, caret) => {
          el.ta.value = value;
          el.ta.selectionStart = el.ta.selectionEnd = Math.max(0, Math.min(caret, value.length));
          write(state().active, value); paint(); count(); suggest();
        };
        const setDoc = (value, caret) => {
          const p0 = state().active;
          if (!history[p0]) history[p0] = { past: [], future: [] };
          history[p0].past.push(el.ta.value);
          if (history[p0].past.length > 50) history[p0].past.shift();
          history[p0].future.length = 0;
          el.ta.value = value;
          el.ta.selectionStart = el.ta.selectionEnd = Math.max(0, Math.min(caret, value.length));
          write(state().active, value); paint(); count(); suggest();
        };
        /* TAB INDENTS, SHIFT+TAB OUTDENTS - unless the suggestion list is open, where Tab accepts the suggestion.
           This is the pair a student presses every minute, and it is VS Code's behaviour for a selection: every line
           it touches moves, and the caret stays with the text it was on. */
        if (ev.key === "Tab" && el.sug.hidden) {
          ev.preventDefault();
          const v = el.ta.value, a = el.ta.selectionStart, b = el.ta.selectionEnd;
          const first = v.lastIndexOf("\n", a - 1) + 1;
          let last = v.indexOf("\n", b); if (last < 0) last = v.length;
          const block = v.slice(first, last);
          const out = ev.shiftKey
            ? block.split("\n").map((l) => l.replace(/^ {1,2}|^\t/, "")).join("\n")
            : block.split("\n").map((l) => INDENT + l).join("\n");
          setDoc(v.slice(0, first) + out + v.slice(last), first + out.length);
          return;
        }
        /* UNDO AND REDO ARE OURS, because the document is written by this code rather than typed into a native
           buffer: the browser's own stack does not see a value assigned from script, so Ctrl+Z would do nothing after
           a comment toggle. One stack per file, bounded, and the same keys VS Code binds. */
        if (mod && ev.key.toLowerCase() === "z") {
          ev.preventDefault();
          const p0 = state().active;
          if (!history[p0]) history[p0] = { past: [], future: [] };
          const h = history[p0];
          if (ev.shiftKey) {
            const next = h.future.pop();
            if (next == null) return;
            h.past.push(el.ta.value);
            setRaw(next, next.length);
          } else {
            const prev = h.past.pop();
            if (prev == null) return;
            h.future.push(el.ta.value);
            setRaw(prev, prev.length);
          }
          return;
        }
        /* Ctrl/Cmd + D : the next occurrence of what is selected becomes a second selection, as VS Code does. A
           textarea holds one selection, so the second occurrence is selected and the first is what the find bar
           remembers - the student sees the same movement of the caret without a claim of multi-cursor that the control
           cannot keep. */
        if (mod && ev.key.toLowerCase() === "d") {
          ev.preventDefault();
          const v = el.ta.value, a = el.ta.selectionStart, b = el.ta.selectionEnd;
          const word = v.slice(a, b) || (/[A-Za-z0-9_$]+/.exec(v.slice(a)) || [""])[0];
          if (!word) return;
          const from = b > a ? b : a + word.length;
          let at = v.indexOf(word, from);
          if (at < 0) at = v.indexOf(word, 0);
          if (at < 0) return;
          el.ta.focus(); el.ta.setSelectionRange(at, at + word.length);
          return;
        }
        /* Ctrl/Cmd + H : replace, in the bar that already has the field. */
        if (mod && ev.key.toLowerCase() === "h") {
          ev.preventDefault();
          if (!el.bar) return;
          el.bar.hidden = false;
          (el.rep || el.find).focus();
          return;
        }
        /* Ctrl/Cmd + / : the whole line becomes a comment, or stops being one. One marker per family - // for the
           C-likes and JavaScript, # for Python - because a comment marker that the language does not know is a syntax
           error the student then has to find. */
        if (mod && (ev.key === "/" || ev.code === "Slash")) {
          ev.preventDefault();
          const { v, start, end } = lineBounds();
          const fam = famOf(langOf(state().active));
          const mark = fam === "hash" ? "# " : "// ";
          const block = v.slice(start, end).split("\n");
          const allCommented = block.every((l) => l.trim() === "" || l.trimStart().startsWith(mark.trim()));
          const out = block.map((l) => {
            if (!l.trim()) return l;
            return allCommented ? l.replace(mark.trim() + " ", "").replace(mark.trim(), "") : mark + l;
          }).join("\n");
          setDoc(v.slice(0, start) + out + v.slice(end), start + out.length);
          return;
        }
        /* THE KEYS ARE VS CODE'S OWN. «نفس الاخصا» - his answer on 2026-12-25 - so nothing here is an equivalent I
           invented: Shift+Alt+Down copies the line down, Shift+Alt+Up copies it up, Alt+Down and Alt+Up MOVE the line,
           which is the pair VS Code binds them to. The copy keeps the caret on the copy, as VS Code does. */
        if (ev.altKey && !ev.ctrlKey && !ev.metaKey && (ev.key === "ArrowDown" || ev.key === "ArrowUp")) {
          ev.preventDefault();
          const { v, start, end } = lineBounds();
          const lines = v.slice(start, end).split("\n");
          if (ev.shiftKey) {                                  // copy line down / up
            if (ev.key === "ArrowDown") {
              const out = lines.concat(lines).join("\n");
              setDoc(v.slice(0, start) + out + v.slice(end), start + out.length);
            } else {
              const out = lines.concat(lines).join("\n");
              setDoc(v.slice(0, start) + out + v.slice(end), start + lines.join("\n").length + 1);
            }
          } else {                                            // move line down / up
            if (ev.key === "ArrowDown") {
              const nextEnd = v.indexOf("\n", end + 1);
              if (nextEnd < 0) return;                        // last line, nothing below to swap with
              const next = v.slice(end + 1, nextEnd);
              const out = next + "\n" + lines.join("\n");
              setDoc(v.slice(0, start) + out + v.slice(nextEnd), start + out.length);
            } else {
              const prevStart = v.lastIndexOf("\n", start - 2) + 1;
              if (prevStart === start) return;                // first line
              const prev = v.slice(prevStart, start - 1);
              const out = lines.join("\n") + "\n" + prev;
              setDoc(v.slice(0, prevStart) + out + v.slice(end), prevStart + out.length);
            }
          }
          return;
        }
        /* Ctrl/Cmd + G : go to a line, asked in the same bar the find box uses. */
        if (mod && ev.key.toLowerCase() === "g") {
          ev.preventDefault();
          naming = "goto"; render();
          const box = document.getElementById("wsNewName");
          if (box) { box.focus(); try { box.select(); } catch (e) {} }
          return;
        }
        /* Ctrl/Cmd + S : the file is already saved on every keystroke - that is how this editor works - so the key
           says so instead of doing nothing. Ctrl/Cmd + Enter runs, which is the other half of what a student presses. */
        /* Ctrl/Cmd + S says the file is saved, quietly: a toast on every press is the loudest thing in a lesson by
           the third one. The line the card already carries for "where this runs" says it for a moment and goes. */
        if (mod && ev.key.toLowerCase() === "s") {
          ev.preventDefault();
          const w = document.querySelector(".ws-where");
          if (w) {
            const was = w.textContent;
            w.textContent = t("ws_saved");
            setTimeout(() => { w.textContent = was; }, 1200);
          }
          return;
        }
        if (mod && ev.key === "Enter") { ev.preventDefault(); run(); return; }
        if (ev.key === "Enter" && !el.sug.hidden) { ev.preventDefault(); takeSug(sugIdx); return; }
      });
      /* the template select answers to a CHANGE, not to a click inside the card: the value lands after the click, so a
       click handler read the previous value and the template never loaded. */
    const tsel = root.querySelector("#wsTpl");
    if (tsel) tsel.onchange = () => { const v = tsel.value; tsel.value = ""; if (v) loadTemplate(v); };
    if (el.find) el.find.addEventListener("input", count);
    if (el.rep) el.rep.addEventListener("input", count);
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
