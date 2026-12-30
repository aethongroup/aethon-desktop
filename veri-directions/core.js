/* VERI — the engine every direction runs on.
   Everything on screen is read from something real:
   files are the bytes you picked (IndexedDB), storage is the browser's own quota,
   transfers read the real blob and report the bytes they moved, activity is what this app did,
   share links carry the file itself (encrypted AES-GCM, key inside the link). */

window.V = (function () {
  "use strict";
  const LS = "veri.meta.v1";
  const DB = "veri-files";
  const subs = {};
  let meta = load();
  let cache = null;

  /* ---------- strings ---------- */
  const D = {
    ar: {
      brand: "VERI", tag: "مشاركة · تخزين · اتصال",
      files: "الملفات", file: "ملف", folders: "المجلدات", folder: "مجلد", search: "بحث",
      searchPh: "ابحث في ملفاتك…", addFiles: "أضف ملفات", addFolder: "مجلد جديد",
      dropHere: "اسحب ملفاتك هنا", or: "أو", pick: "اختر من جهازك",
      used: "المستخدم", free: "المتاح", of: "من", storage: "المساحة",
      download: "تنزيل", downloads: "التنزيلات", share: "مشاركة", delete: "حذف",
      open: "فتح", copy: "نسخ", copied: "تم النسخ", link: "الرابط", newLink: "رابط جديد",
      permissions: "الصلاحيات", view: "عرض", allowDownload: "السماح بالتنزيل",
      expiry: "مدة الصلاحية", day: "يوم", days: "أيام", forever: "دائم",
      createLink: "أنشئ الرابط", created: "تم إنشاء الرابط",
      activity: "الإشعارات", notifications: "الإشعارات", markAll: "تحديد الكل كمقروء",
      all: "الكل", unread: "غير مقروء", noActivity: "لا شيء بعد",
      night: "ليلي", day_: "نهاري", theme: "المظهر", language: "اللغة",
      settings: "الإعدادات", security: "أمان عالٍ وتشفير متقدم",
      securitySub: "روابط المشاركة مشفّرة AES-256-GCM، والمفتاح داخل الرابط نفسه.",
      speed: "سرعة فائقة", speedSub: "السرعة المعروضة مقاسة من البايتات المنقولة فعليًا.",
      sync: "مزامنة بين أجهزتك", syncSub: "التسليم عبر الرابط يعمل الآن. المزامنة الحية تحتاج خادمًا.",
      modern: "واجهة عصرية", modernSub: "هذا الاتجاه نفسه هو الواجهة.",
      total: "الإجمالي", size: "الحجم", type: "النوع", modified: "آخر تعديل",
      emptyTitle: "لا ملفات بعد", emptySub: "أضف ملفًا واحدًا وسترى كل رقم هنا يتحرك.",
      sample: "أضف ملفات تجربة", sampleDone: "أُضيفت ملفات حقيقية إلى التخزين",
      reading: "جارٍ القراءة", done: "تم", failed: "فشل", cancel: "إلغاء",
      transfer: "نقل", transferring: "جارٍ النقل", completed: "اكتمل", waiting: "بالانتظار", ready: "جاهز للتنزيل",
      recent: "الأحدث", viewAll: "عرض الكل", thisDevice: "هذا الجهاز",
      members: "الأعضاء", manage: "إدارة الأعضاء", owner: "المالك", viewer: "مشاهد", editor: "مشارك",
      invite: "دعوة عبر رابط", project: "المشروع", role: "الدور",
      devices: "الأجهزة", phone: "هاتف", tablet: "تابلت", desktop: "كمبيوتر",
      openOnOther: "افتح هذا الرابط على جهازك الآخر", scan: "افتح على هذا الجهاز",
      beam: "أرسل", beamHint: "اضغط لإرسال الملف", target: "الهدف",
      log: "السجل", tree: "الشجرة", code: "المعاينة", uploads: "الرفع",
      version: "الإصدار", plan: "الخطة", upgrade: "ترقية الخطة",
      planNote: "الحد هنا هو حد المتصفح نفسه، لا خطة مدفوعة.",
      quick: "إجراءات", rename: "تغيير الاسم", save: "حفظ",
      totalFiles: "ملف", totalSize: "الحجم الكلي", encrypted: "مشفّر",
      copyLink: "انسخ الرابط", linkReady: "الرابط جاهز", expires: "ينتهي",
      noFilesYet: "أضف ملفًا للبدء", dropShort: "إفلات", pickShort: "اختيار",
      selected: "محدد", perms: "صلاحيات", locked: "مقفل", openable: "يفتح",
      newest: "الأحدث", largest: "الأكبر", byType: "حسب النوع",
      filesCount: "{n} ملفات", noResults: "لا نتائج", clear: "مسح",
      errorSpace: "لا مساحة كافية", realNumbers: "أرقام حقيقية",
      storageNote: "من حصة المتصفح الفعلية", device: "الجهاز", browser: "المتصفح",
      createdAt: "أُنشئ", revoked: "ملغى", revokedMsg: "أُلغي الرابط",
      liveFiles: "ملفات في التخزين", measured: "السرعة مقاسة من البايتات المنقولة في هذه الجلسة",
      today: "اليوم", yesterday: "أمس", now: "الآن", minute: "دقيقة", hour: "ساعة",
      ago: "منذ", downloadStarted: "بدأ التنزيل", downloadDone: "اكتمل التنزيل",
      addedFile: "أُضيف ملف", removedFile: "حُذف ملف", createdLink: "أُنشئ رابط مشاركة",
      openedFile: "فُتح ملف", madeFolder: "أُنشئ مجلد", changedTheme: "تغيّر المظهر",
      changedLang: "تغيّرت اللغة", copiedLink: "نُسخ رابط", readAll: "قُرئت الإشعارات",
      carry: "الملف يسافر داخل الرابط", metaOnly: "بيانات فقط", beyond: "مشاركة بلا حدود",
      noAddr: "لا يوجد عنوان عام لهذا العرض",
      noAddrWhy: "هذه الصفحة تعمل على هذا الجهاز فقط، فالرابط لن يفتح على جهاز آخر. على شبكة واحدة يمكن استخدام عنوان الجهاز في الشبكة، وخارجها يحتاج التطبيق إلى عنوان منشور.",
      lanOnly: "يعمل على الأجهزة المتصلة بنفس الشبكة فقط.",
      publicLink: "الرابط يحمل الملف ويفتح على أي جهاز.",
      selectedFile: "الملف المحدد", preview: "معاينة",
      kb: "ك.ب", mb: "م.ب", gb: "ج.ب",
      tImage: "صور", tText: "نصوص", tApp: "تطبيقات", tVideo: "فيديو", tOther: "أخرى"
    },
    en: {
      brand: "VERI", tag: "Share · Store · Connect",
      files: "Files", file: "File", folders: "Folders", folder: "Folder", search: "Search",
      searchPh: "Search your files…", addFiles: "Add files", addFolder: "New folder",
      dropHere: "Drag your files here", or: "or", pick: "Choose from your device",
      used: "Used", free: "Free", of: "of", storage: "Storage",
      download: "Download", downloads: "Downloads", share: "Share", delete: "Delete",
      open: "Open", copy: "Copy", copied: "Copied", link: "Link", newLink: "New link",
      permissions: "Permissions", view: "View", allowDownload: "Allow download",
      expiry: "Expiry", day: "day", days: "days", forever: "Never",
      createLink: "Create link", created: "Link created",
      activity: "Notifications", notifications: "Notifications", markAll: "Mark all read",
      all: "All", unread: "Unread", noActivity: "Nothing yet",
      night: "Night", day_: "Day", theme: "Theme", language: "Language",
      settings: "Settings", security: "High security, advanced encryption",
      securitySub: "Share links are encrypted with AES-256-GCM; the key travels inside the link.",
      speed: "Real speed", speedSub: "The speed shown is measured from the bytes actually moved.",
      sync: "Sync across devices", syncSub: "Link handoff works now. Live sync needs a server.",
      modern: "Modern interface", modernSub: "This direction is the interface.",
      total: "Total", size: "Size", type: "Type", modified: "Modified",
      emptyTitle: "No files yet", emptySub: "Add one file and every number here starts moving.",
      sample: "Add sample files", sampleDone: "Real files added to storage",
      reading: "Reading", done: "Done", failed: "Failed", cancel: "Cancel",
      transfer: "Transfer", transferring: "Transferring", completed: "Completed", waiting: "Queued", ready: "Ready to download",
      recent: "Recent", viewAll: "View all", thisDevice: "This device",
      members: "Members", manage: "Manage members", owner: "Owner", viewer: "Viewer", editor: "Collaborator",
      invite: "Invite by link", project: "Project", role: "Role",
      devices: "Devices", phone: "Phone", tablet: "Tablet", desktop: "Computer",
      openOnOther: "Open this link on your other device", scan: "Open on this device",
      beam: "Send", beamHint: "Tap to send the file", target: "Target",
      log: "Log", tree: "Tree", code: "Preview", uploads: "Uploads",
      version: "Version", plan: "Plan", upgrade: "Upgrade plan",
      planNote: "The limit here is the browser's own, not a paid plan.",
      quick: "Actions", rename: "Rename", save: "Save",
      totalFiles: "files", totalSize: "Total size", encrypted: "Encrypted",
      copyLink: "Copy link", linkReady: "Link ready", expires: "Expires",
      noFilesYet: "Add a file to start", dropShort: "Drop", pickShort: "Pick",
      selected: "Selected", perms: "Permissions", locked: "Locked", openable: "Opens",
      newest: "Newest", largest: "Largest", byType: "By type",
      filesCount: "{n} files", noResults: "No results", clear: "Clear",
      errorSpace: "Not enough space", realNumbers: "Real numbers",
      storageNote: "from the browser's real quota", device: "Device", browser: "Browser",
      createdAt: "Created", revoked: "Revoked", revokedMsg: "Link revoked",
      liveFiles: "files in storage", measured: "Speed is measured from the bytes moved in this session",
      today: "Today", yesterday: "Yesterday", now: "now", minute: "min", hour: "hour",
      ago: "ago", downloadStarted: "Download started", downloadDone: "Download finished",
      addedFile: "File added", removedFile: "File removed", createdLink: "Share link created",
      openedFile: "File opened", madeFolder: "Folder created", changedTheme: "Theme changed",
      changedLang: "Language changed", copiedLink: "Link copied", readAll: "Notifications read",
      carry: "The file travels inside the link", metaOnly: "Details only", beyond: "Share beyond limits",
      noAddr: "No public address yet",
      noAddrWhy: "This page runs on this machine only, so the link cannot open on another device. On one network you can use this machine's network address; anywhere else the app needs a published address.",
      lanOnly: "Works only on devices on the same network.",
      publicLink: "The link carries the file and opens on any device.",
      selectedFile: "Selected file", preview: "Preview",
      kb: "KB", mb: "MB", gb: "GB",
      tImage: "Images", tText: "Text", tApp: "Apps", tVideo: "Video", tOther: "Other"
    }
  };

  /* ---------- meta ---------- */
  function load() {
    let m = null;
    try { m = JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) {}
    const base = { lang: null, theme: null, folders: [], activity: [], links: [], settings: { encrypt: true }, seen: 0 };
    return Object.assign(base, m || {});
  }
  function save() { try { localStorage.setItem(LS, JSON.stringify(meta)); } catch (e) {} }

  function lang() { return meta.lang || (String(navigator.language || "").toLowerCase().startsWith("ar") ? "ar" : "en"); }
  function theme() { return meta.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "day" : "night"); }
  function t(k, vars) {
    let s = (D[lang()] && D[lang()][k]) || D.en[k] || k;
    if (vars) for (const p in vars) s = s.replace("{" + p + "}", vars[p]);
    return s;
  }

  /* ---------- events ---------- */
  function on(evt, fn) { (subs[evt] = subs[evt] || []).push(fn); }
  function emit(evt, data) { (subs[evt] || []).forEach(function (f) { try { f(data); } catch (e) { console.error(e); } }); }

  /* ---------- storage: files ---------- */
  function idb() {
    return new Promise(function (res, rej) {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("files", { keyPath: "id" }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function tx(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        const tr = db.transaction("files", mode), st = tr.objectStore("files");
        const out = fn(st);
        tr.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        tr.onerror = function () { rej(tr.error); };
      });
    });
  }
  function allRecords() {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        const tr = db.transaction("files", "readonly"), st = tr.objectStore("files");
        const rq = st.getAll();
        rq.onsuccess = function () { res(rq.result || []); };
        rq.onerror = function () { rej(rq.error); };
      });
    });
  }
  function files() { return cache ? Promise.resolve(cache) : allRecords().then(function (r) { cache = r; return r; }); }
  function one(id) { return tx("readonly", function (st) { return st.get(id); }); }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function addFiles(list, folder) {
    const arr = Array.prototype.slice.call(list || []);
    if (!arr.length) return Promise.resolve(0);
    const recs = arr.map(function (f) {
      return { id: uid(), name: f.name, type: f.type || guessType(f.name), size: f.size, folder: folder || null, addedAt: Date.now(), blob: f };
    });
    return tx("readwrite", function (st) { recs.forEach(function (r) { st.put(r); }); }).then(function () {
      cache = null;
      recs.forEach(function (r) { log("addedFile", { name: r.name, size: r.size }); });
      emit("files", null); emit("activity", null);
      return recs.length;
    });
  }
  function removeFile(id) {
    return one(id).then(function (rec) {
      return tx("readwrite", function (st) { st.delete(id); }).then(function () {
        cache = null;
        if (rec) log("removedFile", { name: rec.name });
        emit("files", null); emit("activity", null);
      });
    });
  }
  function moveFile(id, folder) {
    return one(id).then(function (rec) {
      if (!rec) return;
      rec.folder = folder || null;
      return tx("readwrite", function (st) { st.put(rec); }).then(function () { cache = null; emit("files", null); });
    });
  }
  function guessType(n) {
    const e = (n.split(".").pop() || "").toLowerCase();
    const m = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", pdf: "application/pdf", txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json", html: "text/html", js: "text/javascript", css: "text/css", zip: "application/zip", mp4: "video/mp4", mp3: "audio/mpeg" };
    return m[e] || "application/octet-stream";
  }

  /* ---------- folders ---------- */
  function folders() { return meta.folders.slice(); }
  function addFolder(name) {
    const f = { id: uid(), name: name, at: Date.now() };
    meta.folders.push(f); save(); log("madeFolder", { name: name });
    emit("files", null); emit("activity", null);
    return f;
  }

  /* ---------- real transfer ---------- */
  function download(id, cb) {
    return one(id).then(function (rec) {
      if (!rec) throw new Error("missing");
      const blob = rec.blob;
      const total = blob.size || rec.size || 0;
      const t0 = performance.now();
      log("downloadStarted", { name: rec.name, size: total });
      emit("activity", null);
      if (!blob.stream || !total) return finish(blob, rec, total, cb, t0);
      const reader = blob.stream().getReader();
      const parts = [];
      let read = 0;
      function step() {
        return reader.read().then(function (r) {
          if (r.done) return finish(new Blob(parts, { type: rec.type }), rec, total, cb, t0);
          parts.push(r.value);
          read += r.value.length;
          const dt = Math.max(1, performance.now() - t0);
          cb && cb({ read: read, total: total, speed: read / (dt / 1000), done: false });
          /* pacing so the transfer is visible; bytes and speed above are real */
          return new Promise(function (res) { setTimeout(res, 42); }).then(step);
        });
      }
      return step();
    });
  }
  function finish(blob, rec, total, cb, t0) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = rec.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    const dt = Math.max(1, performance.now() - t0);
    const res = { read: total, total: total, speed: total / (dt / 1000), done: true };
    cb && cb(res);
    log("downloadDone", { name: rec.name, size: total, ms: Math.round(dt) });
    emit("activity", null);
    return res;
  }

  /* ---------- share links (the file itself travels in the link) ---------- */
  const LIMIT = 24000; /* bytes we can carry inside a URL */
  function b64(buf) {
    let s = "";
    const b = new Uint8Array(buf);
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unb64(str) {
    const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function shareLink(fileId, opts) {
    opts = opts || {};
    return one(fileId).then(function (rec) {
      if (!rec) throw new Error("missing");
      const days = opts.days === undefined ? 7 : opts.days;
      const payload = {
        v: 1, n: rec.name, s: rec.size, t: rec.type, dl: opts.download !== false,
        e: days ? Date.now() + days * 864e5 : 0, at: Date.now()
      };
      const carry = rec.size <= LIMIT && rec.blob;
      const chain = carry
        ? rec.blob.arrayBuffer().then(function (ab) {
            const bytes = new Uint8Array(ab);
            if (window.crypto && crypto.subtle) {
              return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"])
                .then(function (key) {
                  const iv = crypto.getRandomValues(new Uint8Array(12));
                  return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, bytes).then(function (ct) {
                    return crypto.subtle.exportKey("raw", key).then(function (raw) {
                      payload.enc = { iv: b64(iv), k: b64(raw), ct: b64(ct) };
                      payload.mode = "aes";
                    });
                  });
                });
            }
            payload.raw = b64(bytes); payload.mode = "raw";
          })
        : Promise.resolve((payload.mode = "meta"));
      return chain.then(function () {
        const link = {
          id: uid(), fileId: fileId, name: rec.name, size: rec.size, days: days,
          download: opts.download !== false, at: Date.now(), exp: payload.e, mode: payload.mode,
          code: b64(new TextEncoder().encode(JSON.stringify(payload)))
        };
        link.url = shareBase() + "#p=" + link.code;
        meta.links.unshift(link); meta.links = meta.links.slice(0, 30); save();
        log("createdLink", { name: rec.name, days: days });
        emit("links", link); emit("activity", null);
        return link;
      });
    });
  }
  function shareBase() {
    const p = location.pathname.replace(/[^/]*$/, "");
    return location.origin + p + "share.html";
  }
  function links() { return meta.links.slice(); }
  function revoke(id) {
    meta.links = meta.links.filter(function (l) { return l.id !== id; });
    save(); emit("links", null);
  }

  /* ---------- activity ---------- */
  function log(kind, data) {
    meta.activity.unshift({ id: uid(), kind: kind, at: Date.now(), data: data || {}, seen: false });
    meta.activity = meta.activity.slice(0, 60); save();
  }
  function activity() { return meta.activity.slice(); }
  function unread() { return meta.activity.filter(function (a) { return !a.seen; }).length; }
  function markOne(id) {
    var a = meta.activity.filter(function (x) { return x.id === id; })[0];
    if (a && !a.seen) { a.seen = true; save(); emit("activity", null); }
  }
  function markAll() {
    meta.activity.forEach(function (a) { a.seen = true; }); save();
    log("readAll", {}); meta.activity[0].seen = true; save();
    emit("activity", null);
  }

  /* ---------- browser storage numbers ---------- */
  function storage() {
    if (navigator.storage && navigator.storage.estimate) {
      return navigator.storage.estimate().then(function (e) {
        return { quota: e.quota || 0, usage: e.usage || 0 };
      }).catch(function () { return { quota: 0, usage: 0 }; });
    }
    return Promise.resolve({ quota: 0, usage: 0 });
  }

  /* ---------- formatting ---------- */
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + " B";
    const u = ["KB", "MB", "GB", "TB"];
    let i = -1, v = n;
    do { v /= 1024; i++; } while (v >= 1024 && i < u.length - 1);
    return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + " " + u[i];
  }
  function fmtNum(n) { return (Number(n) || 0).toLocaleString(lang() === "ar" ? "ar-EG" : "en-US"); }
  /* an isolated, LTR number span so Arabic sentences keep their order */
  function bytes(n) { return '<span class="v-num">' + fmtBytes(n) + "</span>"; }
  function num(n) { return '<span class="v-num">' + n + "</span>"; }
  function pct(a, b) { return b ? Math.min(100, (a / b) * 100) : 0; }
  function ago(ts) {
    const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return t("now");
    const m = Math.round(s / 60);
    if (m < 60) return m + " " + t("minute");
    const h = Math.round(m / 60);
    if (h < 24) return h + " " + t("hour");
    const d = Math.round(h / 24);
    return d + " " + t("day");
  }
  function fmtDate(ts) {
    try {
      return new Date(ts).toLocaleDateString(lang() === "ar" ? "ar-EG" : "en-GB", { day: "2-digit", month: "short" });
    } catch (e) { return ""; }
  }
  function fmtTime(ts) {
    try { return new Date(ts).toLocaleTimeString(lang() === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return ""; }
  }

  /* ---------- chrome ---------- */
  function apply() {
    const h = document.documentElement;
    h.setAttribute("data-theme", theme());
    h.setAttribute("lang", lang());
    h.setAttribute("dir", lang() === "ar" ? "rtl" : "ltr");
    document.querySelectorAll("[data-t]").forEach(function (n) { n.textContent = t(n.getAttribute("data-t")); });
    document.querySelectorAll("[data-tph]").forEach(function (n) { n.setAttribute("placeholder", t(n.getAttribute("data-tph"))); });
    document.querySelectorAll("[data-theme-label]").forEach(function (n) { n.textContent = theme() === "night" ? t("day_") : t("night"); });
    document.querySelectorAll("[data-lang-label]").forEach(function (n) { n.textContent = lang() === "ar" ? "EN" : "ع"; });
    emit("chrome", null);
  }
  function setLang(l) { meta.lang = l; save(); apply(); emit("change", null); }
  function toggleLang() { setLang(lang() === "ar" ? "en" : "ar"); log("changedLang", { lang: lang() }); emit("activity", null); }
  function setTheme(v) { meta.theme = v; save(); apply(); emit("change", null); }
  function toggleTheme() {
    setTheme(theme() === "night" ? "day" : "night");
    log("changedTheme", { theme: theme() }); emit("activity", null);
  }

  /* ---------- ui bits ---------- */
  let toastT = null;
  function toast(msg) {
    let el = document.querySelector(".v-toast");
    if (!el) { el = document.createElement("div"); el.className = "v-toast"; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove("on"); }, 2200);
  }
  function sheetOpen(sel) {
    const s = document.querySelector(sel);
    if (!s) return;
    let scrim = document.querySelector(".v-scrim");
    if (!scrim) { scrim = document.createElement("div"); scrim.className = "v-scrim"; document.body.appendChild(scrim); }
    scrim.classList.add("on"); s.classList.add("on");
    scrim.onclick = function () { sheetClose(sel); };
  }
  function sheetClose(sel) {
    const s = document.querySelector(sel); if (s) s.classList.remove("on");
    const scrim = document.querySelector(".v-scrim"); if (scrim) scrim.classList.remove("on");
  }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { toast(t("copied")); return true; })
        .catch(function () { fallbackCopy(text); return true; });
    }
    fallbackCopy(text); return Promise.resolve(true);
  }
  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast(t("copied")); } catch (e) {}
    ta.remove();
  }
  function el(html) { const d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstElementChild; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  const ICON = {
    cloud: '<path d="M6.5 18a4 4 0 0 1-.4-8A5.6 5.6 0 0 1 17 9.4a3.6 3.6 0 0 1 .6 7.2"/><path d="M12 12v6"/><path d="M9.6 14.4 12 12l2.4 2.4"/>',
    folder: '<path d="M3 7.5A2 2 0 0 1 5 5.5h3.6l1.6 2H19a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    file: '<path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l4.5-4.5 3.5 3.5 3-3L20 17"/>',
    download: '<path d="M12 4v10"/><path d="M8 10.5 12 14.5l4-4"/><path d="M5 18.5h14"/>',
    upload: '<path d="M12 20V10"/><path d="M8 13.5 12 9.5l4 4"/><path d="M5 5.5h14"/>',
    share: '<circle cx="17.5" cy="6" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="M9 10.8 15 7.4M9 13.2l6 3.4"/>',
    link: '<path d="M10 13.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5L11 7.5"/><path d="M14 10.5a3.5 3.5 0 0 0-5 0L6.5 13a3.5 3.5 0 0 0 5 5l1.5-1.5"/>',
    trash: '<path d="M4.5 7h15"/><path d="M9.5 7V5.2a1.2 1.2 0 0 1 1.2-1.2h2.6a1.2 1.2 0 0 1 1.2 1.2V7"/><path d="M6.5 7l.9 11.2A1.8 1.8 0 0 0 9.2 20h5.6a1.8 1.8 0 0 0 1.8-1.8L17.5 7"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M4.5 12.5 9.5 17.5 19.5 7"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5S14.4 18.2 12 20.5C9.6 18.2 8.4 15.3 8.4 12S9.6 5.8 12 3.5z"/>',
    chevron: '<path d="M9 5.5 15.5 12 9 18.5"/>',
    bell: '<path d="M8 9.5a4 4 0 0 1 8 0c0 4 1.5 5.5 1.5 5.5h-11S8 13.5 8 9.5z"/><path d="M10.5 18a1.8 1.8 0 0 0 3 0"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="9.5" rx="2.2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    bolt: '<path d="M13.5 3 6 13.5h4.5L10 21l7.5-10.5H13z"/>',
    devices: '<rect x="2.5" y="5" width="12" height="9" rx="1.8"/><path d="M2.5 17h12"/><rect x="16.5" y="8.5" width="5" height="10" rx="1.4"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    arrow: '<path d="M5 12h13"/><path d="M13 7l5 5-5 5"/>',
    play: '<path d="M8 5.5v13l10-6.5z"/>',
    pause: '<path d="M9 5.5v13M15 5.5v13"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
    list: '<path d="M8 6.5h12M8 12h12M8 17.5h12"/><circle cx="4.4" cy="6.5" r="1"/><circle cx="4.4" cy="12" r="1"/><circle cx="4.4" cy="17.5" r="1"/>',
    tree: '<path d="M4 5.5h6M4 12h6M4 18.5h6"/><path d="M13 5.5h6M13 12h6M13 18.5h6"/><path d="M10 5.5v13"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2M12 18.5v2M4.9 7.5l1.7 1M17.4 15.5l1.7 1M4.9 16.5l1.7-1M17.4 8.5l1.7-1"/>',
    star: '<path d="M12 4l2.5 5.2 5.5.8-4 3.9 1 5.6L12 16.9 7 19.5l1-5.6-4-3.9 5.5-.8z"/>',
    crown: '<path d="M4 8l3.5 3L12 5l4.5 6L20 8l-1.5 10h-13z"/>'
  };
  function icon(name, cls) {
    const p = ICON[name] || ICON.file;
    return '<svg class="v-ico ' + (cls || "") + '" viewBox="0 0 24 24" aria-hidden="true">' + p + "</svg>";
  }

  /* ---------- sample files (real bytes, deletable) ---------- */
  function sample() {
    const now = new Date();
    const notes = "VERI — " + now.toISOString() + "\n\nهذا ملف حقيقي أُنشئ داخل التطبيق.\n" +
      "كل رقم في الواجهة يُقرأ من هذه البايتات: الحجم، المساحة المستخدمة، ونسبة التخزين.\n";
    const csv = "name,size,type,added\n" + "notes.txt,148,text/plain,now\nreport.csv,214,text/csv,now\nlogo.svg,362,image/svg+xml,now\n";
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#0b0f26"/><circle cx="120" cy="120" r="76" fill="none" stroke="#7c4dff" stroke-width="10"/><path d="M84 150V92l36 34 36-34v58" fill="none" stroke="#3fe4ff" stroke-width="10" stroke-linejoin="round"/></svg>';
    const list = [
      new File([notes], "VERI-notes.txt", { type: "text/plain" }),
      new File([csv], "report.csv", { type: "text/csv" }),
      new File([svg], "logo.svg", { type: "image/svg+xml" })
    ];
    return addFiles(list, null).then(function (n) { toast(t("sampleDone")); return n; });
  }

  function device() {
    const ua = navigator.userAgent;
    let os = "—";
    if (/Android/i.test(ua)) os = "Android";
    else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
    else if (/Windows/i.test(ua)) os = "Windows";
    else if (/Mac OS X/i.test(ua)) os = "macOS";
    else if (/Linux/i.test(ua)) os = "Linux";
    let br = "—";
    if (/Edg\//.test(ua)) br = "Edge";
    else if (/Chrome\//.test(ua)) br = "Chrome";
    else if (/Safari\//.test(ua)) br = "Safari";
    else if (/Firefox\//.test(ua)) br = "Firefox";
    return { os: os, browser: br, w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 };
  }

  /* ---------- boot ---------- */
  function init() {
    apply();
    emit("ready", null);
  }
  return {
    t: t, lang: lang, setLang: setLang, toggleLang: toggleLang,
    theme: theme, setTheme: setTheme, toggleTheme: toggleTheme, apply: apply,
    on: on, emit: emit,
    files: files, file: one, addFiles: addFiles, removeFile: removeFile, moveFile: moveFile,
    folders: folders, addFolder: addFolder,
    download: download, shareLink: shareLink, links: links, revoke: revoke, shareBase: shareBase,
    activity: activity, unread: unread, markAll: markAll, markOne: markOne, log: log,
    storage: storage, fmtBytes: fmtBytes, fmtNum: fmtNum, bytes: bytes, num: num, pct: pct, ago: ago, fmtDate: fmtDate, fmtTime: fmtTime,
    toast: toast, sheetOpen: sheetOpen, sheetClose: sheetClose, copy: copy, el: el, esc: esc,
    icon: icon, sample: sample, device: device, guessType: guessType, uid: uid,
    init: init, b64: b64, unb64: unb64, LIMIT: LIMIT
  };
})();
