/* THE SECOND TOOLS LIBRARY, SCREENS. Appends to the registry tools-ui.js builds, so the list, the groups, the
 * router and the run/clear/save buttons are the ones already in the app - this file adds entries, not a second
 * way of drawing them.
 *
 * Load after tools-ui.js.
 */
(function () {
  "use strict";
  var A = window.AH_TOOLS;
  if (!A) return;
  var M = (window.AH && window.AH.M) || {};
  var L = A.L, esc = A.esc;

  function need() {
    if (!M.esc) throw new Error("مكتبة الأدوات التانية مش محمّلة");
  }
  function out(s) { return { out: String(s == null ? "" : s) }; }
  function rows(r) { return r; }

  var ALGS = ["SHA-256", "SHA-1", "SHA-512", "MD5"];
  var ALG_LABEL = { ar: ["SHA-256", "SHA-1", "SHA-512", "MD5"] };

  var MORE = [
    /* ---------- escape ---------- */
    { id: "html-escape", g: "escape", name: { ar: "HTML Escape", en: "HTML Escape", fr: "Échappement HTML" },
      hint: { ar: "يخلّي النص آمن يحطه في صفحة: & < > \" ' تبقى رموز.", en: "Make text safe to put in a page.", fr: "Rend le texte sûr pour une page." },
      opts: [{ k: "dir", v: ["encode", "decode"], labels: { ar: ["تهريب", "فك التهريب"], en: ["escape", "unescape"], fr: ["échapper", "déséchapper"] } }],
      run: function (s, o) { need(); return out(o.dir === "decode" ? M.esc.unhtml(s) : M.esc.html(s)); } },

    { id: "html-entities", g: "escape", name: { ar: "ترميز وفك HTML Entities", en: "HTML Entities Encoder and Decoder", fr: "Entités HTML" },
      hint: { ar: "كل حرف مش ASCII يبقى &name; أو &#NNN;، والعكس.", en: "Non-ASCII to &name; or &#NNN;, and back.", fr: "Non-ASCII vers entité, et retour." },
      opts: [{ k: "dir", v: ["encode", "decode"], labels: { ar: ["ترميز", "فك"], en: ["encode", "decode"], fr: ["encoder", "décoder"] } }],
      run: function (s, o) { need(); return out(o.dir === "decode" ? M.esc.entitiesDecode(s) : M.esc.entitiesEncode(s)); } },

    { id: "xml-escape", g: "escape", name: { ar: "XML Escape", en: "XML Escape", fr: "Échappement XML" },
      hint: { ar: "& < > \" ' ورموز التحكم تبقى صالحة في XML.", en: "& < > quotes and control characters made legal in XML.", fr: "Caractères rendus légaux en XML." },
      run: function (s) { need(); return out(M.esc.xml(s)); } },

    { id: "json-escape", g: "escape", name: { ar: "JSON Escape", en: "JSON Escape", fr: "Échappement JSON" },
      hint: { ar: "نص يتحوّل لسلسلة JSON مهربة، والعكس.", en: "Text to an escaped JSON string, and back.", fr: "Texte vers chaîne JSON échappée." },
      opts: [{ k: "dir", v: ["encode", "decode"], labels: { ar: ["تهريب", "فك"], en: ["escape", "unescape"], fr: ["échapper", "déséchapper"] } }],
      run: function (s, o) {
        need();
        if (o.dir !== "decode") return out(M.esc.json(s));
        var t = String(s).trim();
        if (t.charAt(0) === '"') { try { return out(JSON.parse(t)); } catch (e) {} }
        try { return out(JSON.parse('"' + t + '"')); } catch (e) { throw new Error("السلسلة مش مهربة صح: " + e.message); }
      } },

    { id: "js-escape", g: "escape", name: { ar: "JavaScript Escape", en: "JavaScript Escape", fr: "Échappement JavaScript" },
      hint: { ar: "سلسلة تصلح تحطها في كود JavaScript.", en: "A string you can paste into JavaScript source.", fr: "Chaîne utilisable dans du code JavaScript." },
      opts: [{ k: "nonAscii", v: ["keep", "escape"], labels: { ar: ["سيب العربي", "حوّل كله \\u"], en: ["keep non-ASCII", "escape all"], fr: ["garder", "échapper"] } }],
      run: function (s, o) { need(); return out(M.esc.js(s, o.nonAscii)); } },

    { id: "csv-escape", g: "escape", name: { ar: "CSV Escape", en: "CSV Escape", fr: "Échappement CSV" },
      hint: { ar: "يعيد كتابة كل حقل بالشكل الصحيح: علامات مزدوجة حوالين اللي فيه فاصلة أو سطر.", en: "Rewrites every field correctly quoted for CSV.", fr: "Réécrit chaque champ correctement." },
      opts: [{ k: "delim", v: [",", ";", "\t"], labels: { ar: ["فاصلة ,", "فاصلة منقوطة ;", "تاب"] } }],
      run: function (s, o) { need(); return out(M.esc.csv(s, o.delim || ",")); } },

    { id: "sql-escape", g: "escape", name: { ar: "SQL Escape", en: "SQL Escape", fr: "Échappement SQL" },
      hint: { ar: "علامة التنصيص المفردة تبقى '' بدل ما تكسر الاستعلام.", en: "A single quote becomes '', so it cannot break the query.", fr: "L'apostrophe devient ''." },
      opts: [{ k: "mode", v: ["quote", "backslash"], labels: { ar: ["تنصيص مزدوج ''", "وكمان الشرطة المائلة"], en: ["quotes only", "and backslashes"], fr: ["guillemets", "et barres obliques"] } }],
      run: function (s, o) { need(); return out(M.esc.sql(s, o.mode)); } },

    /* ---------- encode ---------- */
    { id: "url-codec", g: "encode", name: { ar: "URL Encoder and Decoder", en: "URL Encoder and Decoder", fr: "Encodeur URL" },
      hint: { ar: "ترميز نص عشان يبقى آمن في رابط، أو فك ترميزه.", en: "Encode text to be safe in a URL, or decode it back.", fr: "Encoder pour une URL, ou décoder." },
      opts: [
        { k: "dir", v: ["encode", "decode"], labels: { ar: ["ترميز", "فك"], en: ["encode", "decode"], fr: ["encoder", "décoder"] } },
        { k: "mode", v: ["component", "uri"], labels: { ar: ["جزء من رابط", "رابط كامل"], en: ["one part", "whole URL"], fr: ["une partie", "URL entière"] } },
        { k: "plus", v: ["keep", "plus"], labels: { ar: ["+ تفضل +", "+ تبقى مسافة"], en: ["keep +", "+ means space"], fr: ["garder +", "+ = espace"] } }
      ],
      run: function (s, o) {
        need();
        return out(o.dir === "decode" ? M.enc.unurl(s, o.plus) : M.enc.url(s, o.mode));
      } },

    { id: "base64-codec", g: "encode", name: { ar: "Base64 Encoder and Decoder", en: "Base64 Encoder and Decoder", fr: "Encodeur Base64" },
      hint: { ar: "نص عربي أو إنجليزي يتحوّل Base64 صح، والعكس.", en: "Text to Base64 and back, Arabic included.", fr: "Texte vers Base64 et retour." },
      opts: [{ k: "dir", v: ["encode", "decode"], labels: { ar: ["ترميز", "فك"], en: ["encode", "decode"], fr: ["encoder", "décoder"] } }],
      run: function (s, o) {
        need();
        if (o.dir === "decode") return out(M.bytes.to(M.enc.unb64(s)));
        return out(M.enc.b64(s));
      } },

    { id: "base64-image", g: "encode", name: { ar: "Base64 إلى صورة", en: "Base64 to Image", fr: "Base64 vers image" },
      hint: { ar: "الصق Base64 أو data: URL، وهات الصورة ملف تنزّله.", en: "Paste Base64 or a data URL, get the image file.", fr: "Collez du Base64, obtenez l'image." },
      run: function (s) {
        need();
        var d = M.enc.fromDataUrl(s);
        if (!d.bytes.length) throw new Error("مفيش بيانات في النص ده");
        var t = M.enc.sniff(d.bytes);
        if (t.mime.indexOf("image/") !== 0 && d.mime.indexOf("image/") !== 0) throw new Error("البيانات دي مش صورة (" + (d.mime || t.mime) + ")");
        var mime = d.mime.indexOf("image/") === 0 ? d.mime : t.mime;
        var ext = mime.split("/")[1].replace("jpeg", "jpg");
        return { out: "صورة " + mime + "، " + d.bytes.length + " بايت. اضغط حفظ الملف.", blob: d.bytes, name: "image." + ext, mime: mime };
      } },

    { id: "image-base64", g: "encode", name: { ar: "صورة إلى Base64", en: "Image to Base64", fr: "Image vers Base64" },
      hint: { ar: "اختار صورة، واخرج data: URL كامل.", en: "Pick an image, get a full data URL.", fr: "Choisissez une image, obtenez un data URL." },
      file: true,
      run: function (bytes) {
        need();
        var b = Array.prototype.slice.call(bytes);
        var t = M.enc.sniff(b);
        if (t.mime.indexOf("image/") !== 0) throw new Error("الملف ده مش صورة (" + t.mime + ")");
        var url = M.enc.dataUrl(t.mime, M.enc.b64(b));
        if (url.length <= 200000) return out(url);
        return { out: "الصورة كبيرة: " + b.length + " بايت، والـ data URL طوله " + url.length + " حرف. حمّله كملف نصي.",
                 blob: M.bytes.from(url), name: "image-base64.txt", mime: "text/plain" };
      } },

    { id: "base64-pdf", g: "encode", name: { ar: "Base64 إلى PDF", en: "Base64 to PDF", fr: "Base64 vers PDF" },
      hint: { ar: "الصق Base64 بتاع ملف PDF، وهات الملف.", en: "Paste a PDF's Base64, get the file back.", fr: "Collez du Base64 d'un PDF." },
      run: function (s) {
        need();
        var d = M.enc.fromDataUrl(s);
        if (!d.bytes.length) throw new Error("مفيش بيانات في النص ده");
        var t = M.enc.sniff(d.bytes);
        if (t.ext !== "pdf" && d.mime.indexOf("pdf") < 0) throw new Error("البيانات دي مش PDF (" + (d.mime || t.mime) + ")");
        return { out: "PDF، " + d.bytes.length + " بايت. اضغط حفظ الملف.", blob: d.bytes, name: "document.pdf", mime: "application/pdf" };
      } },

    { id: "pdf-base64", g: "encode", name: { ar: "PDF إلى Base64", en: "PDF to Base64", fr: "PDF vers Base64" },
      hint: { ar: "اختار ملف PDF، واخرج Base64 بتاعه.", en: "Pick a PDF, get its Base64.", fr: "Choisissez un PDF, obtenez son Base64." },
      file: true,
      run: function (bytes) {
        need();
        var b = Array.prototype.slice.call(bytes);
        var t = M.enc.sniff(b);
        if (t.ext !== "pdf") throw new Error("الملف ده مش PDF (" + t.mime + ")");
        var b64 = M.enc.b64(b);
        if (b64.length <= 200000) return out(b64);
        return { out: "الملف كبير: " + b.length + " بايت، و Base64 طوله " + b64.length + " حرف. حمّله كملف نصي.",
                 blob: M.bytes.from(b64), name: "pdf-base64.txt", mime: "text/plain" };
      } },

    /* ---------- hash ---------- */
    { id: "digest", g: "hash", name: { ar: "Message Digester", en: "Message Digester", fr: "Empreinte" },
      hint: { ar: "بصمة النص بأي خوارزمية، hex أو Base64.", en: "The digest of the text, hex or Base64.", fr: "Empreinte du texte, hex ou Base64." },
      opts: [
        { k: "alg", v: ALGS, labels: { ar: ["SHA-256", "SHA-1", "SHA-512", "MD5"] } },
        { k: "fmt", v: ["hex", "base64"], labels: { ar: ["hex", "Base64"] } }
      ],
      run: function (s, o) {
        need();
        var alg = o.alg || "SHA-256";
        return out(o.fmt === "base64" ? M.hash.b64(alg, s) : M.hash.hex(alg, s));
      } },

    { id: "hmac", g: "hash", name: { ar: "HMAC Generator", en: "HMAC Generator", fr: "Générateur HMAC" },
      hint: { ar: "توقيع الرسالة بمفتاح: HMAC-بأي خوارزمية.", en: "A keyed signature of the message.", fr: "Signature avec clé." },
      opts: [
        { k: "alg", v: ALGS, labels: { ar: ["SHA-256", "SHA-1", "SHA-512", "MD5"] } },
        { k: "key", text: "secret" },
        { k: "fmt", v: ["hex", "base64"], labels: { ar: ["hex", "Base64"] } }
      ],
      run: function (s, o) {
        need();
        var alg = o.alg || "SHA-256";
        if (!o.key) throw new Error("اكتب المفتاح الأول");
        return out(o.fmt === "base64" ? M.hash.hmacB64(alg, o.key, s) : M.hash.hmacHex(alg, o.key, s));
      } },

    { id: "md5", g: "hash", name: { ar: "MD5", en: "MD5 Hash Generator", fr: "MD5" },
      hint: { ar: "بصمة MD5 بـ 32 حرف hex.", en: "The 32-character MD5 digest.", fr: "Empreinte MD5." },
      run: function (s) { need(); return out(M.hash.hex("md5", s)); } },

    { id: "sha1", g: "hash", name: { ar: "SHA-1", en: "SHA-1 Hash Generator", fr: "SHA-1" },
      hint: { ar: "بصمة SHA-1 بـ 40 حرف hex.", en: "The 40-character SHA-1 digest.", fr: "Empreinte SHA-1." },
      run: function (s) { need(); return out(M.hash.hex("sha1", s)); } },

    { id: "sha256", g: "hash", name: { ar: "SHA-256", en: "SHA-256 Hash Generator", fr: "SHA-256" },
      hint: { ar: "بصمة SHA-256 بـ 64 حرف hex.", en: "The 64-character SHA-256 digest.", fr: "Empreinte SHA-256." },
      run: function (s) { need(); return out(M.hash.hex("sha256", s)); } },

    { id: "sha512", g: "hash", name: { ar: "SHA-512", en: "SHA-512 Hash Generator", fr: "SHA-512" },
      hint: { ar: "بصمة SHA-512 بـ 128 حرف hex.", en: "The 128-character SHA-512 digest.", fr: "Empreinte SHA-512." },
      run: function (s) { need(); return out(M.hash.hex("sha512", s)); } },

    { id: "hash-compare", g: "hash", name: { ar: "مقارنة Hash", en: "Hash Compare", fr: "Comparer des empreintes" },
      hint: { ar: "بصمتين: متساويتين ولا لأ، وحساسية الحروف مش مهمة.", en: "Two digests: the same or not, case does not matter.", fr: "Deux empreintes : identiques ou non." },
      two: true,
      run: function (a, b) {
        need();
        var x = String(a).trim(), y = String(b).trim();
        if (!x || !y) throw new Error("حط البصمتين");
        return out(M.hash.same(x, y) ? "متساويتين." : "مش متساويتين.\nالأولى: " + x + "\nالتانية: " + y);
      } }
  ];

  /* ---------- HTML ---------- */
  var HTML_TOOLS = [
    { id: "html-format", g: "html", name: { ar: "تنسيق HTML", en: "HTML Formatter", fr: "Formateur HTML" },
      hint: { ar: "وسوم مرتبة، كل عنصر في سطره وبمسافة بادئة.", en: "Neat markup: one element per line, indented.", fr: "Balisage propre, indenté." },
      opts: [{ k: "indent", v: ["2", "4", "tab"], labels: { ar: ["مسافتين", "٤ مسافات", "تاب"] } }],
      run: function (s, o) { need(); return out(M.html.format(s, o.indent === "tab" ? "\t" : Number(o.indent || 2))); } },

    { id: "html-minify", g: "html", name: { ar: "تصغير HTML", en: "HTML Minifier", fr: "Minificateur HTML" },
      hint: { ar: "نفس الصفحة بأقل حجم: تعليقات ومسافات زيادة بتتشال، وpre وscript زي ما هما.", en: "Same page, least bytes. Comments and stray space go; pre and script stay as written.", fr: "Même page, moins d'octets." },
      run: function (s) { need(); return out(M.html.minify(s)); } },

    { id: "html-validate", g: "html", name: { ar: "التحقق من HTML", en: "HTML Validator", fr: "Validateur HTML" },
      hint: { ar: "الوسوم المقفولة، والسمات، والـ id المكرر، والصورة من غير alt. مش مدقق DTD كامل.", en: "Tag balance, attributes, duplicate ids, an image with no alt. Not a full DTD validator, and it says so.", fr: "Équilibre des balises, attributs, ids. Pas un validateur DTD complet." },
      run: function (s) {
        need();
        var r = M.html.validate(s);
        if (!r.problems.length) return out("مفيش مشاكل في الحاجات اللي بنفحصها: " + r.tags + " وسم، والوسوم مقفولة صح، والسمات سليمة.\n(ده مش مدقق DTD: مش بيتحقق من كل عنصر مسموح جوه كل عنصر.)");
        return out(r.problems.length + " مشكلة في " + r.tags + " وسم:\n" + r.problems.map(function (x, i) { return (i + 1) + ". " + x; }).join("\n"));
      } },

    { id: "html-viewer", g: "html", name: { ar: "عارض HTML", en: "HTML Viewer", fr: "Visionneuse HTML" },
      hint: { ar: "شجرة الصفحة: كل عنصر وسماته، والنص اللي جواه.", en: "The document as a tree, with attributes and text.", fr: "L'arbre du document." },
      run: function (s) { need(); return out(M.html.view(s)); } },

    { id: "html-tidy", g: "html", name: { ar: "ترتيب HTML", en: "HTML Tidy", fr: "HTML Tidy" },
      hint: { ar: "يصلّح اللي المتصفح بيصلّحه في السر: أقفال ناقصة، سمات مش بين علامات، صورة من غير alt.", en: "Makes the repairs a browser makes silently, and lists them.", fr: "Répare comme le navigateur, et le dit." },
      run: function (s) {
        need();
        var r = M.html.tidy(s);
        return out(r.html + (r.fixes.length ? "\n\n— اللي اتصلّح (" + r.fixes.length + ") —\n" + r.fixes.map(function (x, i) { return (i + 1) + ". " + x; }).join("\n") : "\n\nمفيش حاجة اتصلحت."));
      } },

    { id: "html-xhtml", g: "html", name: { ar: "HTML إلى XHTML", en: "HTML to XHTML", fr: "HTML vers XHTML" },
      hint: { ar: "نفس المستند بشكل XML صحيح: العناصر الفارغة بتتقفل، والـ xmlns بيتضاف.", en: "The same document, well formed as XML.", fr: "Le même document, valide en XML." },
      run: function (s) {
        need();
        var r = M.html.xhtml(s);
        return out(r.html + (r.fixes.length ? "\n\n— اللي اتصلّح (" + r.fixes.length + ") —\n" + r.fixes.map(function (x, i) { return (i + 1) + ". " + x; }).join("\n") : ""));
      } },

    { id: "html-text", g: "html", name: { ar: "HTML إلى نص", en: "HTML to Text", fr: "HTML vers texte" },
      hint: { ar: "النص اللي الشخص بيقراه: من غير وسوم، ومن غير script وstyle.", en: "What a person reads: no tags, no script, no style.", fr: "Le texte lisible, sans balises." },
      run: function (s) { need(); return out(M.html.text(s)); } }
  ];
  HTML_TOOLS.forEach(function (t) { A.list.push(t); });

  /* ---------- Cron ---------- */
  var CRON_TOOLS = [
    { id: "cron", g: "cron", name: { ar: "مولّد تعبير Cron", en: "Cron Expression Generator", fr: "Générateur cron" },
      hint: { ar: "اكتب التعبير (5 حقول) وشوف كل حقل معناه، وأول التشغيلات الجاية.", en: "Type the 5-field expression: what each field means, and the next runs.", fr: "L'expression en 5 champs, et les prochaines exécutions." },
      opts: [{ k: "count", v: ["3", "5", "10"], labels: { ar: ["3 تشغيلات", "5", "10"] } }],
      run: function (s, o) {
        need();
        if (!String(s).trim()) throw new Error("اكتب تعبير cron، مثال: */15 * * * *");
        return out(M.cron.report(s, Number(o.count || 5), false));
      } },

    { id: "cron-quartz", g: "cron", name: { ar: "مولّد Cron لـ Quartz", en: "Quartz Cron Expression Generator", fr: "Générateur cron Quartz" },
      hint: { ar: "6 حقول: ثانية دقيقة ساعة يوم-الشهر شهر يوم-الأسبوع، وفيها ? و L و W و #.", en: "Six fields: seconds first, and ? L W # understood.", fr: "Six champs, avec ? L W #." },
      opts: [{ k: "count", v: ["3", "5", "10"], labels: { ar: ["3 تشغيلات", "5", "10"] } }],
      run: function (s, o) {
        need();
        if (!String(s).trim()) throw new Error("اكتب تعبير Quartz، مثال: 0 0/5 14 * * ?");
        return out(M.cron.report(s, Number(o.count || 5), true));
      } }
  ];
  CRON_TOOLS.forEach(function (t) { A.list.push(t); });

  /* ---------- CSV and Excel ---------- */
  var T = (window.AH && window.AH.T) || {};
  function xlsx() {
    if (!window.XLSX) throw new Error("مكتبة Excel مش محمّلة في الصفحة");
    return window.XLSX;
  }
  var DELIMS = [",", ";", "\t"];
  var DELIM_LABELS = { ar: ["فاصلة ,", "فاصلة منقوطة ;", "تاب"] };
  var CSV_TOOLS = [
    { id: "csv-viewer", g: "csv", name: { ar: "عارض CSV", en: "CSV Viewer", fr: "Visionneuse CSV" },
      hint: { ar: "الصق CSV وشوفه جدول بأعمدة مصطفة، وعدد الصفوف والأعمدة.", en: "Paste CSV: an aligned table, with the row and column count.", fr: "Collez du CSV, voyez le tableau." },
      opts: [{ k: "delim", v: DELIMS, labels: DELIM_LABELS }],
      run: function (s, o) { need(); return out(M.csvtools.view(s, o.delim || ",")); } },

    { id: "excel-viewer", g: "csv", name: { ar: "عارض Excel", en: "Excel Viewer", fr: "Visionneuse Excel" },
      hint: { ar: "اختار ملف xlsx وشوف الشيتات وأول صفوف من كل شيت.", en: "Pick an xlsx: its sheets and the first rows of each.", fr: "Choisissez un xlsx, voyez ses feuilles." },
      file: true,
      run: function (bytes) {
        need(); var X = xlsx();
        var wb = X.read(bytes, { type: "array" });
        var parts = wb.SheetNames.map(function (n) {
          var rows = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, blankrows: false });
          var cols = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
          var head = rows.slice(0, 11).map(function (r) { return r.map(function (c) { return c == null ? "" : String(c); }); });
          return "— " + n + " —  " + rows.length + " صف × " + cols + " عمود\n" + M.csvtools.table(head);
        });
        return out(wb.SheetNames.length + " شيت في الملف\n\n" + parts.join("\n\n"));
      } },

    { id: "csv-excel", g: "csv", name: { ar: "CSV إلى Excel", en: "CSV to Excel", fr: "CSV vers Excel" },
      hint: { ar: "CSV يتحوّل ملف xlsx ينفتح في إكسل.", en: "CSV to a real xlsx file.", fr: "CSV vers un vrai fichier xlsx." },
      opts: [{ k: "delim", v: DELIMS, labels: DELIM_LABELS }, { k: "file", text: "data" }],
      run: function (s, o) {
        need();
        var rows = M.csv.parse(s, o.delim || ",");
        if (rows.length < 2) throw new Error("محتاج صف عنوان وصف بيانات على الأقل");
        var objs = M.csv.objects(rows);
        var bytes = T.excel.toBytes(objs, "Sheet1");
        return { out: "ملف جاهز: " + bytes.length + " بايت، " + objs.length + " صف، " + rows[0].length + " عمود.", blob: bytes, name: (o.file || "data") + ".xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
      } },

    { id: "excel-csv", g: "csv", name: { ar: "Excel إلى CSV", en: "Excel to CSV", fr: "Excel vers CSV" },
      hint: { ar: "اختار xlsx، واخرج كل شيت كـ CSV.", en: "Pick an xlsx, get each sheet as CSV.", fr: "Choisissez un xlsx, obtenez du CSV." },
      file: true,
      run: function (bytes) {
        need(); var X = xlsx();
        var wb = X.read(bytes, { type: "array" });
        var parts = wb.SheetNames.map(function (n) {
          var rows = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, blankrows: false });
          return (wb.SheetNames.length > 1 ? "# " + n + "\n" : "") + M.csv.emit(rows.map(function (r) { return r.map(function (c) { return c == null ? "" : String(c); }); }), ",");
        });
        return out(parts.join("\n\n"));
      } },

    { id: "csv-split", g: "csv", name: { ar: "تقسيم CSV", en: "CSV Splitter", fr: "Diviseur CSV" },
      hint: { ar: "قسّم الصفوف على ملفات بعدد صفوف تحدده، وهاتها مضغوطة في zip.", en: "Split the rows into files of N rows, delivered as one zip.", fr: "Divise en fichiers, dans un zip." },
      opts: [{ k: "delim", v: DELIMS, labels: DELIM_LABELS }, { k: "per", text: "1000" }],
      run: function (s, o) {
        need();
        var files = M.csvtools.split(s, o.delim || ",", Number(o.per || 1000), "part");
        var zip = M.csvtools.zip(files);
        return { out: files.length + " ملف:\n" + files.map(function (f) { return "• " + f.name + " (" + f.text.split("\n").length + " صف)"; }).join("\n"),
                 blob: zip, name: "csv-parts.zip", mime: "application/zip" };
      } },

    { id: "csv-merge", g: "csv", name: { ar: "دمج CSV", en: "CSV Merger", fr: "Fusion CSV" },
      hint: { ar: "الصق أكتر من جدول، وبينهم سطر فيه --- بس. الأعمدة بتتوحد بالاسم.", en: "Paste several tables separated by a line with --- . Columns join by name.", fr: "Collez plusieurs tableaux séparés par --- ." },
      opts: [{ k: "delim", v: DELIMS, labels: DELIM_LABELS }],
      run: function (s, o) {
        need();
        var blocks = String(s).split(/^\s*-{3,}\s*$/m).filter(function (b) { return b.trim(); });
        if (blocks.length < 2) throw new Error("محتاج جدولين على الأقل بينهم سطر ---");
        var r = M.csvtools.merge(blocks, o.delim || ",");
        return out(r.text + "\n\n" + blocks.length + " جدول اتدمجوا: " + r.rows + " صف، " + r.cols + " عمود.");
      } },

    { id: "csv-dedupe", g: "csv", name: { ar: "حذف الصفوف المكررة", en: "Remove Duplicate Rows from CSV", fr: "Supprimer les doublons" },
      hint: { ar: "الصفوف المتكررة تتشال، والأول بيفضل. تقدر تحدد أعمدة المقارنة.", en: "Duplicate rows go, the first stays. You can name the columns to compare.", fr: "Les doublons partent, le premier reste." },
      opts: [{ k: "delim", v: DELIMS, labels: DELIM_LABELS }, { k: "cols", text: "" }],
      run: function (s, o) {
        need();
        var r = M.csvtools.dedupe(s, o.delim || ",", (o.cols || "").trim() || null);
        return out(r.text + "\n\nاتشال " + r.removed + " صف مكرر، فضل " + r.kept + ".");
      } },

    { id: "csv-html", g: "csv", name: { ar: "CSV إلى جدول HTML", en: "CSV to HTML Table", fr: "CSV vers tableau HTML" },
      hint: { ar: "جدول HTML جاهز تحطه في صفحة.", en: "A ready HTML table for a page.", fr: "Un tableau HTML prêt." },
      opts: [{ k: "delim", v: DELIMS, labels: DELIM_LABELS }],
      run: function (s, o) { need(); return out(M.csvtools.htmlTable(M.csv.parse(s, o.delim || ","))); } },

    { id: "csv-markdown", g: "csv", name: { ar: "CSV إلى جدول Markdown", en: "CSV to Markdown Table", fr: "CSV vers tableau Markdown" },
      hint: { ar: "جدول Markdown للـ README.", en: "A Markdown table for a README.", fr: "Un tableau Markdown." },
      opts: [{ k: "delim", v: DELIMS, labels: DELIM_LABELS }],
      run: function (s, o) { need(); return out(M.csvtools.mdTable(M.csv.parse(s, o.delim || ","))); } },

    { id: "json-html", g: "csv", name: { ar: "JSON إلى جدول HTML", en: "JSON to HTML Table", fr: "JSON vers tableau HTML" },
      hint: { ar: "مصفوفة كائنات تبقى جدول HTML.", en: "An array of objects as an HTML table.", fr: "Un tableau d'objets en HTML." },
      run: function (s) {
        need();
        var v = JSON.parse(s);
        if (!Array.isArray(v)) throw new Error("المطلوب مصفوفة كائنات");
        return out(M.csvtools.htmlTable(M.csv.rows(v.map(function (x) { return x && typeof x === "object" ? x : { value: x }; }))));
      } },

    { id: "html-csv", g: "csv", name: { ar: "جدول HTML إلى CSV", en: "HTML Table to CSV", fr: "Tableau HTML vers CSV" },
      hint: { ar: "الصق صفحة فيها جدول، وهات صفوفه CSV.", en: "Paste markup with a table, get its rows as CSV.", fr: "Collez du HTML avec un tableau." },
      run: function (s) {
        need();
        var rows = M.csvtools.tableFromHtml(s);
        if (!rows.length) throw new Error("مفيش <table> في النص ده");
        return out(M.csv.emit(rows, ",") + "\n\n" + rows.length + " صف.");
      } }
  ];
  CSV_TOOLS.forEach(function (t) { A.list.push(t); });

  /* ---------- SQL ---------- */
  var SQL_TOOLS = [
    { id: "sql-format", g: "sql", name: { ar: "تنسيق SQL", en: "SQL Formatter", fr: "Formateur SQL" },
      hint: { ar: "الكلمات المفتاحية بحروف كبيرة، وكل جملة في سطر، والأعمدة تحت بعضها.", en: "Keywords upper, one clause per line, the columns under each other.", fr: "Mots-clés en majuscules, une clause par ligne." },
      opts: [{ k: "indent", v: ["2", "4", "tab"], labels: { ar: ["مسافتين", "٤ مسافات", "تاب"] } }],
      run: function (s, o) { need(); if (!String(s).trim()) throw new Error("الصق استعلام SQL"); return out(M.sql.format(s, o.indent === "tab" ? "\t" : Number(o.indent || 2))); } },

    { id: "sql-minify", g: "sql", name: { ar: "تصغير SQL", en: "SQL Minifier", fr: "Minificateur SQL" },
      hint: { ar: "التعليقات والمسافات الزيادة بتتشال، والنص اللي بين علامات تنصيص زي ما هو.", en: "Comments and stray space out, quoted text untouched.", fr: "Commentaires et espaces retirés." },
      run: function (s) { need(); return out(M.sql.minify(s)); } },

    { id: "csv-sql", g: "sql", name: { ar: "CSV إلى SQL", en: "CSV to SQL", fr: "CSV vers SQL" },
      hint: { ar: "جدول CSV يبقى CREATE TABLE و INSERT، والقيم مهربة صح.", en: "CSV into CREATE TABLE and INSERTs, values quoted properly.", fr: "CSV vers CREATE TABLE et INSERT." },
      opts: [{ k: "delim", v: [",", ";", "\t"], labels: { ar: ["فاصلة ,", "فاصلة منقوطة ;", "تاب"] } }, { k: "table", text: "data" }, { k: "batch", text: "100" }],
      run: function (s, o) {
        need();
        var rows = M.csv.parse(s, o.delim || ",");
        if (rows.length < 2) throw new Error("محتاج صف عنوان وصف بيانات على الأقل");
        return out(M.sql.rowsToInserts(rows, o.table || "data", o.batch));
      } },

    { id: "json-sql", g: "sql", name: { ar: "JSON إلى SQL", en: "JSON to SQL", fr: "JSON vers SQL" },
      hint: { ar: "مصفوفة كائنات تبقى CREATE TABLE و INSERT.", en: "An array of objects into CREATE TABLE and INSERTs.", fr: "Un tableau d'objets vers des INSERT." },
      opts: [{ k: "table", text: "data" }, { k: "batch", text: "100" }],
      run: function (s, o) {
        need();
        var v = JSON.parse(s);
        if (!Array.isArray(v) || !v.length) throw new Error("المطلوب مصفوفة كائنات فيها عنصر واحد على الأقل");
        return out(M.sql.rowsToInserts(M.csv.rows(v.map(function (x) { return x && typeof x === "object" ? x : { value: x }; })), o.table || "data", o.batch));
      } },

    { id: "excel-sql", g: "sql", name: { ar: "Excel إلى SQL", en: "Excel to SQL", fr: "Excel vers SQL" },
      hint: { ar: "اختار xlsx، وهات أول شيت كـ INSERT.", en: "Pick an xlsx: the first sheet as INSERTs.", fr: "Choisissez un xlsx : INSERT depuis la première feuille." },
      opts: [{ k: "table", text: "data" }],
      file: true,
      run: function (bytes, o) {
        need();
        if (!window.XLSX) throw new Error("مكتبة Excel مش محمّلة في الصفحة");
        var wb = window.XLSX.read(bytes, { type: "array" });
        var rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, blankrows: false });
        if (rows.length < 2) throw new Error("الشيت مفيهوش صف عنوان وصف بيانات");
        return out(M.sql.rowsToInserts(rows.map(function (r) { return r.map(function (c) { return c == null ? "" : String(c); }); }), (o && o.table) || "data", 100));
      } },

    { id: "sql-json", g: "sql", name: { ar: "SQL إلى JSON", en: "SQL to JSON", fr: "SQL vers JSON" },
      hint: { ar: "اقرا INSERT INTO ... VALUES (...) واخرج الصفوف JSON.", en: "Reads INSERT INTO ... VALUES (...) and gives the rows as JSON.", fr: "Lit les INSERT et rend les lignes en JSON." },
      run: function (s) {
        need();
        var rows = M.sql.insertsToRows(s);
        return out(JSON.stringify(rows, null, 2) + "\n\n" + rows.length + " صف.");
      } }
  ];
  SQL_TOOLS.forEach(function (t) { A.list.push(t); });

  /* ---------- YAML ---------- */
  var YAML_TOOLS = [
    { id: "yaml-format", g: "yaml", name: { ar: "تنسيق YAML", en: "YAML Formatter", fr: "Formateur YAML" },
      hint: { ar: "قواعد ومسافات بادئة موحدة، وملخص باللي اتقرا.", en: "Consistent structure and indentation, plus a summary of what was read.", fr: "Structure et indentation uniformes." },
      opts: [{ k: "step", v: ["2", "4"], labels: { ar: ["مسافتين", "٤ مسافات"] } }],
      run: function (s, o) {
        need();
        if (!String(s).trim()) throw new Error("الصق YAML الأول");
        var v = M.yaml.parse(s);
        return out(M.yaml.format(s, Number(o.step || 2)) + "\n\n— اللي اتقرا —\n" + M.yaml.summary(v));
      } },

    { id: "yaml-validate", g: "yaml", name: { ar: "التحقق من YAML", en: "YAML Validator", fr: "Validateur YAML" },
      hint: { ar: "سليم ولا لأ، والخطأ في أي سطر. بيفهم الجزء الشائع من YAML وبيقو اللي مش بيفهمه.", en: "Valid or not, and on which line. It understands the common part of YAML and names what it does not.", fr: "Valide ou non, et à quelle ligne." },
      run: function (s) {
        need();
        var v = M.yaml.parse(s);
        return out("سليم.\n" + M.yaml.summary(v));
      } },

    { id: "yaml-xml", g: "yaml", name: { ar: "YAML إلى XML", en: "YAML to XML", fr: "YAML vers XML" },
      hint: { ar: "نفس البيانات بشكل XML.", en: "The same data as XML.", fr: "Les mêmes données en XML." },
      run: function (s) {
        need();
        var v = M.yaml.parse(s);
        if (typeof T.convert.valueToXml !== "function") throw new Error("محوّل XML مش محمّل");
        return out(T.convert.valueToXml(v, "root"));
      } },

    { id: "xml-yaml", g: "yaml", name: { ar: "XML إلى YAML", en: "XML to YAML", fr: "XML vers YAML" },
      hint: { ar: "XML يتحوّل YAML بنفس الشكل.", en: "XML as YAML, same shape.", fr: "XML en YAML." },
      run: function (s) {
        need();
        if (typeof T.convert.xmlToValue !== "function") throw new Error("محوّل XML مش محمّل");
        return out(M.yaml.emit(T.convert.xmlToValue(s)));
      } }
  ];
  YAML_TOOLS.forEach(function (t) { A.list.push(t); });

  /* ---------- CSS, JavaScript and PHP ---------- */
  var CODE_TOOLS = [
    { id: "js-beautify", g: "code", name: { ar: "تنسيق JavaScript", en: "JavaScript Beautifier", fr: "Formateur JavaScript" },
      hint: { ar: "كود JavaScript مرتب بمسافات بادئة، والنصوص والتعابير النمطية زي ما هي.", en: "Indented JavaScript; strings and regex literals untouched.", fr: "JavaScript indenté, chaînes et regex intactes." },
      opts: [{ k: "indent", v: ["2", "4", "tab"], labels: { ar: ["مسافتين", "٤ مسافات", "تاب"] } }],
      run: function (s, o) { need(); return out(M.code.jsBeautify(s, o.indent === "tab" ? "\t" : Number(o.indent || 2))); } },

    { id: "js-minify", g: "code", name: { ar: "تصغير JavaScript", en: "JavaScript Minifier", fr: "Minificateur JavaScript" },
      hint: { ar: "بيشيل التعليقات والمسافات الزيادة بس. مش بيلزق السطور اللي ممكن يغيّر معناها فاصلة منقوطة ناقصة.", en: "Removes comments and spare space only. It does not join lines where a missing semicolon could change meaning.", fr: "Retire commentaires et espaces, sans joindre les lignes risquées." },
      run: function (s) {
        need();
        var before = String(s).length, after = M.code.jsMinify(s);
        return out(after + "\n\n(" + before + " → " + after.length + " حرف. ده تصغير آمن: تعليقات ومسافات، مش إعادة كتابة.)");
      } },

    { id: "css-beautify", g: "code", name: { ar: "تنسيق CSS", en: "CSS Beautifier", fr: "Formateur CSS" },
      hint: { ar: "كل تصريح في سطر، والمحددات والكتل مرتبة.", en: "One declaration per line, selectors and blocks indented.", fr: "Une déclaration par ligne." },
      opts: [{ k: "indent", v: ["2", "4", "tab"], labels: { ar: ["مسافتين", "٤ مسافات", "تاب"] } }],
      run: function (s, o) { need(); return out(M.code.cssBeautify(s, o.indent === "tab" ? "\t" : Number(o.indent || 2))); } },

    { id: "css-minify", g: "code", name: { ar: "تصغير CSS", en: "CSS Minifier", fr: "Minificateur CSS" },
      hint: { ar: "تعليقات ومسافات بتتشال، والقيم زي ما هي.", en: "Comments and space out, values untouched.", fr: "Commentaires et espaces retirés." },
      run: function (s) { need(); return out(M.code.cssMinify(s)); } },

    { id: "php-format", g: "code", name: { ar: "تنسيق PHP", en: "PHP Formatter", fr: "Formateur PHP" },
      hint: { ar: "بيتنسّق اللي جوه <?php ?> بس. الـ HTML اللي حواليه زي ما هو، عشان ما يتغيّرش شكل الصفحة.", en: "Formats only what is inside <?php ?>; the HTML around it is left exactly as it was.", fr: "Formate seulement l'intérieur de <?php ?>." },
      opts: [{ k: "indent", v: ["2", "4", "tab"], labels: { ar: ["مسافتين", "٤ مسافات", "تاب"] } }],
      run: function (s, o) {
        need();
        var r = M.code.phpFormat(s, o.indent === "tab" ? "\t" : Number(o.indent || 2));
        if (!r.regions) throw new Error("مفيش <?php ?> في النص ده - الملف ده HTML بس");
        return out(r.text + "\n\n(" + r.regions + " جزء PHP اتنسّق، والـ HTML اللي حواليه زي ما هو.)");
      } }
  ];
  CODE_TOOLS.forEach(function (t) { A.list.push(t); });

  /* ---------- Regular expressions ---------- */
  var REGEX_TOOLS = [
    { id: "regex-js", g: "regex", name: { ar: "Regex Tester", en: "Regex Tester", fr: "Testeur regex" },
      hint: { ar: "النمط والأعلام والنص، وكل تطابق بموضعه ومجموعاته. ده محرك JavaScript نفسه.", en: "Pattern, flags and text: every match with its position and groups. This is JavaScript's own engine.", fr: "Testeur regex" },
      opts: [{ k: "flags", text: "g" }, { k: "text", text: "" }],
      run: function (s, o) {
        need();
        var text = o.text || "";
        if (!text) throw new Error("اكتب النص اللي عايز تختبر عليه في خانة text");
        return out(M.regex.report(s, o.flags || "", text, "js"));
      } },
    { id: "regex-python", g: "regex", name: { ar: "Python Regex Tester", en: "Python Regex Tester", fr: "Testeur regex Python" },
      hint: { ar: "بينفّذ على محرك JavaScript ويقول الفرق: (?P<name>…) بيتحوّل، و\A و \Z مش زي ^ و $.", en: "Runs on the JavaScript engine and says the difference: (?P<name>...) is translated, \A and \Z are not ^ and $.", fr: "Testeur regex Python" },
      opts: [{ k: "flags", text: "g" }, { k: "text", text: "" }],
      run: function (s, o) {
        need();
        var text = o.text || "";
        if (!text) throw new Error("اكتب النص اللي عايز تختبر عليه في خانة text");
        return out(M.regex.report(s, o.flags || "", text, "python"));
      } },
    { id: "regex-java", g: "regex", name: { ar: "Java Regex Tester", en: "Java Regex Tester", fr: "Testeur regex Java" },
      hint: { ar: "بينفّذ على محرك JavaScript ويقول الفرق: الكمّيات المتملكة زي a++ مش موجودة هنا.", en: "Runs on the JavaScript engine and says the difference: possessive quantifiers like a++ do not exist here.", fr: "Testeur regex Java" },
      opts: [{ k: "flags", text: "g" }, { k: "text", text: "" }],
      run: function (s, o) {
        need();
        var text = o.text || "";
        if (!text) throw new Error("اكتب النص اللي عايز تختبر عليه في خانة text");
        return out(M.regex.report(s, o.flags || "", text, "java"));
      } },
    { id: "regex-go", g: "regex", name: { ar: "Go Regex Tester", en: "Go Regex Tester", fr: "Testeur regex Go" },
      hint: { ar: "بينفّذ على محرك JavaScript ويحذّر: RE2 مفيهوش مراجع رجعية ولا lookaround، فالنمط ده ممكن يفشل في Go.", en: "Runs on the JavaScript engine and warns: RE2 has no backreferences and no lookaround, so a pattern that works here can fail in Go.", fr: "Testeur regex Go" },
      opts: [{ k: "flags", text: "g" }, { k: "text", text: "" }],
      run: function (s, o) {
        need();
        var text = o.text || "";
        if (!text) throw new Error("اكتب النص اللي عايز تختبر عليه في خانة text");
        return out(M.regex.report(s, o.flags || "", text, "go"));
      } },
    { id: "regex-rust", g: "regex", name: { ar: "Rust Regex Tester", en: "Rust Regex Tester", fr: "Testeur regex Rust" },
      hint: { ar: "بينفّذ على محرك JavaScript ويحذّر: مكتبة regex في Rust زي RE2، من غير مراجع رجعية ولا lookaround.", en: "Runs on the JavaScript engine and warns: Rust's regex crate is RE2-like, with no backreferences or lookaround.", fr: "Testeur regex Rust" },
      opts: [{ k: "flags", text: "g" }, { k: "text", text: "" }],
      run: function (s, o) {
        need();
        var text = o.text || "";
        if (!text) throw new Error("اكتب النص اللي عايز تختبر عليه في خانة text");
        return out(M.regex.report(s, o.flags || "", text, "rust"));
      } }
  ];
  REGEX_TOOLS.forEach(function (t) { A.list.push(t); });

  /* ---------- QR ---------- */
  var QR_TOOLS = [
    { id: "qr-code", g: "qr", name: { ar: "مولّد QR", en: "QR Code Generator", fr: "Générateur QR" },
      hint: { ar: "اكتب نص أو رابط، وهات الكود على الشاشة يتقرا بالكاميرا، وينفع تنزّله SVG.", en: "Type text or a link: the code appears on screen for a camera, and downloads as an SVG.", fr: "Texte ou lien : le code s'affiche et se télécharge en SVG." },
      opts: [
        { k: "ecc", v: ["M", "L", "Q", "H"], labels: { ar: ["تصحيح M (متوازن)", "L (أقل)", "Q (أعلى)", "H (أقصى)"] } },
        { k: "scale", v: ["8", "12", "16"], labels: { ar: ["حجم 8", "12", "16"] } }
      ],
      run: function (s, o) {
        need();
        if (!String(s).trim()) throw new Error("اكتب النص اللي هيتحول لـ QR");
        var m = M.qr.build(s, o.ecc || "M", 0);
        var svg = M.qr.svg(m, Number(o.scale || 8));
        return { out: M.qr.art(m) + "\n\nنسخة " + m.version + "، تصحيح " + m.ecc + "، " + m.size + "×" + m.size + " مربع. اضغط حفظ الملف تحصل على SVG.",
                 blob: M.bytes.from(svg), name: "qr.svg", mime: "image/svg+xml" };
      } }
  ];
  QR_TOOLS.forEach(function (t) { A.list.push(t); });

  /* ---------- Bcrypt ---------- */
  var BC_TOOLS = [
    { id: "bcrypt", g: "hash", name: { ar: "Bcrypt", en: "Bcrypt Hash Generator and Checker", fr: "Bcrypt" },
      hint: { ar: "يعمل hash بكلمة السر، أو يتحقق من hash موجود. في وضع التحقق حط الـ hash في الخانة التانية.", en: "Hashes a password, or checks one against an existing hash. In check mode put the hash in the second box.", fr: "Hache un mot de passe, ou vérifie un hash existant." },
      two: true,
      opts: [
        { k: "mode", v: ["hash", "check"], labels: { ar: ["اعمل hash", "تحقق من hash"], en: ["hash", "check"], fr: ["hacher", "vérifier"] } },
        { k: "cost", v: ["10", "8", "12", "6"], labels: { ar: ["كلفة 10 (افتراضي)", "8", "12 (أبطأ)", "6"] } }
      ],
      /* a two-box tool gets (first, second, options) - the wire calls run(a, b, o) for these, so the options are
         the THIRD argument, not the second. Reading them in the second position is what made every call hash at
         the default cost no matter what the screen said. */
      run: function (s, b, o) {
        need();
        o = o || {};
        if (!String(s)) throw new Error("اكتب كلمة السر أو النص الأول");
        if (o.mode === "check") {
          if (!String(b || "").trim()) throw new Error("حط الـ hash في الخانة التانية");
          var ok = M.bcrypt.check(s, b);
          return out((ok ? "مطابق: النص ده هو اللي عمل الـ hash." : "مش مطابق: النص ده مش اللي عمل الـ hash.") +
            "\n\nالـ hash: " + String(b).trim());
        }
        var r = M.bcrypt.hash(s, o.cost);
        return out(r.hash + "\n\n(" + r.bytes + " بايت من النص. bcrypt بياخد أول 72 بايت بس - أي حاجة بعد كده مش بتتغير في الـ hash.)");
      } }
  ];
  BC_TOOLS.forEach(function (t) { A.list.push(t); });

  MORE.forEach(function (t) { A.list.push(t); });
  window.AH_TOOLS_MORE = { list: MORE, L: L, esc: esc };
})();
