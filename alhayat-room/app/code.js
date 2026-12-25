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
  /* ---------- قوالب لكل مادة: a starting file per subject, not an empty editor ----------
     «قوالب لكل مادة - ready templates per subject: Word, Excel, PowerPoint, Access, Outlook, each with its starter
     code» (his list, 2026-12-24). Each one is a real, runnable starting point in the language that subject teaches:
     وورد is a document you lay out, إكسل is a sheet that adds up, بوربوينت is slides, أكسس is SQL against the
     students table the room already has, أوتلوك is a message you write. They are templates, so choosing one adds its
     files to the workspace and opens the first - it never overwrites a file the student already wrote. */
  const TEMPLATES = [
    { id: "word", name: { ar: "وورد", en: "Word" }, lang: "html", files: [{ p: "مستند.html", t:
`<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><style>
  body { font-family: 'IBM Plex Sans Arabic', serif; padding: 28px; color: #1b1b1b; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .rule { height: 2px; background: #2f9e8f; width: 64px; margin: 10px 0 18px; }
  p { line-height: 1.9; margin: 0 0 12px; }
  table { border-collapse: collapse; width: 100%; margin-top: 14px; }
  th, td { border: 1px solid #cfd6dd; padding: 8px 10px; text-align: start; font-size: 14px; }
  th { background: #f1f6f5; }
</style></head>
<body>
  <h1>تقرير: خطة التدريب الأسبوعية</h1>
  <div class="rule"></div>
  <p>اكتب هنا مقدمة قصيرة عن الأسبوع: الهدف، والموضوعات، والتمارين المطلوبة.</p>
  <table>
    <tr><th>اليوم</th><th>الموضوع</th><th>التمرين</th></tr>
    <tr><td>السبت</td><td>المتوسط</td><td>حساب متوسط خمس أرقام</td></tr>
    <tr><td>الأحد</td><td>الشرط</td><td>الزوجي والفردي</td></tr>
  </table>
</body>
</html>` }] },
    { id: "excel", name: { ar: "إكسل", en: "Excel" }, lang: "html", files: [{ p: "جدول.html", t:
`<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><style>
  body { font-family: 'IBM Plex Sans Arabic', sans-serif; padding: 22px; }
  table { border-collapse: collapse; }
  th, td { border: 1px solid #cfd6dd; padding: 7px 14px; text-align: center; }
  th { background: #f1f6f5; }
  td.sum { font-weight: 700; }
</style></head>
<body>
  <h3>درجات الاختبار</h3>
  <table>
    <tr><th>الطالب</th><th>الدرجة</th><th>النسبة</th></tr>
    <tr><td>علي</td><td id="a">80</td><td id="pa"></td></tr>
    <tr><td>منى</td><td id="b">64</td><td id="pb"></td></tr>
    <tr><td class="sum">المتوسط</td><td class="sum" id="m"></td><td></td></tr>
  </table>
  <script>
    // الدالة دي بتحسب النسبة لكل طالب، والمتوسط تحت
    const max = 100;
    const a = Number(document.getElementById("a").textContent);
    const b = Number(document.getElementById("b").textContent);
    document.getElementById("pa").textContent = (a / max) * 100 + "%";
    document.getElementById("pb").textContent = (b / max) * 100 + "%";
    document.getElementById("m").textContent = (a + b) / 2;
  </script>
</body>
</html>` }] },
    { id: "powerpoint", name: { ar: "بوربوينت", en: "PowerPoint" }, lang: "html", files: [{ p: "شرائح.html", t:
`<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><style>
  body { font-family: 'IBM Plex Sans Arabic', sans-serif; background: #eef2f4; padding: 22px; }
  section { background: #fff; border-radius: 10px; box-shadow: 0 4px 14px rgba(31,42,58,.14);
    padding: 26px; margin-bottom: 18px; }
  h1 { font-size: 26px; margin: 0 0 10px; }
  h2 { font-size: 19px; margin: 0 0 12px; }
  li { line-height: 2; }
</style></head>
<body>
  <section><h1>مقدمة في البرمجة</h1><p>مركز الحياة للتدريب المهني</p></section>
  <section><h2>إيه اللي هنتعلمه</h2>
    <ul><li>المتغيرات</li><li>الشرط</li><li>التكرار</li></ul></section>
  <section><h2>تمرين</h2><p>اطبع مربعات الأرقام من 1 لـ 5.</p></section>
</body>
</html>` }] },
    { id: "access", name: { ar: "أكسس", en: "Access" }, lang: "sql", files: [{ p: "طلاب.sql", t:
`-- قاعدة بيانات الطلاب: الجدول الأول، وبعده استعلام
CREATE TABLE students (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  mark INTEGER
);

INSERT INTO students (id, name, mark) VALUES
  (1, 'علي', 80),
  (2, 'منى', 64),
  (3, 'سارة', 92);

-- اللي نجحوا، من الأعلى للأقل
SELECT name, mark FROM students WHERE mark >= 50 ORDER BY mark DESC;` }] },
    { id: "outlook", name: { ar: "أوتلوك", en: "Outlook" }, lang: "html", files: [{ p: "رسالة.html", t:
`<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><style>
  body { font-family: 'IBM Plex Sans Arabic', sans-serif; background: #eef2f4; padding: 22px; }
  .mail { background: #fff; border: 1px solid #dbe2e8; border-radius: 10px; padding: 18px 20px; max-width: 620px; }
  .row { display: flex; gap: 10px; font-size: 13px; color: #55606b; padding: 4px 0; }
  .row b { color: #1b1b1b; min-width: 62px; }
  .body { margin-top: 14px; font-size: 14px; line-height: 1.9; }
</style></head>
<body>
  <div class="mail">
    <div class="row"><b>إلى</b><span>student@alhayat.edu</span></div>
    <div class="row"><b>الموضوع</b><span>موعد حصة يوم السبت</span></div>
    <div class="body">
      <p>أهلاً،</p>
      <p>الحصة يوم السبت الساعة 6 مساءً، وموضوعها التكرار. متنساش تجيب تمرين الأسبوع اللي فات.</p>
      <p>شكراً،<br>مركز الحياة</p>
    </div>
  </div>
</body>
</html>` }] }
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

  /* ---------- اشرح الخطأ: what this error means, and what to do about it ----------
     «اشرح الخطأ - when code fails, the app explains what the error means in Arabic and how to fix it, from the
     actual error, not a generic message» (his list, 2026-12-24). So the sentence is built from the engine's own
     message and from the line that produced it: the name the engine complained about, the line it is on, that line
     as written, and the one edit that fixes it. The class-level sentence is still there, but it is the last line
     rather than the whole answer - "a value is the wrong type" tells nobody which value, on which line. */
  /* THREE LANGUAGES, AND THE ONE THE PAGE DECLARES WINS. It used to ask "is it English", so a French page got the
     Arabic sentence. French is a language of this app now, so it has its own line here; a language with no line
     falls back to English, never to Arabic. */
  const T = (ui, ar, en, fr) => {
    const l = String(ui || "ar").toLowerCase();
    if (l.indexOf("fr") === 0) return fr == null ? en : fr;
    return l.indexOf("ar") === 0 ? ar : en;
  };
  function explain(e, code, ui) {
    const name = (e && e.name) || "Error";
    const msg = String((e && e.message) || "");
    const lines = String(code || "").split("\n");
    let who = "", line = 0, kind = "";
    let m = /^([A-Za-z_$][\w$]*) is not defined/.exec(msg);
    if (m) { who = m[1]; kind = "undefined-name"; }
    if (!kind && (m = /^([A-Za-z_$][\w$]*) is not a function/.exec(msg))) { who = m[1]; kind = "not-function"; }
    if (!kind && (m = /Cannot read propert(?:y|ies) of (undefined|null) \(reading '([^']+)'\)/.exec(msg))) { who = m[2]; kind = "read-of-null"; }
    if (!kind && (m = /Cannot set propert(?:y|ies) of (undefined|null)/.exec(msg))) { kind = "write-to-null"; }
    if (!kind && /Unexpected token|Unexpected end of input|Invalid or unexpected token/.test(msg)) { kind = "syntax"; }
    if (!kind && name === "RangeError") kind = "range";
    /* WHERE IT HAPPENED. The engine names a line in the composed function, which is not the file's line; the name it
       complained about is the better address, so the file is searched for it first and the stack is the fallback. */
    if (who) {
      const re = new RegExp("\\b" + who.replace(/[$]/g, "\\$&") + "\\b");
      for (let i = 0; i < lines.length; i++) { if (re.test(lines[i])) { line = i + 1; break; } }
    }
    if (!line && e && e.stack) {
      const mm = /<anonymous>:(\d+):(\d+)/.exec(String(e.stack));
      if (mm) line = Math.max(1, Math.min(lines.length, Number(mm[1]) - 2));
    }
    const shown = line ? lines[line - 1] : "";
    const head = T(ui, "الخطأ ده معناه إيه", "What this error means", "Ce que cette erreur veut dire");
    let why, how;
    if (kind === "undefined-name") {
      why = T(ui, `الاسم «${who}» مستخدم في الكود ومش معرّف في أي مكان.`, `The name «${who}» is used but never defined.`,
                `Le nom «${who}» est utilisé dans le code mais défini nulle part.`);
      const near = (lines.join(" ").match(/[A-Za-z_$][\w$]{2,}/g) || []).find((w) => w !== who && w.length > 3
        && (w.indexOf(who.slice(0, 3)) === 0 || who.indexOf(w.slice(0, 3)) === 0));
      how = T(ui, near ? `الأقرب ليه هو «${near}» - غالباً حرف ناقص أو زيادة في الاسم.`
                       : `عرّفه قبل ما تستخدمه، مثلاً: let ${who} = ... ;`,
                near ? `The closest name in the file is «${near}» - most likely a typo.`
                     : `Define it before you use it, e.g. let ${who} = ... ;`,
                near ? `Le nom le plus proche dans le fichier est «${near}» — sans doute une faute de frappe.`
                     : `Définissez-le avant de l’utiliser, par exemple : let ${who} = ... ;`);
    } else if (kind === "not-function") {
      why = T(ui, `«${who}» متكتب كإنه دالة وهو مش دالة.`, `«${who}» is called like a function and is not one.`,
                `«${who}» est appelé comme une fonction et n’en est pas une.`);
      how = T(ui, `اتأكد إن الاسم صح وإنه معرّف بـ function أو => قبل السطر ده.`,
                   `Check the name and that it is defined with function or => above this line.`,
                   `Vérifiez le nom, et qu’il est bien défini avec function ou => au-dessus de cette ligne.`);
    } else if (kind === "read-of-null") {
      why = T(ui, `بتقرأ «${who}» من حاجة قيمتها undefined - العنصر اللي بتقرأ منه مش موجود.`,
                   `You read «${who}» from something that is undefined - the thing you read from does not exist.`,
                   `Vous lisez «${who}» dans quelque chose qui vaut undefined — l’objet dont vous lisez n’existe pas.`);
      how = T(ui, `اتأكد إن الحاجة اتعملت قبل السطر ده، وإن الاسم مطابق، وإن فيه عنصر أصلاً.`,
                   `Make sure the thing exists before this line, and that the name matches.`,
                   `Vérifiez que la chose existe avant cette ligne, et que le nom correspond.`);
    } else if (kind === "write-to-null") {
      why = T(ui, `بتكتب في حاجة قيمتها undefined.`, `You are writing into something that is undefined.`,
                `Vous écrivez dans quelque chose qui vaut undefined.`);
      how = T(ui, `اعمل الحاجة الأول (new / {} / []) قبل ما تحط فيها قيمة.`,
                   `Create the thing first (new / {} / []) before assigning into it.`,
                   `Créez d’abord la chose (new / {} / []) avant d’y mettre une valeur.`);
    } else if (kind === "syntax") {
      why = T(ui, `الكود مكتوب بشكل مش مفهوم: قوس أو علامة ناقصة أو زيادة.`,
                   `The code is not written in a way the engine can read: a bracket or a mark is missing or extra.`,
                   `Le code n’est pas écrit d’une façon que le moteur peut lire : une parenthèse ou un signe manque ou est en trop.`);
      how = T(ui, `عدّ الأقواس {} و () و [] في السطر ${line || "ده"} - كل قوس اتفتح لازم يتقفل.`,
                   `Count the { } ( ) [ ] around line ${line || "this one"} - every one that opens has to close.`,
                   `Comptez les { } ( ) [ ] autour de la ligne ${line || "concernée"} — chaque parenthèse ouverte doit se fermer.`);
    } else if (kind === "range") {
      why = T(ui, `القيمة خرجت عن المدى المسموح.`, `A value is outside the allowed range.`,
                `Une valeur sort de la plage autorisée.`);
      how = T(ui, `راجع الأرقام في السطر ${line || "ده"}، خصوصاً الطول أو التكرار.`,
                   `Check the numbers on line ${line || "this one"}, especially sizes and repeats.`,
                   `Vérifiez les nombres de la ligne ${line || "concernée"}, surtout les tailles et les répétitions.`);
    } else {
      why = T(ui, (ERR[name] || {}).ar || "في غلطة في الكود.", (ERR[name] || {}).en || "Something went wrong in the code.",
                 (ERR[name] || {}).fr || (ERR[name] || {}).en || "Il y a une erreur dans le code.");
      how = T(ui, "اقرا السطر اللي قبله واللي بعده، والخطأ غالباً فيهم.", "Read the line before and after it - the mistake is usually there.",
                 "Lisez la ligne d’avant et celle d’après : l’erreur est souvent là.");
    }
    const where = line ? T(ui, `السطر ${line}: ${shown.trim()}`, `Line ${line}: ${shown.trim()}`, `Ligne ${line} : ${shown.trim()}`) : "";
    return [head, where, why, T(ui, "إزاي تصلحه: ", "How to fix it: ", "Comment le corriger : ") + how].filter(Boolean).join("\n");
  }

  function runJS(code, ui) {
    const out = [];
    const log = (...a) => out.push(a.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" "));
    try { new Function("console", code)({ log, error: log, warn: log, info: log }); return { ok: true, out: out.join("\n") }; }
    catch (e) {
      const name = e && e.name ? e.name : "Error";
      return { ok: false, err: `${name}: ${e && e.message ? e.message : ""}\n\n` + explain(e, code, ui) };
    }
  }

  function runTS(code, ui) {
    const stripped = code
      .replace(/^\s*(interface|type)\s+\w+[\s\S]*?;?\s*$/gm, "")
      .replace(/:\s*(number|string|boolean|any|void|unknown|never)(\[\])?/g, "");
    return runJS(stripped, ui);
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

  async function run(id, code, room, ui) {
    const l = lang(id);
    if (l.mode === "browser") return id === "html" ? runHTML(code) : id === "typescript" ? runTS(code, ui) : runJS(code, ui);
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

  return { L, lang, run, badge, highlight, keywords, explain, templates: TEMPLATES };
})();
