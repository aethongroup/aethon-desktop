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
  const ROOM = LSGET("ah.room", null) || (location.protocol === "https:" ? location.origin + "/room/hayat" : "http://127.0.0.1:8100");
  const token = () => LSGET("ah.token", null);
  const myName = () => LSGET("ah.name", null) || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const isAr = () => (document.documentElement.getAttribute("lang") || "ar").indexOf("en") !== 0;

  const S = { groups: [], open: null, msgs: [], sheet: false, creating: false, adding: false, stats: null, kind: "msg", busy: false, err: "", tg: null };
  const T = {
    ar: { unnamed: "جروب بلا اسم", chat: "الشات", groups: "جروبات", members: "أعضاء", messages: "رسايل", newg: "جروب جديد", all: "كل الجروبات",
          nums: "الأرقام", back: "رجوع", add: "إضافة", send: "إرسال", empty: "مفيش جروبات لسه. اعمل جروب وابدأ.",
          name_ph: "اسم الجروب", create: "إنشاء", msg_ph: "اكتب رسالة", no_msgs: "مفيش رسايل في الجروب ده",
          nobody: "مفيش حد في الغرفة دلوقتي، اكتب الاسم فوق", who_ph: "اسم الحساب", request: "طلب", ask: "سؤال", task: "واجب", issue: "مشكلة",
          done: "تم", open: "مفتوح", dm: "رسالة خاصة", signin: "سجّل دخول الأول عشان الجروبات", you: "أنت",
          replies: "رسايل", first: "متوسط أول رد", resolved: "نسبة اللي خلص", requests: "طلبات", aishare: "رد آلي",
          last7: "آخر ٧ أيام", load: "حمل كل واحد", kind: "النوع", no_num: "لسه مفيش أرقام",
          tg: "تيليجرام", tg_hint: "ابعت الكود ده للبوت في تيليجرام، وهيتوصل بحسابك على طول. الكود صالح ١٠ دقايق.",
          tg_fail: "مش قادر أعمل كود دلوقتي، جرب تاني" },
    en: { unnamed: "Unnamed group", chat: "Chat", groups: "groups", members: "members", messages: "messages", newg: "New group", all: "All groups",
          nums: "Numbers", back: "Back", add: "Add", send: "Send", empty: "No groups yet. Make one and start.",
          name_ph: "Group name", create: "Create", msg_ph: "Write a message", no_msgs: "No messages in this group yet",
          nobody: "Nobody is in the room right now, type the name above", who_ph: "Account name", request: "request", ask: "question", task: "homework", issue: "problem",
          done: "done", open: "open", dm: "Direct", signin: "Sign in to use groups", you: "you",
          replies: "messages", first: "first reply", resolved: "resolved", requests: "requests", aishare: "AI replies",
          last7: "last 7 days", load: "per person", kind: "type", no_num: "no numbers yet",
          tg: "Telegram", tg_hint: "Send this code to the bot on Telegram and it links to your account. The code lasts 10 minutes.",
          tg_fail: "Could not make a code, try again" }
  };
  const t = (k) => (isAr() ? T.ar : T.en)[k] || k;

  function paint() { try { if (typeof window.render === "function") window.render(); } catch (e) {} }

  async function api(path, body) {
    try {
      const r = await fetch(ROOM + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
      return await r.json();
    } catch (e) { return { ok: false, error: "offline" }; }
  }

  async function loadGroups() {
    if (!token()) return;
    const d = await api("/groups?token=" + encodeURIComponent(token()));
    if (d && d.ok) { S.groups = d.groups || []; paint(); }
  }
  async function openGroup(id) {
    S.open = id; S.msgs = []; S.stats = null; S.sheet = false; S.creating = false; S.adding = false; S.err = "";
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
  }
  function appStream() { try { return (typeof es !== "undefined" && es) ? es : null; } catch (e) { return null; } }
  function connect() {
    const own = appStream();
    if (own) { attach(own); return; }
    if (!token()) return;
    if (es) { try { es.close(); } catch (e) {} }
    let device = LSGET("ah.device", null);
    if (!device) { device = Math.random().toString(36).slice(2, 8); try { localStorage.setItem("ah.device", JSON.stringify(device)); } catch (e) {} }
    es = new EventSource(ROOM + "/events?name=" + encodeURIComponent(myName()) + "&device=" + encodeURIComponent(device) + "&token=" + encodeURIComponent(token()));
    es.addEventListener("hello", (e) => { try { const d = JSON.parse(e.data); if (d.groups) { S.groups = d.groups; paint(); } } catch (err) {} });
    es.addEventListener("groups", (e) => { try { const d = JSON.parse(e.data); S.groups = d.groups || []; paint(); } catch (err) {} });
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
        <i>${(g.members || []).length} ${t("members")}</i>
        ${g.count ? `<em class="ah-badge">${g.count}</em>` : ""}
      </button>`).join("");
    return `<section class="sect chatsec">
      <div class="sect-h"><h2>${t("chat")}</h2><span>${gs.length} ${t("groups")}</span></div>
      ${!token() ? `<div class="card"><div class="pn">${t("signin")}</div></div>` : `
      <div class="ah-grid" style="--cols:${Math.min(4, Math.max(2, gs.length + 1))}">
        <button class="ah-tile new" data-chat="new"><span class="ah-plus">+</span><b>${t("newg")}</b><i>&nbsp;</i></button>
        ${tiles}
      </div>
      ${gs.length ? "" : `<div class="pn ah-grid-none">${t("empty")}</div>`}
      <div class="ah-acts">
        <button class="ah-btn ghost" data-chat="sheet">${t("all")} · ${gs.length}</button>
        <button class="ah-btn ghost" data-chat="stats">${t("nums")}</button>
        <button class="ah-btn ghost" data-chat="tg">${t("tg")}</button>
      </div>`}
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

  function createForm() {
    return `<div class="card ah-form">
      <div class="cont-h"><span class="lbl">${t("newg")}</span></div>
      <div class="ah-row"><input id="ahNewName" placeholder="${t("name_ph")}" maxlength="60"><button class="ah-btn" data-chat="create">${t("create")}</button></div>
      ${S.err ? `<div class="pn" style="color:var(--danger)">${esc(S.err)}</div>` : ""}
    </div>`;
  }

  function sheet() {
    return `<div class="card ah-sheet">
      <div class="cont-h"><span class="lbl">${t("all")} · ${S.groups.length}</span><button class="ah-x" data-chat="sheet">✕</button></div>
      ${S.groups.map((g) => `<button class="ah-srow" data-chat="open" data-id="${esc(g.id)}">
        <span class="ah-av sm" style="--c:hsl(${hue(g.title)} 62% 58%)">${esc(initials(g.title))}</span>
        <span class="ah-smain"><b>${esc(g.title)}</b><i>${(g.members || []).length} ${t("members")}${g.last ? " · " + esc(g.last.text || "").slice(0, 40) : ""}</i></span>
        ${g.count ? `<b class="ah-badge">${g.count}</b>` : ""}
      </button>`).join("")}
    </div>`;
  }

  function thread() {
    const g = S.groups.find((x) => x.id === S.open) || { title: "", members: [] };
    const roomState = (typeof state !== "undefined" && state) ? state : (window.state || {});
    const people = ((roomState.room && roomState.room.people) || []).filter((p) => (g.members || []).indexOf(p.name) < 0);
    const msgs = S.msgs.map((m) => {
      const mine = m.from === myName();
      return `<div class="ah-m ${mine ? "mine" : ""}">
        <div class="ah-mtop"><b>${esc(m.from)}</b>${m.kind ? `<span class="ah-chip ${m.state === "done" ? "done" : ""}" ${m.state === "done" ? "" : `data-chat="done" data-id="${esc(m.id)}"`}>${t(m.kind)}${m.state === "done" ? " · " + t("done") : ""}</span>` : ""}<i>${when(m.at)}</i></div>
        <p dir="auto">${esc(m.text)}</p>
      </div>`;
    }).join("");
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
        <div class="ah-msgs">${msgs || `<div class="pn">${t("no_msgs")}</div>`}</div>
        <div class="ah-kind">
          ${["msg", "ask", "task", "issue"].map((k) => `<button class="ah-k ${S.kind === k ? "on" : ""}" data-chat="kind" data-kind="${k}">${k === "msg" ? t("messages") : t(k)}</button>`).join("")}
        </div>
        <div class="ah-comp"><input id="ahMsg" placeholder="${t("msg_ph")}" maxlength="500"><button class="ah-btn" data-chat="send">${t("send")}</button></div>
      </div>
    </section>`;
  }

  function stats() {
    const a = S.stats;
    if (!a || !a.ok) return `<section class="sect chatsec"><div class="sect-h"><h2>${t("nums")}</h2></div><div class="card"><div class="pn">${t("no_num")}</div><button class="ah-btn ghost" data-chat="back">${t("back")}</button></div></section>`;
    const max = Math.max(4, ...a.series.map((d) => Math.max(d.msgs, d.asks)));
    const bars = a.series.map((d) => `<div class="ah-bar"><i style="height:${Math.round((d.msgs / max) * 100)}%"></i><u style="height:${Math.round((d.asks / max) * 100)}%"></u><span>${d.day.slice(8)}</span></div>`).join("");
    const kindTotal = a.byKind.reduce((s, k) => s + k.count, 0) || 1;
    const dur = (sec) => (sec <= 0 ? (isAr() ? "—" : "—") : sec < 60 ? (isAr() ? "أقل من دقيقة" : "<1 min") : Math.round(sec / 60) + (isAr() ? "د" : "m"));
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
        ${a.byKind.map((k) => `<div class="ah-krow"><span class="ah-krow-k">${k.kind === "msg" ? t("messages") : t(k.kind)}</span><span class="bar"><i style="width:${Math.round((k.count / kindTotal) * 100)}%"></i></span><b>${k.count}</b></div>`).join("") || `<div class="pn">${t("no_num")}</div>`}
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
    if (S.stats) return stats();
    if (S.open) return thread();
    return home();
  }

  /* ---------- actions ---------- */
  async function send() {
    const inp = document.getElementById("ahMsg");
    if (!inp || !inp.value.trim() || S.busy) return;
    const text = inp.value.trim();
    const kind = S.kind;
    S.busy = true; inp.value = "";
    const d = await api("/send", { token: token(), name: myName(), group: S.open, text: text, kind: kind });
    S.busy = false;
    if (d && d.ok) { S.kind = "msg"; }
    else { S.err = d && d.error ? d.error : "send_failed"; inp.value = text; }
    paint();
  }
  async function create() {
    const inp = document.getElementById("ahNewName");
    const title = inp ? inp.value.trim() : "";
    if (title.length < 2) { S.err = "bad_title"; paint(); return; }
    const d = await api("/group/create", { token: token(), title: title });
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
    else if (act === "send") { ev.preventDefault(); send(); }
    else if (act === "kind") { S.kind = el.getAttribute("data-kind"); paint(); }
    else if (act === "done") { ev.preventDefault(); markDone(el.getAttribute("data-id")); }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    if (ev.target && ev.target.id === "ahMsg") { ev.preventDefault(); send(); }
    if (ev.target && ev.target.id === "ahNewName") { ev.preventDefault(); create(); }
    if (ev.target && ev.target.id === "ahAddName") { ev.preventDefault(); var nm = ev.target.value.trim(); if (nm) addWho(nm); }
  });

  /* a token that arrives after the page has drawn (sign-in) starts the stream */
  let lastTok = token();
  setInterval(() => {
    const now = token();
    if (now !== lastTok) { lastTok = now; if (now) { loadGroups(); connect(); } else { S.groups = []; S.open = null; paint(); } }
  }, 2500);

  window.CHAT = { section: section, reload: loadGroups, state: S };
  if (token()) { loadGroups(); connect(); }
})();
