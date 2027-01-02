/* THE CHAT SECTION OF THE ROOM.
   He said: the chat is a section inside الغرفة, and what it holds is groups - make a group, put people
   in it, and each group has its own messages. So this is not a new program and not a second chat: it is
   the room's own الشات section, drawing the MAKTAB orbit, and every message is addressed to a group that
   the server delivers to that group's members only.

   It talks to the room server directly (the same server the room already uses for presence): /groups,
   /group/create, /group/add, /group/msgs, /dm, /msg/state, /stats, and /send with a group. It keeps its
   own event stream so a message lands without a reload. Nothing here filters on the client: if the
   server did not send it, this account is not in that group. */
(function () {
  /* the app stores its values as JSON; a raw read hands back the quotes and a different device id, which is
     how one student ended up listed twice in the room. Read it the way the app writes it, and fall back to
     the raw value only for values that are not JSON. */
  const LSGET = (k, d) => {
    try {
      const v = localStorage.getItem(k);
      if (v === null) return d;
      try { return JSON.parse(v); } catch (e) { return v; }
    } catch (e) { return d; }
  };
  /* THE SAME ADDRESS app.js USES, for the same reason: a packaged page is not https, and a packaged page's
     localhost has no room server on it. Kept in step with app.js:919 - two copies of this rule is how a chat
     panel ends up talking to a server the room screen is not on. */
  const HOSTED_ROOM = "https://alhayat-room.aethongroup.workers.dev";
  /* ONE LINE, ON PURPOSE - same reason as app.js: tools/desktop/shell/page-cache.js rewrites a room
     declaration with /^([ \t]*)const ROOM = (.*);[ \t]*$/ and refuses a script that names the fallback port in
     any other shape. The desktop cut refused on this file after app.js was fixed, which is the rule doing its
     job on the second file it covers rather than a second defect. */
  const ROOM = LSGET("ah.room", null) || (location.protocol === "https:" ? location.origin + "/room/hayat" : location.protocol === "http:" ? "http://127.0.0.1:8100" : HOSTED_ROOM + "/room/hayat");
  const token = () => LSGET("ah.token", null);
  const myName = () => LSGET("ah.name", null) || "";
  /* the count phrase, from the one table in i18n.js - see the note there */
  const cnt = (n, noun) => window.AH_NUM.count(n, noun, langOf());
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  /* THE SECTION READS THE LANGUAGE THE PAGE DECLARES, AND ASKS WHICH ONE IT IS. It used to ask "does it start with
     en", which made every language that is neither Arabic nor English read as Arabic - French included, the moment
     French became a real locale. The pack decides; a language with no table here falls back to English rather than
     to Arabic, because an English word is readable and an Arabic one is not. */
  const langOf = () => (document.documentElement.getAttribute("lang") || "ar");
  const isAr = () => langOf() === "ar";

  const S = { groups: [], open: null, msgs: [], failed: [], sheet: false, creating: false, adding: false, stats: null, kind: "msg", busy: false, err: "", tg: null,
              self: [], selfOpen: false, selfErr: "", selfBusy: false, selfCopied: "", selfLoaded: false, selfQ: "" };
  const T = {
    ar: { unnamed: "جروب بلا اسم", chat: "الشات", groups: "جروبات", members: "أعضاء", messages: "رسايل", kind_msg: "كلام", newg: "جروب جديد", all: "كل الجروبات",
          class_ended: "الحصة خلصت، فالرسالة ما اتبعتتش. الشات بيفتح تاني لما المدرس يبدأ الحصة اللي بعدها.", not_staff: "بدء الحصة أو إنهاءها للمدرس بس.",
          retry: "جرّب تاني", send_failed: "الرسالة ما اتبعتتش",
          nums: "الأرقام", back: "رجوع", add: "إضافة", send: "إرسال", empty: "مفيش جروبات لسه. اعمل جروب وابدأ.",
          att_file: "ملف", att_image: "صورة", att_cam: "كاميرا", att_voice: "تسجيل صوتي",
          att_big: "الحد ٢٥ ميجا. الملف ده أكبر.", att_bad: "النوع ده مش مسموح. الصور والصوت والفيديو والـPDF والملفات النصية بس.",
          fmt_code: "كود", fmt_link: "لينك", fmt_table: "جدول", fmt_number: "رقم", fmt_date: "تاريخ", fmt_image: "صورة",
          sending_as: "هتتبعت كـ", as_plain: "كـ نص عادي", use_type: "رجّعها نوع",
          name_ph: "اسم الجروب", create: "إنشاء", msg_ph: "اكتب رسالة", no_msgs: "مفيش رسايل في الجروب ده",
          nobody: "مفيش حد في الغرفة دلوقتي، اكتب الاسم فوق", who_ph: "اسم الحساب", request: "طلب", ask: "سؤال", task: "واجب", issue: "مشكلة",
          done: "تم", open: "مفتوح", dm: "رسالة خاصة", signin: "سجّل دخول الأول عشان الجروبات", you: "أنت",
          replies: "رسايل", first: "متوسط أول رد", resolved: "نسبة اللي خلص", requests: "طلبات", aishare: "رد آلي",
          last7: "آخر ٧ أيام", load: "حمل كل واحد", kind: "النوع", no_num: "لسه مفيش أرقام",
          tg: "تيليجرام", tg_hint: "ابعت الكود ده للبوت في تيليجرام، وهيتوصل بحسابك على طول. الكود صالح ١٠ دقايق.",
          tg_fail: "مش قادر أعمل كود دلوقتي، جرب تاني",
          link_ph: "لينك الجروب من واتساب أو تيليجرام", link_hint: "الصق لينك الجروب. الأعضاء بييجوا من الجروب نفسه، مش من قايمة هنا.",
          bad_title: "اسم الجروب لازم حرفين على الأقل", bad_link: "ده مش لينك جروب من واتساب أو تيليجرام",
          create_fail: "مش قادر أعمل الجروب دلوقتي، جرب تاني", waiting: "مستني الربط",
          self: "مع نفسك", self_sub: "خاص بيك · محدش بيشوفه غيرك", self_ph: "اكتب لنفسك… لينك أو برومبت أو فكرة",
          self_save: "احفظ", self_empty: "لسه مفيش حاجة. أي حاجة تكتبها هنا تفضل محفوظة وترجع تلاقيها.",
          self_copy: "نسخ", self_copied: "تم النسخ", self_del: "مسح", self_fail: "مش قادر أحفظ دلوقتي، جرب تاني",
          self_copy_fail: "مش قادر أنسخ، اختار الكلام وانسخه بنفسك", self_count: "محفوظ", self_search: "دوّر في اللي كتبته", self_nomatch: "مفيش حاجة فيها الكلمة دي", self_plain: "الجهاز ده مش بيدعم التشفير، فالنوتس محفوظة هنا من غير تشفير" },
    en: { unnamed: "Unnamed group", chat: "Chat", groups: "groups", members: "members", messages: "messages", kind_msg: "Chat", newg: "New group", all: "All groups",
          class_ended: "This class has ended, so the message was not posted. It opens again when the teacher starts the next one.", not_staff: "Only the teacher can start or end a class.",
          retry: "Try again", send_failed: "This message did not send",
          nums: "Numbers", back: "Back", add: "Add", send: "Send", empty: "No groups yet. Make one and start.",
          att_file: "File", att_image: "Photo", att_cam: "Camera", att_voice: "Voice note",
          att_big: "The limit is 25 MB. This file is bigger.", att_bad: "That type is not allowed. Images, audio, video, PDF and plain text only.",
          fmt_code: "code", fmt_link: "link", fmt_table: "table", fmt_number: "number", fmt_date: "date", fmt_image: "image",
          sending_as: "sending as", as_plain: "as plain text", use_type: "as its type",
          name_ph: "Group name", create: "Create", msg_ph: "Write a message", no_msgs: "No messages in this group yet",
          nobody: "Nobody is in the room right now, type the name above", who_ph: "Account name", request: "request", ask: "question", task: "homework", issue: "problem",
          done: "done", open: "open", dm: "Direct", signin: "Sign in to use groups", you: "you",
          replies: "messages", first: "first reply", resolved: "resolved", requests: "requests", aishare: "AI replies",
          last7: "last 7 days", load: "per person", kind: "type", no_num: "no numbers yet",
          tg: "Telegram", tg_hint: "Send this code to the bot on Telegram and it links to your account. The code lasts 10 minutes.",
          tg_fail: "Could not make a code, try again",
          link_ph: "The group link from WhatsApp or Telegram", link_hint: "Paste the group's link. The members come from that group, not from a list here.",
          bad_title: "A group name needs at least two letters", bad_link: "That is not a WhatsApp or Telegram group link",
          create_fail: "Could not create the group right now, try again", waiting: "waiting for the link",
          self: "Notes to self", self_sub: "private · only you can see it", self_ph: "Write to yourself… a link, a prompt, an idea",
          self_save: "Save", self_empty: "Nothing here yet. Anything you write stays, and is here when you come back.",
          self_copy: "Copy", self_copied: "Copied", self_del: "Delete", self_fail: "Could not save right now, try again",
          self_copy_fail: "Could not copy, select the text and copy it yourself", self_count: "saved", self_search: "Search your notes", self_nomatch: "Nothing here matches that", self_plain: "This device cannot encrypt, so these notes are stored here unencrypted" },
    fr: { unnamed: "Groupe sans nom", chat: "Discussion", groups: "groupes", members: "membres", messages: "messages", kind_msg: "Discussion", newg: "Nouveau groupe", all: "Tous les groupes", nums: "Chiffres", back: "Retour", add: "Ajouter", send: "Envoyer", empty: "Aucun groupe pour l’instant. Créez-en un et commencez.", att_file: "Fichier", att_image: "Photo", att_cam: "Appareil photo", att_voice: "Note vocale", att_big: "La limite est de 25 Mo. Ce fichier est plus gros.", att_bad: "Ce type n’est pas autorisé. Images, sons, vidéos, PDF et texte simple uniquement.",
          fmt_code: "code", fmt_link: "lien", fmt_table: "tableau", fmt_number: "nombre", fmt_date: "date", fmt_image: "image",
          sending_as: "envoyé comme", as_plain: "en texte simple", use_type: "comme son type", name_ph: "Nom du groupe", create: "Créer", msg_ph: "Écrivez un message", no_msgs: "Aucun message dans ce groupe", nobody: "Personne dans la salle en ce moment, écrivez le nom ci-dessus", who_ph: "Nom du compte", request: "demande", ask: "question", task: "devoir", issue: "problème", done: "fait", open: "ouvert", dm: "Message privé", signin: "Connectez-vous d’abord pour les groupes", you: "vous", replies: "messages", first: "première réponse", resolved: "résolus", requests: "demandes", aishare: "réponses auto", last7: "7 derniers jours", load: "par personne", kind: "type", no_num: "pas encore de chiffres", tg: "Telegram", tg_hint: "Envoyez ce code au bot sur Telegram et il se lie à votre compte. Le code dure 10 minutes.", tg_fail: "Impossible de créer un code pour l’instant, réessayez", link_ph: "Le lien du groupe WhatsApp ou Telegram", link_hint: "Collez le lien du groupe. Les membres viennent de ce groupe, pas d’une liste ici.", bad_title: "Un nom de groupe demande au moins deux lettres", bad_link: "Ce n’est pas un lien de groupe WhatsApp ou Telegram", create_fail: "Impossible de créer le groupe pour l’instant, réessayez", waiting: "en attente du lien",
          self: "Notes personnelles", self_sub: "privé · vous seul le voyez", self_ph: "Écrivez-vous… un lien, un prompt, une idée",
          self_save: "Enregistrer", self_empty: "Rien encore. Tout ce que vous écrivez ici reste, et vous le retrouverez.",
          self_copy: "Copier", self_copied: "Copié", self_del: "Supprimer", self_fail: "Impossible d’enregistrer pour l’instant, réessayez",
          self_copy_fail: "Impossible de copier, sélectionnez le texte et copiez-le", self_count: "enregistré", self_search: "Rechercher dans vos notes", self_nomatch: "Rien ne correspond", self_plain: "Cet appareil ne peut pas chiffrer : vos notes sont stockées ici sans chiffrement",
          class_ended: "Le cours est terminé, le message n'a pas été envoyé. Le chat rouvre quand le professeur commence le cours suivant.", not_staff: "Seul le professeur peut commencer ou terminer un cours.",
          retry: "Réessayer", send_failed: "Ce message n'a pas été envoyé" }
  };
  const t = (k) => (T[langOf()] || T.en)[k] || T.en[k] || k;

  /* A PAINT IS NOT A JUMP TO THE TOP. render() puts #view back to its saved position, and a chat that paints after
     every message was throwing the reader to the top of the room on every send - the section is far down the room, so
     that read as the screen restarting. The position is kept across the paint and put back after it. */
  function paint() {
    try {
      const v = document.getElementById("view");
      const keep = v ? v.scrollTop : 0;
      if (typeof window.render === "function") window.render();
      const v2 = document.getElementById("view");
      if (v2) v2.scrollTop = keep;
    } catch (e) {}
  }

  async function api(path, body) {
    try {
      /* no-store on every answer from the room: the same reason the service worker skips /room/ - an answer that
         depends on the token is not a document, and a cached one is a wrong one */
      const r = await fetch(ROOM + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" } : { cache: "no-store" });
      return await r.json();
    } catch (e) { return { ok: false, error: "offline" }; }
  }

  async function loadGroups() {
    if (!token()) return;
    const d = await api("/groups?token=" + encodeURIComponent(token()));
    if (d && d.ok) { S.groups = d.groups || []; paint(); }
  }
  /* WHETHER THE CLASS IS OVER, ASKED OF THE ROOM ITSELF. Called when the section mounts and whenever the stream says
     the session changed, so a student who reloads after the end lands on the ended composer without having to try a
     send first - reloading is what a phone does. */
  let sessionAsked = 0;
  async function loadSession() {
    if (!token()) return;
    sessionAsked++;
    const st = await api("/state?token=" + encodeURIComponent(token()));
    if (st && st.session) { S.ended = st.session.open === false; S.staff = !!st.staff; paint(); }
  }
  async function openGroup(id) {
    S.open = id; S.msgs = []; S.stats = null; S.sheet = false; S.creating = false; S.adding = false; S.err = "";
    /* the class's session is asked for when a group opens, so the composer knows whether it may speak before a send is
       tried. The send route decides anyway; this is what draws the ended state and its sentence. */
    try { await loadSession(); } catch (e) {}
    paint();
    const d = await api("/group/msgs?token=" + encodeURIComponent(token()) + "&id=" + encodeURIComponent(id));
    if (d && d.ok) { S.msgs = d.messages || []; }
    else { S.err = d && d.error ? d.error : "refused"; }
    paint();
  }
  async function loadStats() {
    S.stats = null; S.open = null; paint();
    const d = await api("/stats?token=" + encodeURIComponent(token()));
    S.stats = d && d.ok ? d : { ok: false };
    paint();
  }

  /* one stream for the section: groups change and messages arrive without a reload */
  let es = null, attached = null;
  /* ONE STREAM PER STUDENT. The app already opens an event stream for the room; opening a second one with a
     different device id is what listed every student twice in the presence row and made the two streams
     evict each other (the room then said "reconnecting" while it was connected). The app's stream is a
     top-level binding in the same page, so this section listens on it instead of opening its own. */
  function attach(target) {
    if (!target || attached === target) return;
    attached = target;
    target.addEventListener("groups", (e) => { try { const d = JSON.parse(e.data); S.groups = d.groups || []; paint(); } catch (err) {} });
    target.addEventListener("message", (e) => {
      let m = null; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (!m || !m.group) return;
      if (m.group === S.open) { if (!S.msgs.some((x) => x.id === m.id)) S.msgs = S.msgs.concat([m]); paint(); }
      else { const g = S.groups.find((x) => x.id === m.group); if (g) { g.count = (g.count || 0) + 1; g.last = m; paint(); } }
    });
    target.addEventListener("hello", (e) => { try { const d = JSON.parse(e.data); if (d.groups) { S.groups = d.groups; paint(); } } catch (err) {} });
    /* A NOTE WRITTEN ON ANOTHER DEVICE LANDS HERE WITHOUT A RELOAD, and the stream carries it only to this
       account's own connections - the server never writes a note to anyone else's. */
    target.addEventListener("self", (e) => {
      try { const d = JSON.parse(e.data); if (d && d.note && !S.self.some((x) => x.id === d.note.id)) { S.self = S.self.concat([d.note]); cacheSelf(); paint(); selfBottom(); } } catch (err) {}
    });
    target.addEventListener("self-gone", (e) => {
      try { const d = JSON.parse(e.data); S.self = S.self.filter((x) => x.id !== d.id); cacheSelf(); paint(); } catch (err) {}
    });
  }
  /* THE PAGE'S OWN STREAM, BY NAME. `typeof es` inside this module found this module's own es, which is null until
     the chat opens one - so the chat opened a second /events for the same device and the room, which keeps one row per
     device, closed the other one. Each reconnect cancelled the other stream, and presence - the thing a raised hand
     travels on - reached whichever one happened to be current. */
  function appStream() { try { return (typeof window !== "undefined" && window.AH_ES) ? window.AH_ES : null; } catch (e) { return null; } }
  function connect() {
    const own = appStream();
    if (own) { attach(own); return; }
    if (!token()) return;
    if (es) { try { es.close(); } catch (e) {} }
    let device = LSGET("ah.device", null);
    if (!device) { device = Math.random().toString(36).slice(2, 8); try { localStorage.setItem("ah.device", JSON.stringify(device)); } catch (e) {} }
    es = new EventSource(ROOM + "/events?name=" + encodeURIComponent(myName()) + "&device=" + encodeURIComponent(device) + "&token=" + encodeURIComponent(token()));
    es.addEventListener("hello", (e) => { try { const d = JSON.parse(e.data); if (d.groups) { S.groups = d.groups; paint(); } } catch (err) {} loadSession(); });
    es.addEventListener("groups", (e) => { try { const d = JSON.parse(e.data); S.groups = d.groups || []; paint(); } catch (err) {} });
    /* THE CLASS ENDING IS A THING THE ROOM SAYS, not something a screen polls for: the teacher's end reaches every open
       composer at once, so a student never types a message the door will refuse. */
    es.addEventListener("session", (e) => {
      try { const d = JSON.parse(e.data); S.ended = d && d.open === false; paint(); } catch (err) {}
    });
    es.addEventListener("message", (e) => {
      let m = null; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (!m || !m.group) return;
      if (m.group === S.open) { if (!S.msgs.some((x) => x.id === m.id)) S.msgs = S.msgs.concat([m]); paint(); }
      else { const g = S.groups.find((x) => x.id === m.group); if (g) { g.count = (g.count || 0) + 1; g.last = m; paint(); } }
    });
  }

  const hue = (s) => { let h = 0; for (let i = 0; i < String(s).length; i++) h = (h * 31 + String(s).charCodeAt(i)) % 360; return h; };
  const initials = (s) => String(s || "؟").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("");
  const when = (iso) => { try { const d = new Date(iso); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); } catch (e) { return ""; } };

  /* DIRECTION 7, THE TILES GRID. He picked it over the orbit: the groups are tiles on a grid, each tile
     carrying its own colour, its name and how many are in it, with a dashed tile first for a new group. A tile
     is the whole entry point - tap it and the conversation opens - so nothing here is a list of lessons or a
     row that only decorates the count. */
  function home() {
    const gs = S.groups;
    const tiles = gs.map((g) => `<button class="ah-tile" data-chat="open" data-id="${esc(g.id)}" style="--c:hsl(${hue(g.title)} 62% 58%)">
        <span class="ah-av">${esc(initials(g.title))}</span>
        <b dir="auto">${esc(g.title || t("unnamed"))}</b>
        <i>${g.state === "waiting" ? t("waiting") : cnt((g.members || []).length, "member")}</i>
        ${g.count ? `<em class="ah-badge">${g.count}</em>` : ""}
      </button>`).join("");
    return `<section class="sect chatsec">
      <div class="sect-h"><h2>${t("chat")}</h2><span class="ah-hright">${gs.length} ${t("groups")}${token() ? `<button class="ah-nums" data-chat="stats">${t("nums")}</button>` : ""}</span></div>
      ${!token() ? `<div class="card"><div class="pn">${t("signin")}</div></div>` : `
      ${selfEntry()}
      <div class="ah-grid" style="--cols:${Math.min(4, Math.max(2, gs.length + 1))}">
        <button class="ah-tile new" data-chat="new"><span class="ah-plus">+</span><b>${t("newg")}</b><i>&nbsp;</i></button>
        ${tiles}
      </div>
      ${gs.length ? "" : `<div class="pn ah-grid-none">${t("empty")}</div>`}
      `}
      ${S.tg ? tgCard() : ""}
      ${S.creating ? createForm() : ""}
      ${S.sheet ? sheet() : ""}
    </section>`;
  }

  /* THE CODE, NOT THE PIN. The student shows this to the bot and the bot redeems it, so the app's PIN never
     travels through a messaging platform. The code is single use and dies in ten minutes. */
  async function linkCode() {
    if (!token()) { S.err = t("signin"); paint(); return; }
    const d = await api("/link/code", { token: token() });
    if (d && d.ok) { S.tg = d.code; S.err = ""; } else { S.tg = null; S.err = t("tg_fail"); }
    paint();
  }

  function tgCard() {
    return `<div class="card ah-form">
      <div class="cont-h"><span class="lbl">${t("tg")}</span><button class="ah-x" data-chat="tgclose">‹</button></div>
      <div style="font-size:34px;letter-spacing:8px;text-align:center;font-weight:700;padding:8px 0">${esc(S.tg)}</div>
      <div class="pn">${t("tg_hint")}</div>
    </div>`;
  }

  /* THE NAME IS HIS, THE LINK IS WHAT MAKES IT REAL. Two fields and one button: the group's name, and the link of
     that same group in WhatsApp or Telegram. The link is stored on the group as its identity, so the members come
     from the linked group rather than from a list typed in here. A group whose link the bridge cannot read yet is
     created anyway, says so, and fills when the bridge reaches it - it never quietly becomes a local list, because
     the promise of the action is that everyone in the linked group is in it. */
  function createForm() {
    return `<div class="card ah-form">
      <div class="cont-h"><span class="lbl">${t("newg")}</span></div>
      <div class="ah-row"><input id="ahNewName" placeholder="${t("name_ph")}" maxlength="60"></div>
      <div class="ah-row" style="margin-top:8px"><input id="ahNewLink" placeholder="${t("link_ph")}" maxlength="300" dir="ltr" inputmode="url"></div>
      <div class="pn">${t("link_hint")}</div>
      <div class="ah-row" style="margin-top:8px"><button class="ah-btn" data-chat="create">${t("create")}</button></div>
      ${S.err ? `<div class="pn" style="color:var(--danger)">${esc(errText(S.err))}</div>` : ""}
    </div>`;
  }
  const errText = (e) => (e === "bad_title" ? t("bad_title") : e === "bad_link" ? t("bad_link") : e === "failed" || e === "offline" ? t("create_fail") : e);

  function sheet() {
    return `<div class="card ah-sheet">
      <div class="cont-h"><span class="lbl">${t("all")} · ${S.groups.length}</span><button class="ah-x" data-chat="sheet">✕</button></div>
      ${S.groups.map((g) => `<button class="ah-srow" data-chat="open" data-id="${esc(g.id)}">
        <span class="ah-av sm" style="--c:hsl(${hue(g.title)} 62% 58%)">${esc(initials(g.title))}</span>
        <span class="ah-smain"><b>${esc(g.title)}</b><i>${g.state === "waiting" ? t("waiting") : cnt((g.members || []).length, "member")}${g.last ? " · " + esc(g.last.text || "").slice(0, 40) : ""}</i></span>
        ${g.count ? `<b class="ah-badge">${g.count}</b>` : ""}
      </button>`).join("")}
    </div>`;
  }

  /* ---------- FILES, PHOTOS, THE CAMERA AND A VOICE NOTE ----------
     Measured 2026-12-25: the owner asked for the four in the group chat, and said a paperclip that opens a picker and
     then drops the file is worse than no paperclip. So each control does the whole thing: the bytes go to the room's
     own /upload, the message carries the id, and every reader fetches them back through /attach with their own token -
     which is what keeps a file inside the class instead of on a URL anyone can open. The limits shown here are the
     ones the server enforces: 2 MiB, and images, audio, PDF or plain text. */
  function attUrl(id) {
    return ROOM + "/attach?id=" + encodeURIComponent(id) + "&token=" + encodeURIComponent(token() || "");
  }
  function attHtml(m) {
    if (!m || !m.att) return "";
    const u = attUrl(m.att);
    const ty = String(m.attType || "");
    const nm = esc(m.attName || "file");
    if (/^image\//.test(ty))
      return `<a class="ah-att-media" href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="${nm}" loading="lazy"></a>`;
    if (/^audio\//.test(ty))
      return `<audio class="ah-att-audio" controls preload="none" src="${u}"></audio>`;
    /* A VIDEO PLAYS IN THE THREAD. A recording that only downloads is a file, not a message he can watch, and
       the room already serves the bytes with their own content type. preload="metadata" so a thread of videos
       does not pull every megabyte just by being opened. */
    if (/^video\//.test(ty))
      return `<video class="ah-att-video" controls preload="metadata" playsinline src="${u}"></video>`;
    return `<a class="ah-att-file" href="${u}" target="_blank" rel="noopener" download="${nm}">${nm}</a>`;
  }
  async function uploadAndSend(file) {
    S.attErr = "";
    /* THE CAP MOVED FOR THE COMPUTER, NOT THE PHONE. He ruled on 2026-12-25 that what will not work on the phone
       goes on the computer, and a screen recording made on a computer is a real file the page can read and send.
       So the room takes video now, at a size a recording actually has: 25 MiB, which is a few minutes of a 720p
       capture. The three places this is enforced - this page, the dev server and the deployed room - carry the
       same number, and the deployed room's own chunked storage is what holds it. */
    const MAX = 25 * 1024 * 1024;
    const OK = /^(image\/(jpeg|png|webp)|audio\/(webm|mp4|mpeg|ogg)|video\/(mp4|webm)|application\/pdf|text\/plain)$/;
    if (!file) return;
    if (file.size > MAX) { S.attErr = t("att_big"); paint(); return; }
    const type = String(file.type || "").toLowerCase().split(";")[0];
    if (!OK.test(type)) { S.attErr = t("att_bad"); paint(); return; }
    try {
      const data = await new Promise((res, rej) => {
        const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file);
      });
      const up = await api("/upload", { token: token(), group: S.open, type, name: file.name || "file", data });
      if (!up || !up.ok) { S.attErr = (up && (up.error || "")) || t("att_bad"); paint(); return; }
      await api("/send", { token: token(), name: myName(), group: S.open,
                           text: (file.name || "").slice(0, 120), kind: "msg",
                           att: up.id, attType: type, attName: file.name || "file", attSize: up.size });
      S.attErr = "";
      paint();
    } catch (e) {
      S.attErr = String((e && e.message) || e);
      paint();
    }
  }
  let rec = null, recChunks = [];
  async function toggleRec() {
    S.attErr = "";
    if (rec) { try { rec.stop(); } catch (e) {} return; }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      recChunks = [];
      const mr = new MediaRecorder(st);
      rec = mr;
      S.rec = true;
      paint();
      mr.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
      mr.onstop = async () => {
        try { st.getTracks().forEach((x) => x.stop()); } catch (e) {}
        rec = null;
        S.rec = false;
        paint();
        const ty = (mr.mimeType || "audio/webm").split(";")[0] || "audio/webm";
        const blob = new Blob(recChunks, { type: ty });
        await uploadAndSend(new File([blob], "voice." + (ty.indexOf("mp4") >= 0 ? "m4a" : "webm"), { type: ty }));
      };
      mr.start();
    } catch (e) {
      rec = null; S.rec = false;
      S.attErr = String((e && e.message) || e);
      paint();
    }
  }
  /* the three pickers report here, wherever the markup was drawn */
  document.addEventListener("change", (ev) => {
    const el = ev.target;
    if (!el || !el.id) return;
    if (el.id === "ahPickFile" || el.id === "ahPickImage" || el.id === "ahPickCam") {
      const f = el.files && el.files[0];
      try { el.value = ""; } catch (e) {}
      if (f) uploadAndSend(f);
    }
  });

  /* ---------- NOTES TO YOURSELF ----------
     He asked for it on 2026-12-26: a student carrying a prompt out of a project sends it to himself on WhatsApp
     today, and he wants that inside the program - a chat with yourself where a message, a link or a prompt stays
     and is there when you come back. One conversation per account, always there (there is nothing to create), and
     nobody else can see it: the server keys the store on the account, so this page cannot ask for another
     student's notes even by mistake, and it is the same store on the phone, the window and the web. */
  const SELF_CACHE = "ah.self";
  const SELF_OWNER = "ah.self.owner";
  /* THE SERVER COPY IS OFF UNLESS HE TURNS IT ON. Measured 2026-12-29: every note was POSTed to the room server and
     held there in an in-memory map keyed by the account's lower-cased name, capped at 500 with the oldest dropped
     silently and lost on a restart. That is a server log with a friendly name, not a chat with yourself. A note now
     lives on the device, encrypted at rest, and the network is used only when this flag is set. */
  const SELF_SERVER_FLAG = "ah.self.server";
  function selfServerOn() { try { return localStorage.getItem(SELF_SERVER_FLAG) === "1"; } catch (e) { return false; } }
  /* ENCRYPTED AT REST WITH A KEY DERIVED FROM THE ACCOUNT'S OWN TOKEN. Not a passphrase the person has to remember -
     that would lose the notes the first time it was forgotten - and not plain text in storage either. What this buys:
     the stored bytes are unreadable without the token, so a copied localStorage, a backup or another app on the same
     origin reads ciphertext. What it does not buy, said plainly: whoever holds the token can decrypt, so this is
     protection for the bytes at rest and not against someone who already has the account. */
  let SELF_KEY_CACHE = null;
  async function selfKey() {
    if (SELF_KEY_CACHE) return SELF_KEY_CACHE;
    const tk = token();
    if (!tk || typeof crypto === "undefined" || !crypto.subtle) return null;
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey("raw", enc.encode(tk), "PBKDF2", false, ["deriveKey"]);
    SELF_KEY_CACHE = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: enc.encode("ah.self|" + String(myName() || "").toLowerCase()), iterations: 120000, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    return SELF_KEY_CACHE;
  }
  function b64(buf) { let s = ""; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function unb64(str) { const s = atob(str); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  async function encSelf(list) {
    const k = await selfKey();
    if (!k) return null;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(list)));
    return "v1:" + b64(iv) + ":" + b64(ct);
  }
  async function decSelf(str) {
    if (!str) return [];
    if (String(str).indexOf("v1:") !== 0) { try { const v = JSON.parse(str); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
    const k = await selfKey();
    if (!k) return [];
    const parts = String(str).split(":");
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(parts[1]) }, k, unb64(parts[2]));
      const v = JSON.parse(new TextDecoder().decode(pt));
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  /* THE DEVICE KEEPS ONE ACCOUNT'S NOTES AT A TIME, AND NOT EVEN THAT ACROSS A HAND-OVER. A classroom machine is the
     normal case, not the edge. The copy was one key for the whole origin, so the next student to sign in painted the
     last one's notes before the server answered. It is keyed by account now, and it is deleted the moment the account
     in the app is not the account it belongs to, so nothing is left in storage under any key for whoever takes the
     phone next. */
  function selfCacheKey() {
    const n = String(myName() || "").trim().toLowerCase();
    return n ? SELF_CACHE + "." + n : SELF_CACHE;
  }
  function selfCacheOwner() { try { return localStorage.getItem(SELF_OWNER) || ""; } catch (e) { return ""; } }
  function clearSelfCache() {
    try { for (const k of Object.keys(localStorage)) if (k.indexOf(SELF_CACHE) === 0) localStorage.removeItem(k); } catch (e) {}
  }
  function selfCacheFor(name) {
    const n = String(name || "").trim().toLowerCase();
    if (!n) { if (selfCacheOwner()) clearSelfCache(); return; }
    if (selfCacheOwner() !== n) { clearSelfCache(); try { localStorage.setItem(SELF_OWNER, n); } catch (e) {} }
  }
  function cacheSelf() {
    selfCacheFor(myName());
    const key = selfCacheKey();
    const list = S.self.slice(-500);
    if (!token()) { try { localStorage.removeItem(key); } catch (e) {} return; }
    encSelf(list).then((blob) => {
      /* A DEVICE THAT CANNOT ENCRYPT MUST NOT LOSE THE NOTE. Old WebViews have no crypto.subtle, and the first
         version of this returned early and stored nothing - a note that looked saved and was gone on reload. It
         falls back to plain JSON here and says so in the thread, because losing it is worse than an honest warning
         and silence about either is worst. */
      try {
        if (blob) { localStorage.setItem(key, blob); localStorage.removeItem(key + ".plain"); }
        else { localStorage.setItem(key + ".plain", JSON.stringify(list)); }
      } catch (e) {}
    }).catch(() => {
      try { localStorage.setItem(key + ".plain", JSON.stringify(list)); } catch (e) {}
    });
  }
  /* A NOTE SAVED ON THIS DEVICE ALWAYS COMES BACK, EVEN WHEN THERE IS NO NETWORK AND EVEN WHEN THE SERVER COPY IS OFF.
     The decrypt is async, so the thread paints the moment it is ready rather than blocking the room on a key. */
  async function loadSelf() {
    selfCacheFor(token() ? myName() : "");
    if (!token()) { S.self = []; S.selfLoaded = true; paint(); return; }
    let raw = null, plain = null;
    try { raw = localStorage.getItem(selfCacheKey()); plain = localStorage.getItem(selfCacheKey() + ".plain"); } catch (e) {}
    S.selfPlain = !raw && !!plain;
    const local = raw ? await decSelf(raw) : (plain ? (() => { try { const v = JSON.parse(plain); return Array.isArray(v) ? v : []; } catch (e) { return []; } })() : []);
    if (!S.selfLoaded) { S.self = local; S.selfLoaded = true; paint(); }
    if (!selfServerOn()) return;
    const d = await api("/self?token=" + encodeURIComponent(token()));
    if (d && d.ok && Array.isArray(d.notes)) {
      /* the server's list wins only when it has something to say: an empty answer must not erase notes this device
         is holding, which is how a server restart used to look like a wipe */
      if (d.notes.length || !local.length) { S.self = d.notes; cacheSelf(); paint(); }
    }
  }
  function openSelf() {
    S.selfOpen = true; S.selfErr = ""; S.stats = null; paint();
    const sec = document.querySelector(".ah-selfthread");
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
    selfBottom(); loadSelf().then(selfBottom);
  }
  function selfBottom() {
    const box = document.querySelector(".ah-selfthread .ah-msgs");
    if (box) box.scrollTop = box.scrollHeight;
  }
  /* A LINK IN A NOTE IS A LINK AND EVERYTHING ELSE IS TEXT. Split first, escape each part, so a note can carry a
     URL that opens and can never inject markup into the page. */
  function rich(s) {
    return String(s == null ? "" : s).split(/(https?:\/\/[^\s]+)/g).map((p) =>
      /^https?:\/\//.test(p) ? `<a class="ah-link" href="${esc(p)}" target="_blank" rel="noopener">${esc(p)}</a>` : esc(p)).join("");
  }
  async function selfSend() {
    const inp = document.getElementById("ahSelfMsg");
    if (!inp || !inp.value.trim() || S.selfBusy) return;
    const text = inp.value.trim();
    S.selfBusy = true;
    /* THE DEVICE IS THE STORE UNLESS HE TURNS THE SERVER ON. The note is written here first, always, so a dropped
       connection cannot lose it; the network is a copy and never the only home. */
    const note = { id: "l" + Date.now() + Math.random().toString(36).slice(2, 7), text: text, at: new Date().toISOString(), local: true };
    S.self = S.self.concat([note]);
    cacheSelf();
    S.selfErr = "";
    inp.value = "";
    if (selfServerOn()) {
      const d = await api("/self/send", { token: token(), text: text });
      if (d && d.ok && d.note) {
        S.self = S.self.map((x) => (x.id === note.id ? d.note : x));
        cacheSelf();
      } else {
        /* the note is safe on the device; say the copy did not go, not that the note is lost */
        S.selfErr = t("self_fail");
      }
    }
    S.selfBusy = false;
    paint(); selfBottom();
  }
  async function selfDel(id) {
    const n = S.self.find((x) => x.id === id);
    if (selfServerOn() && n && !n.local) {
      const d = await api("/self/delete", { token: token(), id: id });
      if (!d || !d.ok) { S.selfErr = t("self_fail"); paint(); return; }
    }
    S.self = S.self.filter((x) => x.id !== id);
    cacheSelf(); paint();
  }
  async function copyNote(id) {
    const n = S.self.find((x) => x.id === id);
    if (!n) return;
    let done = false;
    try { await navigator.clipboard.writeText(n.text); done = true; } catch (e) { done = false; }
    if (!done) {
      /* THE OLD ROUTE, BECAUSE THE APP IS ALSO A WEBVIEW. A packaged page can refuse the clipboard API, and a copy
         button that does nothing is worse than none - so fall back to the selection route before giving up. */
      try {
        const ta = document.createElement("textarea");
        ta.value = n.text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        done = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch (e) { done = false; }
    }
    S.selfCopied = done ? id : "";
    if (!done) S.selfErr = t("self_copy_fail");
    paint();
    if (done) setTimeout(() => { if (S.selfCopied === id) { S.selfCopied = ""; paint(); } }, 1600);
  }

  /* THE ENTRY IS A BAR, NOT A TILE. The tiles are groups - things that have members and a link - and this has
     neither: it is one conversation that is always there. Above the grid it reads as the place notes go, and its
     own preview is the last thing saved rather than a member count.
     THE ENTRY IS PROVISIONAL, AND THIS FUNCTION IS THE WHOLE OF IT. Three shapes were built and shown to him on
     2026-12-26 - this bar, a tile inside the grid, and a segmented switch over it - and he has not answered yet. The
     thread, the routes, the privacy check and the stored notes are identical in all three, so a later choice is a
     change to this function and its CSS and to nothing else. Nobody decided this look by default; it shipped so the
     feature could, and the number he gives replaces it. */
  function selfEntry() {
    const n = S.self.length;
    const last = n ? S.self[n - 1] : null;
    return `<button class="ah-self" data-chat="self">
      <span class="ah-self-ic" aria-hidden="true">✎</span>
      <span class="ah-self-main"><b>${t("self")}</b><i>${last ? esc(String(last.text).replace(/\s+/g, " ")).slice(0, 64) : t("self_sub")}</i></span>
      ${n ? `<span class="ah-self-n">${n} ${t("self_count")}</span>` : `<span class="ah-self-lock" aria-hidden="true">🔒</span>`}
    </button>`;
  }

  function selfThread() {
    /* FINDING IT AGAIN IS HALF THE FEATURE. He asked for a place to put links and prompts and come back to; a list
       that can only be scrolled stops being that at about forty notes. The search reads the notes this device holds,
       so it works with no network and answers as fast as he types. */
    const q = String(S.selfQ || "").trim().toLowerCase();
    const shown = q ? S.self.filter((n) => String(n.text || "").toLowerCase().indexOf(q) >= 0) : S.self;
    const notes = shown.map((n) => `<div class="ah-m mine ah-note">
        <div class="ah-mtop"><b>${t("you")}</b><i>${when(n.at)}</i>
          <span class="ah-note-btns">
            <button class="ah-note-b" data-chat="selfcopy" data-id="${esc(n.id)}">${S.selfCopied === n.id ? t("self_copied") : t("self_copy")}</button>
            <button class="ah-note-b del" data-chat="selfdel" data-id="${esc(n.id)}" aria-label="${t("self_del")}">✕</button>
          </span>
        </div>
        <p dir="${dirOf(n.text)}">${rich(n.text)}</p>
      </div>`).join("");
    return `<section class="sect chatsec">
      <div class="ah-thread ah-selfthread">
        <div class="ah-thead">
          <button class="ah-x" data-chat="selfback">‹</button>
          <span class="ah-av sm self">✎</span>
          <div class="ah-who"><b>${t("self")}</b><small>${t("self_sub")}</small></div>
        </div>
        <div class="ah-selfsearch">
          <input id="ahSelfSearch" value="${esc(S.selfQ || "")}" placeholder="${t("self_search")}" aria-label="${t("self_search")}">
          ${q ? `<span class="ah-selfcount">${shown.length}/${S.self.length}</span>` : ""}
        </div>
        ${S.selfPlain ? `<div class="ah-att-err">${t("self_plain")}</div>` : ""}
        <div class="ah-msgs">${notes || `<div class="pn">${q ? t("self_nomatch") : t("self_empty")}</div>`}</div>
        <div class="ah-fmtbar" id="ahFmt" hidden></div>
        ${S.ended && !S.staff ? `<div class="ah-ended" role="status">${esc(t("class_ended"))}</div>` : ""}
        <div class="ah-comp">
          <input id="ahSelfMsg" placeholder="${t("self_ph")}" maxlength="4000">
          <button class="ah-btn" data-chat="selfsend">${t("self_save")}</button>
        </div>
        ${S.selfErr ? `<div class="ah-att-err">${esc(S.selfErr)}</div>` : ""}
      </div>
    </section>`;
  }

  /* WHAT KIND OF THING IS BEING SENT. He asked for this on 9 Dec, before there were accounts: what you type is
     recognised - code, a link, a table, a number, a date, an image - and it goes as a card with its own symbol instead
     of a paragraph that has to be read to be understood. The type travels on the message (fmt) so every phone draws the
     same card, and the composer says what it is about to send, with one way to send it as plain text instead. */
  const FMT = { code: "</>", link: "\u{1F517}", table: "\u25A6", number: "#", date: "\u{1F5D3}", image: "\u{1F5BC}" };
  function fmtOf(text) {
    const t = String(text || "").trim();
    if (!t) return "plain";
    if (/^https?:\/\/\S+$/i.test(t)) return /\.(png|jpe?g|gif|webp|svg)(\?|#|$)/i.test(t) ? "image" : "link";
    if (/^\d{4}-\d{2}-\d{2}/.test(t) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(t)) return "date";
    if (/^[\d.,\s%+\-\u0660-\u0669]+$/.test(t) && /\d|\u0660-\u0669/.test(t)) return "number";
    if (t.indexOf("\n") >= 0 && (t.indexOf("|") >= 0 || t.indexOf("\t") >= 0)
        && t.split("\n").every((l) => !l.trim() || l.indexOf("|") >= 0 || l.indexOf("\t") >= 0)) return "table";
    if (/[;{}]|=>|\b(function|const|let|var|def|class|import|print|console\.log|SELECT|INSERT)\b/.test(t) || /\n\s{2,}\S/.test(t)) return "code";
    return "plain";
  }

  function thread() {
    const g = S.groups.find((x) => x.id === S.open) || { title: "", members: [] };
    const roomState = (typeof state !== "undefined" && state) ? state : (window.state || {});
    const people = ((roomState.room && roomState.room.people) || []).filter((p) => (g.members || []).indexOf(p.name) < 0);
    const msgs = S.msgs.map((m) => {
      const mine = m.from === myName();
      return `<div class="ah-m ${mine ? "mine" : ""}">
        <div class="ah-mtop"><b>${esc(m.from)}</b>${m.kind ? `<span class="ah-chip ${m.state === "done" ? "done" : ""}" ${m.state === "done" ? "" : `data-chat="done" data-id="${esc(m.id)}"`}>${t(m.kind)}${m.state === "done" ? " · " + t("done") : ""}</span>` : ""}<i>${when(m.at)}</i></div>
        ${m.fmt && m.fmt !== "plain"
          ? `<div class="ah-card fmt-${esc(m.fmt)}"><span class="ah-fmt-ic">${FMT[m.fmt] || ""}</span><span class="ah-fmt-l">${t("fmt_" + m.fmt)}</span><pre dir="auto">${esc(m.text)}</pre></div>`
          : `<p dir="${dirOf(m.text)}">${esc(m.text)}</p>`}${attHtml(m)}
      </div>`;
    }).join("");
    /* THE ONES THAT DID NOT SEND, drawn where they would have been, each with its own retry. */
    const failed = (S.failed || []).map((f) => `<div class="ah-m mine ah-failed">
        <div class="ah-mtop"><b>${esc(myName())}</b><i>${when(f.at)}</i></div>
        <p dir="auto">${esc(f.text)}</p>
        <div class="ah-frow"><span class="ah-ferr" data-why="${esc(f.why || "")}">${esc(t(f.why) !== f.why ? t(f.why) : t("send_failed"))}</span>
          <button class="ah-btn" data-chat="retry" data-id="${esc(f.id)}">${t("retry")}</button></div>
      </div>`).join("");
    return `<section class="sect chatsec">
      <div class="ah-thread">
        <div class="ah-thead">
          <button class="ah-x" data-chat="back">‹</button>
          <span class="ah-av sm" style="--c:hsl(${hue(g.title)} 62% 58%)">${esc(initials(g.title))}</span>
          <div class="ah-who"><b>${esc(g.title)}</b><small>${(g.members || []).join(" · ")}</small></div>
          <button class="ah-btn ghost" data-chat="add">${t("add")}</button>
        </div>
        ${S.adding ? `<div class="card ah-form">
          <div class="ah-row"><input id="ahAddName" placeholder="${t("who_ph")}" maxlength="40"><button class="ah-btn" data-chat="addname">${t("add")}</button></div>
          ${people.length ? people.map((p) => `<button class="ah-srow" data-chat="addwho" data-name="${esc(p.name)}"><span class="ah-av sm" style="--c:hsl(${hue(p.name)} 62% 58%)">${esc(initials(p.name))}</span><span class="ah-smain"><b>${esc(p.name)}</b></span></button>`).join("") : `<div class="pn">${t("nobody")}</div>`}
          ${S.err ? `<div class="pn" style="color:var(--danger)">${esc(S.err)}</div>` : ""}
        </div>` : ""}
        <div class="ah-msgs">${msgs || (failed ? "" : `<div class="pn">${t("no_msgs")}</div>`)}${failed}</div>
        <div class="ah-kind">
          ${["msg", "ask", "task", "issue"].map((k) => `<button class="ah-k ${S.kind === k ? "on" : ""}" data-chat="kind" data-kind="${k}">${k === "msg" ? t("kind_msg") : t(k)}</button>`).join("")}
        </div>
        ${S.ended && !S.staff ? `<div class="ah-ended" role="status">${esc(t("class_ended"))}</div>` : ""}
        <div class="ah-comp"${S.ended && !S.staff ? " hidden" : ""}>
          <!-- TWO OF THESE DREW NOTHING. Measured 2026-12-27: rendered in the app's own font stack at the composer's
               own size, the paperclip (U+1F4CE) and the microphone (U+1F3A4) came out as the missing-glyph box - a
               hollow rectangle - while the camera and the picture drew. An emoji is a glyph the device's font has to
               have, and this device does not have those two. They are drawn now as the app's own marks, in the same
               34x34 button and the same colour, so what they look like no longer depends on which fonts are installed.
               THE ROW IS ONE SET. Two line icons beside two solid emoji read as half-finished, which is the same
               complaint one level down, so all four are drawn now: same 24 grid, same 1.8 stroke, same 18px inside
               the same 34px button, in the app's own stroke language - the nav, the files column and the header are
               all strokes, so a row of outlines is the family this row belongs to. -->
          <button class="ah-att" data-chat="att-file" title="${t("att_file")}" aria-label="${t("att_file")}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5 12.3 19.2a5 5 0 0 1-7.1-7.1l8-8a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4"/></svg></button>
          <button class="ah-att" data-chat="att-image" title="${t("att_image")}" aria-label="${t("att_image")}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.6" width="18" height="14.8" rx="2.6"/><circle cx="8.6" cy="9.8" r="1.7"/><path d="M3.6 17.2l4.9-4.6 3.5 3.2 3.4-3 4.9 4.4"/></svg></button>
          <button class="ah-att" data-chat="att-cam" title="${t("att_cam")}" aria-label="${t("att_cam")}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="6.6" width="19.6" height="13" rx="2.6"/><path d="M8.4 6.6l1.5-2.2h4.2l1.5 2.2"/><circle cx="12" cy="13.2" r="3.6"/></svg></button>
          <button class="ah-att${S.rec ? " rec" : ""}" data-chat="att-voice" title="${t("att_voice")}" aria-label="${t("att_voice")}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5"/></svg></button>
          <input id="ahMsg" placeholder="${t("msg_ph")}" maxlength="500"><button class="ah-btn" data-chat="send">${t("send")}</button>
          <input type="file" id="ahPickFile" hidden>
          <input type="file" id="ahPickImage" accept="image/*" hidden>
          <input type="file" id="ahPickCam" accept="image/*" capture="environment" hidden>
          ${S.attErr ? `<div class="ah-att-err">${esc(S.attErr)}</div>` : ""}
        </div>
      </div>
    </section>`;
  }

  function stats() {
    const a = S.stats;
    if (!a || !a.ok) return `<section class="sect chatsec"><div class="sect-h"><h2>${t("nums")}</h2></div><div class="card"><div class="pn">${t("no_num")}</div><button class="ah-btn ghost" data-chat="back">${t("back")}</button></div></section>`;
    const max = Math.max(4, ...a.series.map((d) => Math.max(d.msgs, d.asks)));
    const bars = a.series.map((d) => `<div class="ah-bar"><i style="height:${Math.round((d.msgs / max) * 100)}%"></i><u style="height:${Math.round((d.asks / max) * 100)}%"></u><span>${d.day.slice(8)}</span></div>`).join("");
    const kindTotal = a.byKind.reduce((s, k) => s + k.count, 0) || 1;
    const dur = (sec) => {
      const L = langOf();
      if (sec <= 0) return "—";
      if (sec < 60) return L === "ar" ? "أقل من دقيقة" : "<1 min";
      return Math.round(sec / 60) + (L === "ar" ? "د" : L === "fr" ? " min" : "m");
    };
    return `<section class="sect chatsec">
      <div class="sect-h"><h2>${t("nums")}</h2><button class="ah-x" data-chat="back">‹</button></div>
      <div class="ah-kpis">
        <div class="ah-kpi"><b>${a.groups}</b><span>${t("groups")}</span></div>
        <div class="ah-kpi"><b>${a.messages}</b><span>${t("replies")}</span></div>
        <div class="ah-kpi"><b>${dur(a.avgFirst)}</b><span>${t("first")}</span></div>
        <div class="ah-kpi"><b>${a.resolution}%</b><span>${t("resolved")}</span></div>
      </div>
      <div class="card"><div class="cont-h"><span class="lbl">${t("last7")}</span><span class="chip">${t("messages")} / ${t("requests")}</span></div>
        <div class="ah-chart">${bars}</div></div>
      <div class="card"><div class="cont-h"><span class="lbl">${t("kind")}</span></div>
        ${a.byKind.map((k) => `<div class="ah-krow"><span class="ah-krow-k">${k.kind === "msg" ? t("kind_msg") : t(k.kind)}</span><span class="bar"><i style="width:${Math.round((k.count / kindTotal) * 100)}%"></i></span><b>${k.count}</b></div>`).join("") || `<div class="pn">${t("no_num")}</div>`}
        <div class="ah-krow"><span class="ah-krow-k">${t("aishare")}</span><span class="bar"><i style="width:${a.share}%"></i></span><b>${a.share}%</b></div>
      </div>
      <div class="card"><div class="cont-h"><span class="lbl">${t("load")}</span></div>
        <table class="ah-tab"><thead><tr><th>${t("members")}</th><th>${t("groups")}</th><th>${t("messages")}</th><th>${t("first")}</th></tr></thead>
        <tbody>${a.agents.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.groups}</td><td>${p.messages}</td><td>${dur(p.avg)}</td></tr>`).join("")}</tbody></table>
      </div>
    </section>`;
  }

  function section() {
    if (!token()) return home();
    if (S.selfOpen) return selfThread();
    if (S.stats) return stats();
    if (S.open) return thread();
    return home();
  }

  /* ---------- actions ---------- */
  /* YOUR OWN MESSAGE IS IN THE THREAD BEFORE THE SERVER'S ECHO GETS BACK. Measured 2026-12-31 against the live room:
     a send that the room accepted ({ok:true,id:"m41"}) drew nothing in the sender's own thread until the message list
     was reloaded, because the only thing that appended it was the stream's echo - and that echo is not guaranteed
     (the same measurement showed delivered:0). A student who posts and sees nothing concludes it did not send, which
     is the exact misreading the failed bubble exists to prevent. The room's answer carries the id, so the bubble is
     drawn from it here, and the echo's own guard (S.msgs.some(x => x.id === m.id)) keeps it from drawing twice. */
  function addSent(id, text, kind, fmt) {
    if (!id || S.msgs.some((m) => m.id === id)) return;
    const m = { id: id, from: myName(), text: text, at: new Date().toISOString() };
    if (kind && kind !== "msg") { m.kind = kind; m.state = "open"; }
    if (fmt && fmt !== "plain") m.fmt = fmt;
    S.msgs = S.msgs.concat([m]);
  }
  async function send() {
    const inp = document.getElementById("ahMsg");
    if (!inp || !inp.value.trim() || S.busy) return;
    const text = inp.value.trim();
    const kind = S.kind;
    S.busy = true; inp.value = "";
    const fmt = S.plain ? "plain" : fmtOf(text);
    S.plain = false;
    const d = await api("/send", { token: token(), name: myName(), group: S.open, text: text, kind: kind, fmt: fmt });
    S.busy = false;
    if (d && d.ok) { S.kind = "msg"; addSent(d.id, text, kind, fmt); }
    /* THE ROOM WRITES THE SENTENCE, SO THE ROOM'S SENTENCE IS WHAT HE READS. A refusal comes back as
       { ok:false, error, say } where `error` is a code for a program and `say` is the line written for the person -
       "This is a test account, so it may not post in a class room", or the one that asks the office to add his name.
       This showed the code and kept the words, which is the same as showing nothing. */
    else {
      /* THE CLASS'S OWN ANSWER. When the room says the session has ended, the screen draws the ended state with the
         same sentence rather than a transient error, and the words stay in the box. */
      if (d && (d.sayKey === "class_ended" || d.error === "class_ended")) { S.ended = true; S.err = ""; inp.value = text; }
      else {
        const why = d && (d.sayKey && t(d.sayKey) !== d.sayKey ? t(d.sayKey) : d.say || d.error);
        /* A SEND THAT DID NOT LAND IS A BUBBLE, NOT A SENTENCE IN THE COMPOSER. Measured 2026-12-31: the text went
           back into the box with one line of error, so a person reading the thread saw nothing at all and had no
           way to try again except typing it a second time. The text now lives in the thread as a bubble that says
           it did not send, with the retry on it, and pressing retry sends that same text again. */
        S.failed = S.failed.concat([{ id: "f" + Date.now() + Math.random().toString(36).slice(2, 7),
                                      text: text, kind: kind, fmt: fmt, at: Date.now(), why: why || "send_failed" }]);
        S.err = "";
      }
    }
    paint();
  }
  /* THE SAME TEXT, SENT AGAIN. Nothing about the transport changes: it is the same /send with the same body, and
     the bubble settles into sent or stays failed with the reason it got. */
  async function retry(id) {
    const f = S.failed.find((x) => x.id === id);
    if (!f || S.busy) return;
    S.busy = true;
    const d = await api("/send", { token: token(), name: myName(), group: S.open, text: f.text, kind: f.kind, fmt: f.fmt });
    S.busy = false;
    if (d && d.ok) { S.failed = S.failed.filter((x) => x.id !== id); addSent(d.id, f.text, f.kind, f.fmt); }
    else {
      const why = d && (d.sayKey && t(d.sayKey) !== d.sayKey ? t(d.sayKey) : d.say || d.error);
      f.why = why || "send_failed";
    }
    paint();
  }
  /* A GROUP LINK, NOT ANY URL. WhatsApp group invites are chat.whatsapp.com/<code>, Telegram ones are t.me/<name>
     or t.me/+<code>; anything else is not a group this app can join, so it is refused here rather than stored and
     found useless later. */
  function isGroupLink(v) {
    const raw = String(v || "").trim();
    if (!/^https?:\/\//i.test(raw)) return false;
    let u; try { u = new URL(raw); } catch (e) { return false; }
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "chat.whatsapp.com") return u.pathname.replace(/\//g, "").length >= 8;
    if (host === "t.me" || host === "telegram.me") return u.pathname.replace(/\//g, "").length >= 3;
    return false;
  }
  async function create() {
    const inp = document.getElementById("ahNewName");
    const title = inp ? inp.value.trim() : "";
    if (title.length < 2) { S.err = "bad_title"; paint(); return; }
    const lk = document.getElementById("ahNewLink");
    const link = lk ? lk.value.trim() : "";
    if (!isGroupLink(link)) { S.err = "bad_link"; paint(); return; }
    const d = await api("/group/create", { token: token(), title: title, link: link });
    if (d && d.ok) { S.creating = false; S.err = ""; await loadGroups(); S.open = d.group.id; await openGroup(d.group.id); }
    else { S.err = (d && d.error) || "failed"; paint(); }
  }
  async function addWho(name) {
    const d = await api("/group/add", { token: token(), id: S.open, name: name });
    if (d && d.ok) { S.adding = false; S.err = ""; await loadGroups(); await openGroup(S.open); }
    else { S.err = (d && d.error) || "failed"; paint(); }
  }
  async function markDone(id) {
    const d = await api("/msg/state", { token: token(), id: id, state: "done" });
    if (d && d.ok) { const m = S.msgs.find((x) => x.id === id); if (m) m.state = "done"; paint(); }
  }

  document.addEventListener("click", (ev) => {
    const el = ev.target.closest ? ev.target.closest("[data-chat]") : null;
    if (!el) return;
    const act = el.getAttribute("data-chat");
    if (act === "open") { ev.preventDefault(); openGroup(el.getAttribute("data-id")); }
    else if (act === "back") { S.open = null; S.stats = null; S.adding = false; S.msgs = []; loadGroups(); paint(); }
    else if (act === "sheet") { S.sheet = !S.sheet; paint(); }
    else if (act === "new") { S.creating = !S.creating; S.err = ""; paint(); }
    else if (act === "create") { ev.preventDefault(); create(); }
    else if (act === "add") { S.adding = !S.adding; paint(); }
    else if (act === "addwho") { ev.preventDefault(); addWho(el.getAttribute("data-name")); }
    else if (act === "addname") { ev.preventDefault(); var i = document.getElementById("ahAddName"); var nm = i ? i.value.trim() : ""; if (nm) addWho(nm); }
    else if (act === "stats") { loadStats(); }
    else if (act === "tg") { linkCode(); }
    else if (act === "tgclose") { S.tg = null; paint(); }
    else if (act === "self") { ev.preventDefault(); openSelf(); }
    else if (act === "selfback") { S.selfOpen = false; S.selfErr = ""; paint(); }
    else if (act === "selfsend") { ev.preventDefault(); selfSend(); }
    else if (act === "selfdel") { ev.preventDefault(); selfDel(el.getAttribute("data-id")); }
    else if (act === "selfcopy") { ev.preventDefault(); copyNote(el.getAttribute("data-id")); }
    else if (act === "send") { ev.preventDefault(); send(); }
    else if (act === "retry") { ev.preventDefault(); retry(el.getAttribute("data-id")); }
    else if (act === "kind") { S.kind = el.getAttribute("data-kind"); paint(); }
    else if (act === "plain") { ev.preventDefault(); S.plain = true; paintFmtChip(); }
    else if (act === "done") { ev.preventDefault(); markDone(el.getAttribute("data-id")); }
    else if (act === "att-file") { ev.preventDefault(); var f1 = document.getElementById("ahPickFile"); if (f1) f1.click(); }
    else if (act === "att-image") { ev.preventDefault(); var f2 = document.getElementById("ahPickImage"); if (f2) f2.click(); }
    else if (act === "att-cam") { ev.preventDefault(); var f3 = document.getElementById("ahPickCam"); if (f3) f3.click(); }
    else if (act === "att-voice") { ev.preventDefault(); toggleRec(); }
  });
  document.addEventListener("input", (ev) => {
    if (!ev.target || ev.target.id !== "ahSelfSearch") return;
    S.selfQ = ev.target.value || "";
    const caret = ev.target.selectionStart;
    paint();
    const again = document.getElementById("ahSelfSearch");
    if (again) { again.focus(); try { again.setSelectionRange(caret, caret); } catch (e) {} }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    if (ev.target && ev.target.id === "ahMsg") { ev.preventDefault(); send(); }
    if (ev.target && ev.target.id === "ahSelfMsg") { ev.preventDefault(); selfSend(); }
    if (ev.target && ev.target.id === "ahNewName") { ev.preventDefault(); create(); }
    if (ev.target && ev.target.id === "ahAddName") { ev.preventDefault(); var nm = ev.target.value.trim(); if (nm) addWho(nm); }
  });

  /* THE CHIP ABOVE THE COMPOSER: what this message is about to be, and the one way to say otherwise. It is painted
     from the field's own text on every keystroke, so it can never describe a message that has already changed. */
  function paintFmtChip() {
    const box = document.getElementById("ahFmt");
    const inp = document.getElementById("ahMsg");
    if (!box) return;
    const text = inp ? inp.value : "";
    const k = fmtOf(text);
    if (!text.trim() || k === "plain") { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = S.plain
      ? `<span class="ah-fmt-ic">${FMT[k]}</span><span>${t("as_plain")}</span><button class="ah-fmt-b" data-chat="plain">${t("use_type")}</button>`
      : `<span class="ah-fmt-ic">${FMT[k]}</span><span>${t("sending_as")} <b>${t("fmt_" + k)}</b></span><button class="ah-fmt-b" data-chat="plain">${t("as_plain")}</button>`;
  }
  document.addEventListener("input", (ev) => {
    if (ev.target && ev.target.id === "ahMsg") paintFmtChip();
  });
  document.addEventListener("click", (ev) => {
    const el = ev.target.closest ? ev.target.closest("[data-chat]") : null;
    if (el && el.getAttribute("data-chat") === "plain" && S.plain) { ev.preventDefault(); S.plain = false; paintFmtChip(); }
  }, true);

  /* a token that arrives after the page has drawn (sign-in) starts the stream */
  let lastTok = token();
  setInterval(() => {
    const now = token();
    if (now !== lastTok) { lastTok = now; if (now) { S.selfLoaded = false; loadGroups(); connect(); loadSelf(); } else { S.groups = []; S.open = null; S.self = []; S.selfOpen = false; paint(); } }
  }, 2500);

  const dirOf = (x) => /[\u0600-\u06FF]/.test(String(x == null ? "" : x)) ? (document.documentElement.dir === "ltr" ? "ltr" : "rtl") : "auto";
window.CHAT = { section: section, reload: loadGroups, state: S };
  if (token()) { loadGroups(); connect(); loadSelf(); }
})();
