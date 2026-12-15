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

  return { L, lang, run, badge };
})();
