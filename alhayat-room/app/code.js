/* The code section: pick a language, write, run, read the output.
   JS and HTML/CSS run inside the app; Python runs in the page through Pyodide;
   everything else needs a runner on the room server, and says so when it has none. */
window.CODE = (() => {
  const L = [
    { id: "javascript", name: "JavaScript", mode: "browser",
      starter: `// اطبع مربعات الأرقام من 1 لـ 5\nfor (let i = 1; i <= 5; i++) {\n  console.log(i * i);\n}` },
    { id: "python", name: "Python", mode: "pyodide",
      starter: `# اطبع مربعات الأرقام من 1 لـ 5\nfor i in range(1, 6):\n    print(i * i)` },
    { id: "html", name: "HTML/CSS", mode: "browser",
      starter: `<style>\n  body { font-family: system-ui; padding: 16px; }\n  h1 { color: #2f9e8f; }\n</style>\n<h1>أهلاً بيك في الحياة</h1>\n<p>عدّل الكود وشوف النتيجة فوق.</p>` },
    { id: "typescript", name: "TypeScript", mode: "browser",
      starter: `// TypeScript بيتنفذ هنا بعد شيل الأنواع\nconst n: number = 5;\nfor (let i = 1; i <= n; i++) console.log(i * i);` },
    { id: "bash", name: "Bash", mode: "server", starter: `for i in 1 2 3 4 5; do echo $((i*i)); done` },
    { id: "sql", name: "SQL", mode: "server", starter: `SELECT name, mark FROM students WHERE mark >= 50 ORDER BY mark DESC;` },
    { id: "php", name: "PHP", mode: "server", starter: `<?php\nfor ($i = 1; $i <= 5; $i++) {\n  echo $i * $i, "\\n";\n}` },
    { id: "ruby", name: "Ruby", mode: "server", starter: `(1..5).each { |i| puts i * i }` },
    { id: "java", name: "Java", mode: "server",
      starter: `public class Main {\n  public static void main(String[] args) {\n    for (int i = 1; i <= 5; i++) System.out.println(i * i);\n  }\n}` },
    { id: "c", name: "C", mode: "server", starter: `#include <stdio.h>\nint main() {\n  for (int i = 1; i <= 5; i++) printf("%d\\n", i * i);\n  return 0;\n}` },
    { id: "cpp", name: "C++", mode: "server", starter: `#include <iostream>\nint main() {\n  for (int i = 1; i <= 5; i++) std::cout << i * i << "\\n";\n}` },
    { id: "csharp", name: "C#", mode: "server", starter: `using System;\nclass Program {\n  static void Main() {\n    for (int i = 1; i <= 5; i++) Console.WriteLine(i * i);\n  }\n}` },
    { id: "go", name: "Go", mode: "server", starter: `package main\nimport "fmt"\nfunc main() {\n  for i := 1; i <= 5; i++ { fmt.Println(i * i) }\n}` },
    { id: "rust", name: "Rust", mode: "server", starter: `fn main() {\n  for i in 1..=5 { println!("{}", i * i); }\n}` },
    { id: "kotlin", name: "Kotlin", mode: "server", starter: `fun main() {\n  for (i in 1..5) println(i * i)\n}` },
    { id: "swift", name: "Swift", mode: "server", starter: `for i in 1...5 {\n  print(i * i)\n}` },
    { id: "dart", name: "Dart", mode: "server", starter: `void main() {\n  for (var i = 1; i <= 5; i++) print(i * i);\n}` },
    { id: "r", name: "R", mode: "server", starter: `for (i in 1:5) cat(i * i, "\\n")` }
  ];
  const ERR = {
    ReferenceError: { ar: "بتستخدم اسم مش موجود. اتأكد من اسم المتغير.", en: "You used a name that does not exist." },
    TypeError: { ar: "بتستخدم قيمة من نوع غلط، زي إنك تجمع رقم على نص.", en: "A value is the wrong type for this operation." },
    SyntaxError: { ar: "في غلطة في الكتابة: قوس أو علامة ناقصة.", en: "The code is not written correctly." },
    RangeError: { ar: "القيمة خرجت عن المدى المسموح.", en: "A value is outside the allowed range." }
  };
  let py = null, pyLoading = null;

  function lang(id) { return L.find((x) => x.id === id) || L[0]; }

  async function loadPy() {
    if (py) return py;
    if (!pyLoading) {
      pyLoading = new Promise((res, rej) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
        s.onload = async () => { try { const p = await window.loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/" }); py = p; res(p); } catch (e) { rej(e); } };
        s.onerror = () => rej(new Error("cdn"));
        document.head.appendChild(s);
      });
    }
    return pyLoading;
  }

  function runJS(code) {
    const out = [];
    const log = (...a) => out.push(a.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" "));
    try { new Function("console", code)({ log, error: log, warn: log, info: log }); return { ok: true, out: out.join("\n") }; }
    catch (e) {
      const name = e && e.name ? e.name : "Error";
      const ar = (ERR[name] || {}).ar || "في غلطة في الكود.";
      const en = (ERR[name] || {}).en || "Something went wrong in the code.";
      return { ok: false, err: `${name}: ${e.message}\n${ar}\n${en}` };
    }
  }

  function runTS(code) {
    const stripped = code
      .replace(/^\s*(interface|type)\s+\w+[\s\S]*?;?\s*$/gm, "")
      .replace(/:\s*(number|string|boolean|any|void|unknown|never)(\[\])?/g, "");
    return runJS(stripped);
  }

  function runHTML(code) { return { ok: true, frame: code }; }

  async function runPython(code) {
    const p = await loadPy();
    let out = "";
    p.setStdout({ batched: (s) => { out += s + "\n"; } });
    p.setStderr({ batched: (s) => { out += s + "\n"; } });
    try { await p.runPythonAsync(code); return { ok: true, out: out.trimEnd() }; }
    catch (e) {
      const name = /NameError/.test(e.message) ? "ReferenceError" : /SyntaxError/.test(e.message) ? "SyntaxError" : "TypeError";
      const ar = (ERR[name] || {}).ar;
      const en = (ERR[name] || {}).en;
      return { ok: false, err: `${e.message}\n${ar}\n${en}` };
    }
  }

  async function runServer(id, code, room) {
    const r = await fetch(room + "/run", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ lang: id, code }) });
    if (!r.ok) return { ok: false, err: "السيرفر مش عارف ينفذ اللغة دي دلوقتي.\nThe server has no runner for this language yet." };
    const d = await r.json();
    if (!d.available) return { ok: false, err: "اللغة دي محتاجة مشغّل على السيرفر وهو مش متاح دلوقتي.\nThis language needs a runner on the server, and none is installed yet." };
    return d.code === 0 ? { ok: true, out: d.out || "" } : { ok: false, err: (d.err || "") + "\nالكود وقف بخطأ. الكود خرج بكود خطأ.\nThe program exited with an error." };
  }

  async function run(id, code, room) {
    const l = lang(id);
    if (l.mode === "browser") return id === "html" ? runHTML(code) : id === "typescript" ? runTS(code) : runJS(code);
    if (l.mode === "pyodide") { try { return await runPython(code); } catch { return { ok: false, err: "مكتبة بايثون مش اتحملت. محتاجة نت أول مرة.\nPyodide did not load. It needs the network the first time." }; } }
    try { return await runServer(id, code, room); } catch { return { ok: false, err: "مفيش اتصال بالسيرفر.\nNo connection to the server." }; }
  }

  const badge = (l, ar) => l.mode === "browser" ? (ar ? "بيشتغل جوه البرنامج" : "Runs inside the app")
    : l.mode === "pyodide" ? (ar ? "جوه البرنامج بعد أول تحميل" : "In the app after first load")
    : (ar ? "على السيرفر" : "On the server");

  /* ---- highlighting: the editor's own colours, the same classes the room's sample uses ----
     The classes are the ones styles.css already paints inside a code block (.k keyword, .num number,
     .fn call, plus .str and .cm for strings and comments), so the editor looks like the rest of the
     app and nothing new was invented. */
  const FAMILY = {
    javascript: "clike", typescript: "clike", java: "clike", c: "clike", cpp: "clike", csharp: "clike",
    go: "clike", rust: "clike", kotlin: "clike", swift: "clike", dart: "clike", php: "clike",
    python: "hash", ruby: "hash", bash: "hash", r: "hash", sql: "sql", html: "markup"
  };
  const KEYWORDS = {
    clike: "abstract as async await break case catch class const continue default delete do else enum export extends final finally for foreach function if implements import in instanceof interface let new null private protected public readonly return static super switch this throw try typeof undefined var void while yield true false int long double float char bool boolean byte short unsigned struct fn func package range impl trait pub use mod mut match loop where defer go chan map select type namespace using out ref params override virtual sealed object is get set print println echo string any unknown never declare",
    hash: "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass print raise return self True try while with yield do done then fi esac case function local export readonly end foreach puts require",
    sql: "select from where insert into values update set delete create table drop alter add column index join left right inner outer on group by order having limit offset distinct as and or not null is like between count sum avg min max case when then else end union all primary key foreign references",
    markup: "html head body div span script style link meta title h1 h2 h3 p a img ul li table tr td th nav main section header footer form input button"
  };
  const esc = (s) => s.replace(/[&<>]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"));

  function highlight(text, langId) {
    const fam = FAMILY[langId] || "clike";
    const kws = KEYWORDS[fam].split(" ");
    const isKw = (w) => kws.indexOf(fam === "sql" ? w.toLowerCase() : w) >= 0;
    let out = "", i = 0;
    const n = text.length;
    const push = (cls, s) => { out += cls ? '<span class="' + cls + '">' + esc(s) + "</span>" : esc(s); };
    while (i < n) {
      const c = text[i], two = text.substr(i, 2);
      if ((fam === "hash" && c === "#") || (fam === "clike" && two === "//") || (fam === "sql" && two === "--")) {
        let j = text.indexOf("\n", i); if (j < 0) j = n;
        push("cm", text.slice(i, j)); i = j; continue;
      }
      if (fam === "clike" && two === "/*") {
        let j = text.indexOf("*/", i + 2); j = j < 0 ? n : j + 2;
        push("cm", text.slice(i, j)); i = j; continue;
      }
      if (fam === "markup" && text.substr(i, 4) === "<!--") {
        let j = text.indexOf("-->", i + 4); j = j < 0 ? n : j + 3;
        push("cm", text.slice(i, j)); i = j; continue;
      }
      if (c === '"' || c === "'" || c === "`") {
        let j = i + 1;
        while (j < n && text[j] !== c) { if (text[j] === "\\") j++; j++; }
        j = Math.min(j + 1, n);
        push("str", text.slice(i, j)); i = j; continue;
      }
      if (c >= "0" && c <= "9" && !/[\w$]/.test(text[i - 1] || "")) {
        let j = i;
        while (j < n && /[0-9a-fA-FxXbB._]/.test(text[j])) j++;
        push("num", text.slice(i, j)); i = j; continue;
      }
      if (/[A-Za-z_$@]/.test(c)) {
        let j = i;
        while (j < n && /[\w$@]/.test(text[j])) j++;
        const w = text.slice(i, j);
        if (isKw(w)) push("k", w);
        else if (/^[ \t]*\(/.test(text.slice(j, j + 8))) push("fn", w);
        else out += esc(w);
        i = j; continue;
      }
      out += esc(c); i++;
    }
    return out + "\n";
  }

  /* the words a completion offers for a language: its keywords, from the same table the
     highlighter paints with, so a suggestion and a colour never disagree */
  const keywords = (langId) => (KEYWORDS[FAMILY[langId] || "clike"] || "").split(" ").filter(Boolean);

  return { L, lang, run, badge, highlight, keywords };
})();
