/* THE TOOLS SCREENS: one list, one screen per tool, drawn in the app's own classes.
 * Every tool is a spec: a name in three languages, a hint, an input, optional options, and a run that
 * returns { out, err }. Nothing here talks to the network.
 */
(function () {
  "use strict";
  var T = (window.AH && window.AH.T) || {};
  var esc = function (s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var L = function (o) { return o[(document.documentElement.lang) || "ar"] || o.ar; };

  /* ---------- the tools ---------- */
  var TOOLS = [
    { id: "json-format", g: "json", name: { ar: "تنسيق JSON", en: "JSON Formatter", fr: "Formateur JSON" },
      hint: { ar: "الصق JSON واخرج شكل مرتب.", en: "Paste JSON, get it neat.", fr: "Collez du JSON, obtenez-le net." },
      run: function (s, o) {
        var e = T.json.error(s); if (e) return { err: e.message + " (سطر " + e.line + ", عمود " + e.column + ")" };
        return { out: T.json.stringify(T.json.parse(s), o.indent === "tab" ? "\t" : Number(o.indent || 2)) };
      } },
    { id: "json-validate", g: "json", name: { ar: "التحقق من JSON", en: "JSON Validator", fr: "Validateur JSON" },
      hint: { ar: "هل النص JSON صحيح؟ ولو لأ، الخطأ فين.", en: "Is it valid, and if not, where.", fr: "Valide ou non, et où." },
      run: function (s) {
        var e = T.json.error(s);
        if (e) return { out: "خطأ: " + e.message + "\nالسطر " + e.line + "، العمود " + e.column + (e.position >= 0 ? "\nالموضع " + e.position : "") };
        return { out: "صحيح. " + Object.keys(JSON.parse(s) || {}).length + " مفتاح في الجذر." };
      } },
    { id: "json-minify", g: "json", name: { ar: "تصغير JSON", en: "JSON Minifier", fr: "Minificateur JSON" },
      hint: { ar: "نفس البيانات بأقل حجم.", en: "Same data, least bytes.", fr: "Mêmes données, moins d'octets." },
      run: function (s) { var e = T.json.error(s); if (e) return { err: e.message }; return { out: JSON.stringify(JSON.parse(s)) }; } },
    { id: "json-sort", g: "json", name: { ar: "ترتيب مفاتيح JSON", en: "JSON Sorter", fr: "Trieur JSON" },
      hint: { ar: "يرتب المفاتيح أبجديًا في كل المستويات.", en: "Sorts keys alphabetically at every level.", fr: "Trie les clés à chaque niveau." },
      run: function (s, o) { return { out: T.json.stringify(T.json.sort(JSON.parse(s)), Number(o.indent || 2)) }; } },
    { id: "json-compare", g: "json", name: { ar: "مقارنة JSON", en: "JSON Compare", fr: "Comparer JSON" },
      hint: { ar: "نصين JSON، والفرق بينهم بالمسار.", en: "Two documents, the difference by path.", fr: "Deux documents, la différence par chemin." },
      two: true, run: function (a, b) {
        var d = T.json.diff(JSON.parse(a), JSON.parse(b));
        if (!d.length) return { out: "مفيش فرق." };
        return { out: d.map(function (x) {
          if (x.kind === "changed") return x.path + ": " + JSON.stringify(x.a) + " ← " + JSON.stringify(x.b);
          if (x.kind === "added") return "+ " + x.path + ": " + JSON.stringify(x.b);
          if (x.kind === "removed") return "- " + x.path + ": " + JSON.stringify(x.a);
          return x.path + ": نوع مختلف (" + x.a + " / " + x.b + ")";
        }).join("\n") };
      } },
    { id: "json-repair", g: "json", name: { ar: "إصلاح JSON", en: "JSON Repair", fr: "Réparer JSON" },
      hint: { ar: "فواصل زيادة، تعليقات، علامات فردية، مفاتيح بلا علامات.", en: "Trailing commas, comments, single quotes, bare keys.", fr: "Virgules, commentaires, guillemets, clés nues." },
      run: function (s, o) { return { out: T.json.stringify(JSON.parse(T.json.repair(s)), Number(o.indent || 2)) }; } },
    { id: "json-flatten", g: "json", name: { ar: "تسطيح وفرد JSON", en: "JSON Flatten and Unflatten", fr: "Aplatir JSON" },
      hint: { ar: "a.b.c في سطر واحد، والعكس.", en: "a.b.c on one line, and back.", fr: "a.b.c sur une ligne, et retour." },
      opts: [{ k: "dir", v: ["flatten", "unflatten"], labels: { ar: ["تسطيح", "فرد"] } }],
      run: function (s, o) {
        var v = JSON.parse(s);
        return { out: T.json.stringify(o.dir === "unflatten" ? T.json.unflatten(v) : T.json.flatten(v), 2) };
      } },
    { id: "json-path", g: "json", name: { ar: "اختبار JSONPath", en: "JSONPath Tester", fr: "Testeur JSONPath" },
      hint: { ar: "$.a.b أو $..name أو $[0] أو $[*].id", en: "$.a.b, $..name, $[0], $[*].id", fr: "$.a.b, $..name, $[0], $[*].id" },
      opts: [{ k: "path", text: "$.a" }],
      run: function (s, o) { return { out: T.json.stringify(T.json.path(JSON.parse(s), o.path || "$"), 2) }; } },
    { id: "json-schema-gen", g: "json", name: { ar: "توليد JSON Schema", en: "JSON Schema Generator", fr: "Générateur de schéma" },
      hint: { ar: "مخطط من نموذج: الأنواع والحقول المطلوبة.", en: "A schema from a sample.", fr: "Un schéma à partir d'un exemple." },
      run: function (s) { return { out: T.json.stringify(T.json.schema(JSON.parse(s), "Root"), 2) }; } },
    { id: "json-schema-val", g: "json", name: { ar: "التحقق من JSON Schema", en: "JSON Schema Validator", fr: "Validateur de schéma" },
      hint: { ar: "الشيء الأول هو المستند، والتاني هو المخطط.", en: "First box: the document. Second: the schema.", fr: "Premier champ : le document. Second : le schéma." },
      two: true, run: function (doc, sch) {
        var errs = T.json.validate(JSON.parse(doc), JSON.parse(sch));
        return { out: errs.length ? errs.join("\n") : "مطابق للمخطط." };
      } },
    { id: "json-csv", g: "json", name: { ar: "JSON إلى CSV", en: "JSON to CSV", fr: "JSON vers CSV" },
      hint: { ar: "مصفوفة كائنات إلى جدول.", en: "An array of objects to a table.", fr: "Un tableau d'objets vers un tableau." },
      run: function (s) { return { out: T.convert.jsonToCsv(JSON.parse(s)) }; } },
    { id: "csv-json", g: "json", name: { ar: "CSV إلى JSON", en: "CSV to JSON", fr: "CSV vers JSON" },
      hint: { ar: "أول سطر عناوين، والباقي بيانات.", en: "First row is the header.", fr: "La première ligne est l'en-tête." },
      run: function (s, o) { return { out: T.json.stringify(T.convert.csvToJson(s, o.delim || ","), 2) }; },
      opts: [{ k: "delim", v: [",", ";", "\t"], labels: { ar: ["فاصلة", "فاصلة منقوطة", "تاب"] } }] },
    { id: "json-yaml", g: "json", name: { ar: "JSON إلى YAML", en: "JSON to YAML", fr: "JSON vers YAML" },
      hint: { ar: "", en: "", fr: "" }, run: function (s) { return { out: T.convert.valueToYaml(JSON.parse(s)) }; } },
    { id: "yaml-json", g: "json", name: { ar: "YAML إلى JSON", en: "YAML to JSON", fr: "YAML vers JSON" },
      hint: { ar: "", en: "", fr: "" }, run: function (s) { return { out: T.json.stringify(T.convert.yamlToValue(s), 2) }; } },
    { id: "json-xml", g: "json", name: { ar: "JSON إلى XML", en: "JSON to XML", fr: "JSON vers XML" },
      hint: { ar: "", en: "", fr: "" }, run: function (s) { return { out: T.convert.valueToXml(JSON.parse(s), "root", 2, 0) }; } },
    { id: "json-java", g: "json", name: { ar: "JSON إلى Java", en: "JSON to Java", fr: "JSON vers Java" },
      hint: { ar: "كلاسات من نموذج.", en: "Classes from a sample.", fr: "Des classes depuis un exemple." },
      opts: [{ k: "cls", text: "Root" }], run: function (s, o) { return { out: T.convert.java(JSON.parse(s), o.cls || "Root") }; } },
    { id: "json-ts", g: "json", name: { ar: "JSON إلى TypeScript", en: "JSON to TypeScript", fr: "JSON vers TypeScript" },
      hint: { ar: "واجهات من نموذج.", en: "Interfaces from a sample.", fr: "Des interfaces depuis un exemple." },
      opts: [{ k: "cls", text: "Root" }], run: function (s, o) { return { out: T.convert.ts(JSON.parse(s), o.cls || "Root") }; } },
    { id: "json-python", g: "json", name: { ar: "JSON إلى Python", en: "JSON to Python", fr: "JSON vers Python" },
      hint: { ar: "TypedDict من نموذج.", en: "TypedDict from a sample.", fr: "TypedDict depuis un exemple." },
      opts: [{ k: "cls", text: "Root" }], run: function (s, o) { return { out: T.convert.python(JSON.parse(s), o.cls || "Root") }; } },
    { id: "json-go", g: "json", name: { ar: "JSON إلى Go", en: "JSON to Go", fr: "JSON vers Go" },
      hint: { ar: "struct من نموذج.", en: "A struct from a sample.", fr: "Une struct depuis un exemple." },
      opts: [{ k: "cls", text: "Root" }], run: function (s, o) { return { out: T.convert.go(JSON.parse(s), o.cls || "Root") }; } },
    { id: "json-csharp", g: "json", name: { ar: "JSON إلى C#", en: "JSON to C#", fr: "JSON vers C#" },
      hint: { ar: "كلاس من نموذج.", en: "A class from a sample.", fr: "Une classe depuis un exemple." },
      opts: [{ k: "cls", text: "Root" }], run: function (s, o) { return { out: T.convert.csharp(JSON.parse(s), o.cls || "Root") }; } },
    { id: "json-stringify", g: "json", name: { ar: "JSON Stringify", en: "JSON Stringify", fr: "JSON Stringify" },
      hint: { ar: "نص فيه JSON كسلسلة، زي ما بيتكتب في كود.", en: "A JSON string, as you would write it in code.", fr: "Une chaîne JSON, comme dans le code." },
      run: function (s) { return { out: JSON.stringify(JSON.parse(s) ? s : s) }; } },
    { id: "string-json", g: "json", name: { ar: "نص إلى JSON", en: "String to JSON", fr: "Chaîne vers JSON" },
      hint: { ar: "سلسلة مهربة، واخرج الكائن.", en: "An escaped string, get the object.", fr: "Une chaîne échappée, obtenez l'objet." },
      run: function (s) {
        var t = s.trim();
        if (t.charAt(0) === '"') { try { t = JSON.parse(t); } catch (e) {} }
        return { out: T.json.stringify(JSON.parse(t), 2) };
      } },
    { id: "tsv-json", g: "json", name: { ar: "TSV إلى JSON", en: "TSV to JSON", fr: "TSV vers JSON" },
      hint: { ar: "ملف بتاب بدل الفاصلة.", en: "Tabs instead of commas.", fr: "Des tabulations." },
      run: function (s) { return { out: T.json.stringify(T.convert.csvToJson(s, "\t"), 2) }; } },
    { id: "jsonl-json", g: "json", name: { ar: "JSON Lines إلى JSON", en: "JSON Lines to JSON", fr: "JSON Lines vers JSON" },
      hint: { ar: "كائن في كل سطر، واخرج مصفوفة.", en: "One object per line, out comes an array.", fr: "Un objet par ligne, sort un tableau." },
      run: function (s) {
        var rows = s.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l, i) {
          try { return JSON.parse(l); } catch (e) { throw new Error("سطر " + (i + 1) + ": " + e.message); }
        });
        return { out: T.json.stringify(rows, 2) };
      } },
    { id: "xml-json", g: "json", name: { ar: "XML إلى JSON", en: "XML to JSON", fr: "XML vers JSON" },
      hint: { ar: "نفس الشكل اللي بيطلعه الموقع: الجذر مفتاح، والأبناء كائنات.", en: "The root becomes a key, children become objects.", fr: "La racine devient une clé." },
      run: function (s) { return { out: T.json.stringify(T.convert.xmlToValue(s), 2) }; } },
    { id: "json-excel", g: "json", name: { ar: "JSON إلى Excel", en: "JSON to Excel", fr: "JSON vers Excel" },
      hint: { ar: "مصفوفة كائنات إلى ملف xlsx ينفتح في إكسل.", en: "An array of objects to a real xlsx file.", fr: "Un tableau d'objets vers un fichier xlsx." },
      download: true, run: function (s, o) {
        var v = JSON.parse(s);
        var bytes = T.excel.toBytes(v, o.sheet || "Sheet1");
        return { out: "ملف جاهز: " + bytes.length + " بايت، " + (Array.isArray(v) ? v.length : 1) + " صف.", blob: bytes,
          name: (o.file || "data") + ".xlsx" };
      },
      opts: [{ k: "sheet", text: "Sheet1" }, { k: "file", text: "data" }] },
    { id: "excel-json", g: "json", name: { ar: "Excel إلى JSON", en: "Excel to JSON", fr: "Excel vers JSON" },
      hint: { ar: "اختار ملف xlsx واخرج البيانات JSON. لو فيه أكتر من ورقة تطلع كائن لكل ورقة.", en: "Pick an xlsx, get JSON. More than one sheet comes out as an object per sheet.", fr: "Choisissez un xlsx, obtenez du JSON." },
      file: true, run: function (bytes) { return { out: T.json.stringify(T.excel.fromBytes(bytes), 2) }; } },
    { id: "xml-format", g: "xml", name: { ar: "تنسيق XML", en: "XML Formatter", fr: "Formateur XML" },
      hint: { ar: "XML مرتب بمسافات تختارها.", en: "Neat XML, with the indent you choose.", fr: "XML net, indentation au choix." },
      opts: [{ k: "indent", v: ["2", "4", "tab"], labels: { ar: ["مسافتين", "٤ مسافات", "تاب"] } }],
      run: function (s, o) { return { out: T.xml.format(s, o.indent) }; } },
    { id: "xml-validate", g: "xml", name: { ar: "التحقق من XML", en: "XML Validator", fr: "Validateur XML" },
      hint: { ar: "هل النص XML سليم؟ ولو لأ، الخطأ فين.", en: "Is it well formed, and if not, where.", fr: "Bien formé ou non, et où." },
      run: function (s) {
        var r = T.xml.wellFormed(s);
        return { out: r.ok ? "سليم. الجذر " + r.root + "، و" + r.elements + " عنصر." : "خطأ: " + r.message };
      } },
    { id: "xsd-validate", g: "xml", name: { ar: "التحقق من XSD", en: "XSD Validator", fr: "Validateur XSD" },
      hint: { ar: "المستند أول، والمخطط XSD تاني. بيراجع العناصر المطلوبة والترتيب والأنواع، ومش بيراجع كل حاجة في XSD.", en: "Document first, schema second. Checks required elements, order and simple types, not the whole of XSD.", fr: "Document puis schéma. Éléments requis, ordre, types simples." },
      two: true, run: function (doc, sch) {
        var errs = T.xml.xsdValidate(doc, sch);
        return { out: errs.length ? errs.join("\n") : "مطابق للمخطط في الحدود اللي بيفحصها." };
      } },
    { id: "xml-viewer", g: "xml", name: { ar: "عارض XML", en: "XML Viewer", fr: "Visionneuse XML" },
      hint: { ar: "الشجرة كاملة بمسافات، والجذر الأول.", en: "The whole tree, indented, root first.", fr: "L'arbre entier, indenté." },
      run: function (s) { return { out: T.xml.format(s, 2) }; } },
    { id: "xml-parser", g: "xml", name: { ar: "تحليل XML", en: "XML Parser", fr: "Analyseur XML" },
      hint: { ar: "ملخص: الجذر، وعدد العناصر، وأسماء الوسوم.", en: "Root, element count, tag names.", fr: "Racine, éléments, balises." },
      run: function (s) {
        var d = T.xml.doc(s);
        var all = d.getElementsByTagName("*");
        var names = {};
        Array.prototype.forEach.call(all, function (e) { names[e.nodeName] = (names[e.nodeName] || 0) + 1; });
        var list = Object.keys(names).map(function (k) { return k + " × " + names[k]; }).join("\n");
        return { out: "الجذر: " + d.documentElement.nodeName + "\nالعناصر: " + all.length + "\n\n" + list };
      } },
    { id: "xpath", g: "xml", name: { ar: "اختبار XPath", en: "XPath Tester", fr: "Testeur XPath" },
      hint: { ar: "//اسم أو /الجذر/ابن أو //*[@id].", en: "//name, /root/child, //*[@id].", fr: "//nom, /racine/enfant." },
      opts: [{ k: "expr", text: "//*" }],
      run: function (s, o) { return { out: T.xml.xpath(s, o.expr || "//*") }; } },
    { id: "xsd-gen", g: "xml", name: { ar: "توليد XSD", en: "XSD Generator", fr: "Générateur XSD" },
      hint: { ar: "مخطط من نموذج XML.", en: "A schema from a sample.", fr: "Un schéma depuis un exemple." },
      run: function (s) { return { out: T.xml.xsdFrom(s) }; } },
    { id: "xslt", g: "xml", name: { ar: "تحويل XSLT", en: "XSLT Transformer", fr: "Transformateur XSLT" },
      hint: { ar: "XML أول، وملف XSL تاني.", en: "XML first, the XSL second.", fr: "XML puis XSL." },
      two: true, run: function (a, b) { return { out: T.xml.xslt(a, b) }; } },
    { id: "xsl-viewer", g: "xml", name: { ar: "عارض XSL", en: "XSL Viewer", fr: "Visionneuse XSL" },
      hint: { ar: "شكل ملف الـ XSL مرتب، وقوالب المطابقة.", en: "The stylesheet, indented, with its templates.", fr: "La feuille, indentée, avec ses modèles." },
      run: function (s) {
        var d = T.xml.doc(s);
        var t = d.getElementsByTagName("xsl:template");
        var list = Array.prototype.map.call(t, function (x) { return x.getAttribute("match") || x.getAttribute("name") || "?"; });
        return { out: T.xml.format(s, 2) + "\n\nالقوالب: " + list.length + "\n" + list.join("\n") };
      } },
    { id: "xml-compare", g: "xml", name: { ar: "مقارنة XML", en: "XML Compare", fr: "Comparer XML" },
      hint: { ar: "نصين XML، والفرق بالمسار.", en: "Two documents, the difference by path.", fr: "Deux documents, la différence par chemin." },
      two: true, run: function (a, b) {
        var d = T.xml.compare(a, b);
        if (!d.length) return { out: "مفيش فرق." };
        return { out: d.map(function (x) {
          if (x.kind === "changed") return x.path + ": " + JSON.stringify(x.a) + " ← " + JSON.stringify(x.b);
          if (x.kind === "added") return "+ " + x.path + ": " + JSON.stringify(x.b);
          if (x.kind === "removed") return "- " + x.path + ": " + JSON.stringify(x.a);
          return x.path + ": نوع مختلف";
        }).join("\n") };
      } },
    { id: "xml-minify", g: "xml", name: { ar: "تصغير XML", en: "XML Minifier", fr: "Minificateur XML" },
      hint: { ar: "نفس المستند بأقل حجم.", en: "Same document, least bytes.", fr: "Même document, moins d'octets." },
      run: function (s) { return { out: T.xml.minify(s) }; } },
    { id: "csv-xml", g: "xml", name: { ar: "CSV إلى XML", en: "CSV to XML", fr: "CSV vers XML" },
      hint: { ar: "أول سطر عناوين، وكل صف عنصر.", en: "First row is the header, each row an element.", fr: "Première ligne : en-tête." },
      opts: [{ k: "row", text: "row" }],
      run: function (s, o) {
        var rows = T.convert.csvToJson(s, ",");
        var name = (o.row || "row").replace(/[^A-Za-z0-9_-]/g, "") || "row";
        var body = rows.map(function (r) {
          return "  <" + name + ">" + Object.keys(r).map(function (k) {
            var tag = k.replace(/[^A-Za-z0-9_-]/g, "_") || "field";
            return "<" + tag + ">" + T.xml.escape(r[k]) + "</" + tag + ">";
          }).join("") + "</" + name + ">";
        }).join("\n");
        return { out: '<?xml version="1.0" encoding="UTF-8"?>\n<rows>\n' + body + "\n</rows>" };
      } },
    { id: "xml-csv", g: "xml", name: { ar: "XML إلى CSV", en: "XML to CSV", fr: "XML vers CSV" },
      hint: { ar: "كل عنصر صف، والمسار عمود.", en: "One row per element, the path as a column.", fr: "Une ligne par élément." },
      run: function (s) { return { out: T.xml.toCsv(s, ",") }; } },
    { id: "xml-excel", g: "xml", name: { ar: "XML إلى Excel", en: "XML to Excel", fr: "XML vers Excel" },
      hint: { ar: "ملف xlsx من عناصر XML.", en: "An xlsx from the XML elements.", fr: "Un xlsx depuis le XML." },
      download: true, opts: [{ k: "file", text: "xml-data" }],
      run: function (s, o) {
        var v = T.xml.value(s);
        var bytes = T.excel.toBytes(v, "XML");
        return { out: "ملف جاهز: " + bytes.length + " بايت.", blob: bytes, name: (o.file || "xml-data") + ".xlsx" };
      } },
    { id: "xml-java", g: "xml", name: { ar: "XML إلى Java", en: "XML to Java", fr: "XML vers Java" },
      hint: { ar: "كلاسات من عناصر XML.", en: "Classes from the XML elements.", fr: "Des classes depuis le XML." },
      opts: [{ k: "cls", text: "Root" }],
      run: function (s, o) {
        var v = T.xml.value(s);
        return { out: T.convert.java(v, o.cls || "Root") };
      } },
    { id: "json-viewer", g: "json", name: { ar: "عارض JSON", en: "JSON Viewer", fr: "Visionneuse JSON" },
      hint: { ar: "شجرة قابلة للفتح والقفل مع المسار.", en: "A tree you can open, with the path.", fr: "Un arbre ouvrable, avec le chemin." },
      tree: true, run: function (s) { return { out: T.json.stringify(JSON.parse(s), 2) }; } }
  ];
  window.AH_TOOLS = { list: TOOLS, L: L, esc: esc };
})();

/* ---------- the screens ---------- */
(function () {
  "use strict";
  var A = window.AH_TOOLS, T = (window.AH && window.AH.T) || {};
  var esc = A.esc, L = A.L;
  var GROUPS = {
    json: { ar: "JSON", en: "JSON", fr: "JSON" },
    xml: { ar: "XML", en: "XML", fr: "XML" },
    html: { ar: "HTML", en: "HTML", fr: "HTML" },
    code: { ar: "CSS وJavaScript وPHP", en: "CSS, JS and PHP", fr: "CSS, JS et PHP" },
    yaml: { ar: "YAML", en: "YAML", fr: "YAML" },
    csv: { ar: "CSV وExcel", en: "CSV and Excel", fr: "CSV et Excel" },
    sql: { ar: "SQL", en: "SQL", fr: "SQL" },
    escape: { ar: "الهروب من الرموز", en: "Escape", fr: "Échappement" },
    encode: { ar: "الترميز وفك الترميز", en: "Encode and Decode", fr: "Encodage" },
    hash: { ar: "التجزئة", en: "Hash", fr: "Hachage" },
    regex: { ar: "التعابير النمطية", en: "Regex", fr: "Regex" },
    cron: { ar: "Cron", en: "Cron", fr: "Cron" },
    qr: { ar: "QR", en: "QR", fr: "QR" }
  };
  A.groups = GROUPS;

  A.viewList = function () {
    var byGroup = {};
    A.list.forEach(function (t) { (byGroup[t.g] = byGroup[t.g] || []).push(t); });
    var body = Object.keys(GROUPS).filter(function (g) { return byGroup[g]; }).map(function (g) {
      return '<section class="card"><div class="hd" style="padding:0 0 8px"><div><h1 style="font-size:16px">' + esc(L(GROUPS[g])) +
        '</h1><span class="lic">' + byGroup[g].length + '</span></div></div>' +
        byGroup[g].map(function (t) {
          return '<div class="row" data-tool="' + esc(t.id) + '"><div class="tx"><b>' + esc(L(t.name)) + '</b>' +
            (L(t.hint) ? '<small>' + esc(L(t.hint)) + '</small>' : "") + '</div></div>';
        }).join("") + "</section>";
    }).join("");
    return '<div class="hd"><div><h1>' + esc(L({ ar: "الأدوات", en: "Tools", fr: "Outils" })) +
      '</h1><span class="lic">' + A.list.length + "</span></div></div>" + body +
      '<section class="card" style="padding:12px 14px"><div class="tx"><small style="color:var(--txt-55)">' +
      esc(L({
        ar: "Parquet to CSV مش موجود هنا. قارئ Parquet محتاج مكتبة كبيرة، والقراءة الغلط بتطلع جدول أرقام ملهاش معنى، فسايبينه بره لحد ما يطلبه حد.",
        en: "Parquet to CSV is not here. A faithful Parquet reader is a large library and a wrong one prints a table of nonsense, so it stays out until someone asks.",
        fr: "Parquet vers CSV n'est pas ici. Un lecteur Parquet fidèle demande une grosse bibliothèque, et un mauvais lecteur imprime un tableau absurde."
      })) + "</small></div></section>";
  };

  var TA = 'display:block;width:100%;box-sizing:border-box;background:var(--s2);color:var(--txt);border:1px solid var(--hair);border-radius:12px;padding:10px;min-height:140px;font-family:var(--mono,monospace);font-size:13px;direction:ltr;text-align:left;resize:vertical';
  var SEL = 'background:var(--s2);color:var(--txt);border:1px solid var(--hair);border-radius:10px;padding:8px 10px;font:inherit';
  var BTNS = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px';
  A.viewTool = function (id) {
    var t = A.list.filter(function (x) { return x.id === id; })[0];
    if (!t) return A.viewList();
    var opts = (t.opts || []).map(function (o) {
      /* THE OPTION LIST IS THE APP'S OWN PICKER. A native <select> opens the system's sheet - white in the dark
         theme - the same defect the language picker was fixed for. The chosen value lives in a hidden field beside
         the picker, so the run reads it from [data-opt] exactly as it always did. */
      var ctrl = o.v
        ? (function () {
            var lab = (o.labels && (o.labels[document.documentElement.lang || "ar"] || o.labels.ar) || o.v);
            var items = o.v.map(function (v, i) { return { v: String(v), label: String(lab[i] || v) }; });
            var first = String(o.v[0]);
            return '<span style="display:block;width:100%">' + pickerHTML("toolopt-" + o.k, "tool-pick", items, first, o.k) +
              '<input type="hidden" data-opt="' + esc(o.k) + '" value="' + esc(first) + '"></span>';
          })()
        : '<input style="' + SEL + ';min-width:120px" data-opt="' + esc(o.k) + '" value="' + esc(o.text || "") + '">';
      return '<label style="display:flex;align-items:center;gap:10px;justify-content:space-between;margin-top:10px">' +
        '<b style="font-size:13px">' + esc(o.k) + "</b>" + ctrl + "</label>";
    }).join("");
    var fileRow = t.file ? '<input id="toolFile" type="file" accept=".xlsx,.xls,.csv" style="' + SEL + ';width:100%;margin-top:10px">' : "";
    return '<div data-toolid="' + esc(t.id) + '"><div class="hd"><div><h1>' + esc(L(t.name)) + '</h1><span class="lic">' + esc(L(t.hint)) + "</span></div></div>" +
      '<section class="card" style="padding:14px">' +
        (t.file ? fileRow : "") +
        (t.file ? "" : '<textarea id="toolIn" spellcheck="false" style="' + TA + '" placeholder="' + esc(L({ ar: "الصق هنا", en: "Paste here", fr: "Collez ici" })) + '"></textarea>') +
        (t.two ? '<textarea id="toolIn2" spellcheck="false" style="' + TA + ';margin-top:8px" placeholder="' + esc(L({ ar: "المستند التاني أو المخطط", en: "Second document or schema", fr: "Second document" })) + '"></textarea>' : "") +
        opts +
        '<div style="' + BTNS + '"><button class="btn" id="toolRun" style="flex:1 1 120px">' + esc(L({ ar: "نفّذ", en: "Run", fr: "Exécuter" })) + "</button>" +
        '<button class="btn btn-sm" id="toolClear" style="flex:0 0 auto;width:auto;padding:8px 20px">' + esc(L({ ar: "مسح", en: "Clear", fr: "Effacer" })) + "</button>" +
        '<button class="btn btn-sm" id="toolSave" style="display:none;flex:0 0 auto;width:auto;padding:8px 20px">' + esc(L({ ar: "حفظ الملف", en: "Save file", fr: "Enregistrer" })) + "</button></div>" +
      "</section>" +
      '<section class="card" style="padding:14px"><b style="font-size:13px">' + esc(L({ ar: "النتيجة", en: "Result", fr: "Résultat" })) + "</b>" +
      '<pre id="toolOut" style="white-space:pre-wrap;word-break:break-word;direction:ltr;text-align:left;margin:8px 0 0;min-height:64px;font-family:var(--mono,monospace);font-size:13px;color:var(--txt-55)">' + esc(L({ ar: "النتيجة هتظهر هنا", en: "The result appears here", fr: "Le résultat apparaît ici" })) + '</pre></section>' +
      '<div style="' + BTNS + ';padding:0 2px 8px"><button class="btn btn-sm" id="toolBack" style="flex:0 0 auto;width:auto;padding:8px 20px">' + esc(L({ ar: "رجوع للأدوات", en: "All tools", fr: "Tous les outils" })) + "</button></div></div>";
  };

  A.wire = function (root) {
    var q = function (s) { return root.querySelector(s); };
    /* every option list on a tool screen answers to a row press and writes the choice into its own hidden field */
    root.querySelectorAll("[data-pick^='toolopt-']").forEach(function (box) {
      var hid = box.parentElement ? box.parentElement.querySelector("[data-opt]") : null;
      wirePicker(root, box.getAttribute("data-pick"), function (v) { if (hid) hid.value = v; });
    });
    var back = q("#toolBack");
    if (back) back.onclick = function () { location.hash = "#/tools"; };
    root.querySelectorAll("[data-tool]").forEach(function (el) {
      el.onclick = function () { location.hash = "#/tool/" + el.getAttribute("data-tool"); };
    });
    var run = q("#toolRun");
    if (!run) return;
    /* THE FILE A TOOL RETURNS CARRIES ITS OWN NAME AND TYPE. This was hardcoded to data.xlsx with the Excel MIME
       type, which was right for the two Excel tools and wrong for every file tool added after them: a decoded
       image or a PDF came out of the save button named .xlsx. A tool that returns a blob says what it is. */
    var lastFile = null, lastName = "data.xlsx", lastMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    run.onclick = function () {
      var holder = root.querySelector("[data-toolid]");
      var tid = holder ? holder.getAttribute("data-toolid") : "";
      var t = A.list.filter(function (x) { return x.id === tid; })[0];
      if (!t) return;
      var o = {};
      root.querySelectorAll("[data-opt]").forEach(function (el) { o[el.getAttribute("data-opt")] = el.value; });
      var out = q("#toolOut"), save = q("#toolSave");
      var a = (q("#toolIn") || {}).value || "", b = (q("#toolIn2") || {}).value || "";
      function show(r) {
        out.textContent = r.err ? "✗ " + r.err : r.out;
        out.style.color = r.err ? "var(--danger)" : "var(--txt)";
        lastFile = r.blob || null;
        if (r.name) lastName = String(r.name);
        if (r.mime) lastMime = String(r.mime);
        if (save) save.style.display = lastFile ? "" : "none";
      }
      try {
        if (t.file) {
          var f = (q("#toolFile") || {}).files;
          if (!f || !f[0]) { show({ err: A.L({ ar: "اختار ملف الأول", en: "Pick a file first", fr: "Choisissez un fichier" }) }); return; }
          var rd = new FileReader();
          /* A FILE TOOL GETS ITS OPTIONS TOO. This called run(bytes) with no second argument, so every option on a
             file tool was silently ignored - the table name, the sheet name, the download name. Measured
             2026-12-27: Excel to SQL with the table set to "xl" still wrote CREATE TABLE data. */
          var fo = {};
          root.querySelectorAll("[data-opt]").forEach(function (el) { fo[el.getAttribute("data-opt")] = el.value; });
          rd.onload = function () {
            try { show(t.run(new Uint8Array(rd.result), fo)); }
            catch (e) { show({ err: e.message || String(e) }); }
          };
          rd.onerror = function () { show({ err: "مقدرتش أقرا الملف" }); };
          rd.readAsArrayBuffer(f[0]);
          return;
        }
        show(t.two ? t.run(a, b, o) : t.run(a, o));
      } catch (e) {
        show({ err: e && e.message ? e.message : String(e) });
      }
    };
    var saveBtn = q("#toolSave");
    if (saveBtn) saveBtn.onclick = function () {
      if (!lastFile) return;
      var tid2 = (root.querySelector("[data-toolid]") || {}).getAttribute ? root.querySelector("[data-toolid]").getAttribute("data-toolid") : "";
      var t2 = A.list.filter(function (x) { return x.id === tid2; })[0];
      var nm = lastName;
      if (t2 && !/\.[a-z0-9]{2,5}$/i.test(nm)) {
        try { var oo = {}; root.querySelectorAll("[data-opt]").forEach(function (el) { oo[el.getAttribute("data-opt")] = el.value; }); nm = (oo.file || "data") + ".xlsx"; } catch (e) {}
      }
      var blob = new Blob([lastFile], { type: lastMime });
      var url = URL.createObjectURL(blob);
      var a2 = document.createElement("a");
      a2.href = url; a2.download = nm; document.body.appendChild(a2); a2.click();
      setTimeout(function () { URL.revokeObjectURL(url); a2.remove(); }, 2000);
    };
    var clr = q("#toolClear");
    if (clr) clr.onclick = function () {
      ["#toolIn", "#toolIn2"].forEach(function (s) { var el = q(s); if (el) el.value = ""; });
      var o2 = q("#toolOut"); if (o2) { o2.textContent = A.L({ ar: "النتيجة هتظهر هنا", en: "The result appears here", fr: "Le résultat apparaît ici" }); o2.style.color = "var(--txt-55)"; }
    };
  };
})();
