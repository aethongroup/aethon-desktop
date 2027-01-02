/* Al-Hayat — working app. Design 6 (glass / dark) with a live lighting cycle. */

/* THE SHELL'S NUMBERS, INTO THE FOUR VARIABLES THE LAYOUT ALREADY READS.
   MainActivity pushes the real insets here on every layout change (pushInsets -> window.__setInsets).
   Nothing defined this function, so the push went nowhere: the page padded from env() alone, and on
   Android env(safe-area-inset-*) is the display cutout - 0 on a phone without one, whatever the status
   bar actually takes. The numbers arrive in device pixels and this page lays out in CSS pixels
   (width=device-width), so they are divided by the device pixel ratio before they are written, the way
   PRISM's shell divides by the display density. They land in --native-sa-*, and styles.css takes the
   larger of those and env(): a browser has no push, a phone without a notch has no env(), and neither
   source can be trusted on its own.
   The shell can call this before the document has a root element, so the numbers are kept on window and
   applied again once the document is up. */
(function () {
  let pending = null;
  function apply() {
    if (!pending || !document.documentElement) return;
    const dpr = window.devicePixelRatio || 1;
    const px = (v) => Math.max(0, Math.round((Number(v) || 0) / dpr)) + "px";
    const st = document.documentElement.style;
    st.setProperty("--native-sa-t", px(pending[0]));
    st.setProperty("--native-sa-r", px(pending[1]));
    st.setProperty("--native-sa-b", px(pending[2]));
    st.setProperty("--native-sa-l", px(pending[3]));
  }
  window.__setInsets = function (top, right, bottom, left) {
    pending = [top, right, bottom, left];
    apply();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  else apply();
})();
/* The version this page is. The bundler writes an alhayat-web-<x.y.z> stamp into the head of the
   packaged page, so the package can never claim a version other than the one it was built from.
   The fallback below is 0.0.0 on purpose: it is what the page says when it cannot find a stamp, and
   "unknown" is the only honest answer there. It used to hold a number that had to be bumped by hand in
   the same commit as version.json, and nobody bumped it from 1.5.16 - so for three releases the
   packaged page claimed a version in its stamp and a different one in its own constant, and the
   published 1.5.20 APK was a 1.5.16 program wearing the new number. A fallback that has to be
   maintained by hand is a second version source; this one cannot disagree with the build because it
   never claims to be the build. tools/apk-version.sh refuses a page whose claims disagree. */
const APP_VERSION = (function () {
  try {
    const m = document.documentElement.outerHTML.match(/alhayat-web-(\d+\.\d+\.\d+)/);
    if (m) return m[1];
  } catch {}
  return "0.0.0";
})();
/* THE BUILD THIS PAGE IS, from the stamp the build writes into the head. It is what the update check compares,
   because it moves when the bytes move and a version number does not - see AethonVersionCheck.offer. */
const APP_BUILD = (function () {
  try {
    const m = document.querySelector('meta[name="build"]');
    return (m && m.content) || "";
  } catch { return ""; }
})();
/* A PICKER THAT WEARS THE APP, NOT THE OPERATING SYSTEM. Measured 2026-12-30 from his photograph of the code
   screen: a native <select> opens its list with the OS's own panel - a white sheet in the dark theme, the system
   font, a blue highlight on the current row, and a fixed height that runs far past its options. `appearance:none`
   styles the closed control and nothing about the open one, because the open one is not in the document at all.
   So every picker is drawn from these pieces: a control that shows the current value, a panel that takes the
   theme's background, text, font, border and accent, and a height that is its own options' height. */
function pickerHTML(id, cls, items, cur, label, mark) {
  const sel = items.find((i) => i.v === cur) || null;
  const now = sel || items[0] || { v: "", label: "" };
  /* NOTHING IS CHOSEN UNTIL SOMETHING IS CHOSEN. A picker whose current value is not in its list - the template mark,
     which is an action rather than a setting - used to mark its first row as the selection, so an untouched list read
     as "وورد" already picked. The mark follows the value that is actually chosen, and a list with none marks none. */
  const rows = items.map((i) =>
    `<button type="button" class="pick-row${sel && i.v === sel.v ? " on" : ""}" data-v="${escH(i.v)}" role="option" aria-selected="${!!sel && i.v === sel.v}">${escH(i.label)}</button>`).join("");
  /* A PICKER CAN BE A MARK. On the code screen's strip every action is a bare symbol and the word lives in title and
     aria-label, so the control takes the mark instead of the current value and the panel is still the app's own. */
  const face = mark || `<span class="pick-cur">${escH(now.label)}</span>`;
  return `<div class="pick${cls ? " " + cls : ""}" data-pick="${id}">` +
    `<button type="button" class="pick-ctl" id="${id}" aria-haspopup="listbox" aria-expanded="false" aria-label="${escH(label || "")}" title="${escH(label || "")}">${face}</button>` +
    `<div class="pick-panel" role="listbox" hidden>${rows}</div></div>`;
}
/* THE PANEL CLOSES ON A CLICK ANYWHERE ELSE, WHICH IS WHAT A POPUP OWES A PERSON. One listener for the whole
   document rather than one per picker: a screen can be redrawn many times a second and a listener per render is
   how this file has leaked handlers before. */
document.addEventListener("click", () => {
  document.querySelectorAll(".pick-panel:not([hidden])").forEach((p) => {
    p.hidden = true;
    const c = p.parentElement && p.parentElement.querySelector(".pick-ctl");
    if (c) c.setAttribute("aria-expanded", "false");
  });
});
function wirePicker(root, id, onPick) {
  const box = (root || document).querySelector(`[data-pick="${id}"]`);
  if (!box) return;
  const ctl = box.querySelector(".pick-ctl"), panel = box.querySelector(".pick-panel");
  if (!ctl || !panel) return;
  const close = () => { panel.hidden = true; ctl.setAttribute("aria-expanded", "false"); };
  ctl.onclick = (e) => {
    e.stopPropagation();
    const wasOpen = !panel.hidden;
    document.querySelectorAll(".pick-panel:not([hidden])").forEach((p) => { p.hidden = true; });
    panel.hidden = wasOpen;
    ctl.setAttribute("aria-expanded", String(!wasOpen));
  };
  const cur = box.querySelector(".pick-cur");
  panel.querySelectorAll(".pick-row").forEach((r) => {
    /* THE CONTROL SHOWS WHAT WAS CHOSEN, ON A SCREEN THAT DOES NOT REDRAW. The code screen redraws after a pick and
       its label comes back with the redraw, but a tool's option list is drawn once and only read on Run, so without
       this line the control kept the old value on its face while the run used the new one. */
    r.onclick = (e) => { e.stopPropagation(); close(); if (cur) cur.textContent = r.textContent; onPick(r.dataset.v); };
  });
  box.onkeydown = (e) => { if (e.key === "Escape") { close(); ctl.focus(); } };
}

function verCmp(a, b) {
  const x = String(a || "0").split(".").map((n) => parseInt(n, 10) || 0);
  const y = String(b || "0").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
}
/* the update feed and the shell's own report. Inside the Android package the page has no origin of
   its own, so the shell fetches the feed (see Updater.java) and calls window.__upd with the result;
   in a browser the page reads version.json next to itself, as before. */
const FEED_URL = "https://alhayat-room.aethongroup.workers.dev/version.json";
function nativeUpd() {
  const n = window.AlHayatNative;
  return n && typeof n.versionCode === "function" ? n : null;
}

/* Where a person goes when the phone will not take the update. Both are the download route the site's
   own row uses - the first is the download worker, the second its mirror - and each answers with the
   asset the feed names (checked 2026-12-22: both redirect to the alhayat-room v-tag release asset).
   They are in the page because the one time the card below is shown is the one time the in-app updater
   cannot work, so a link somebody has to be sent by hand is a link that will not arrive. */
const UPDATE_DOWNLOAD_LINKS = [
  "https://aethon-dl.aethongroup.workers.dev/dl/alhayat-room/android",
  "https://datum-dl.pages.dev/dl/alhayat-room/android",
];
/* A link the page cannot open itself. Inside the package the page lives on 127.0.0.1 and the WebView has
   no downloader, so the shell's own opener is asked for the address; in a browser a new tab is right. */
function openDownload(url) {
  const nat = nativeUpd();
  if (nat && typeof nat.openUrl === "function") { try { nat.openUrl(url); return; } catch {} }
  try { window.open(url, "_blank", "noopener"); } catch { location.href = url; }
}

/* ---------- state ---------- */
/* THE FOUR KEYS THAT MAKE A PERSON ARE ALSO KEPT BY THE SHELL.
   localStorage belongs to an origin, and in the app the origin is 127.0.0.1 and a port. An update, a relaunch or a
   launch that could not have the port is a different store, and the program then asks a student who has registered to
   register again - his words, 2026-12-25: «البرنامج لما اسجل مرة يبق خلاص التسجيل تتحفظ مش لازم ادخل اسجل تاني». So
   these four are mirrored into the app's own preferences through the bridge, which belong to the package and not to a
   port, and read back at boot when the store is empty. On the web there is no bridge and nothing here changes. */
const KEEP = ["ah.token", "ah.name", "ah.pic", "ah.picAt"];
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
    if (KEEP.indexOf(k) < 0) return;
    try { const n = window.AlHayatNative; if (n && typeof n.keep === "function") n.keep(k, JSON.stringify(v)); } catch {}
  }
};
/* read back before the first paint, so a store that was emptied by a new origin is refilled rather than shown as a
   sign-in form */
(function adoptKept() {
  try {
    const n = window.AlHayatNative;
    if (!n || typeof n.kept !== "function") return;
    for (const k of KEEP) {
      let mine = null;
      try { mine = localStorage.getItem(k); } catch {}
      if (mine !== null) continue;
      const theirs = n.kept(k);
      if (theirs) { try { localStorage.setItem(k, theirs); } catch {} }
    }
  } catch {}
})();
/* THE APP'S OWN SESSION IS A SESSION THIS PAGE CAN SEE.
   In the native app a student signs in on the app's own screen, so this page's storage has never held a session
   for them - and every screen it draws inside the app therefore drew its own door, measured 2026-12-25 on the
   code screen, where a student who was already in the room was asked for a name and a PIN again. The shell puts
   the session it holds on the WebView before the page loads; where it is there, this page uses it. On the web
   the object is absent and nothing below changes, so the identity check is the same check it always was - a
   native session is simply one this page can now see. */
const NATIVE = (function () {
  try {
    const n = window.AlHayatNative;
    if (n && typeof n.token === "function") {
      const o = { token: String(n.token() || ""), name: String(n.name() || ""), room: String(n.room() || "") };
      /* ADOPTED HERE, BEFORE THE FIRST PAINT, NOT WHEN resolveIdentity RUNS. Measured 2026-12-25: the boot painted
         the code screen, the code screen read the store, the store was still empty because resolveIdentity runs at
         the end of the boot - so the first frame was the door and nothing repainted it afterwards. Writing it here
         means the very first render already has the session, which is the whole point of the bridge. */
      if (o.token) {
        LS.set("ah.token", o.token);
        if (o.name) LS.set("ah.name", o.name);
        if (o.room) LS.set("ah.room", o.room);
      }
      return o;
    }
  } catch (e) {}
  return null;
})();
/* WHAT THIS PAGE SAW OF THE APP'S SESSION, IN THE LOG BESIDE THE FRAME. A door in a frame cannot say whether the
   page found no session, found one and had it refused, or never found the shell's reader at all. Measured
   2026-12-25: the composed page still drew its door and the log said nothing about why. */
try { console.log("native-session " + (NATIVE ? ("present token=" + NATIVE.token.length + " room=" + NATIVE.room) : "absent")); } catch (e) {}

/* A NAMED SCREEN CAN BE OPENED DIRECTLY. The app restores the section you were last in, which is right for him
   and wrong for anything that has to look at a named screen: driving it by clicks kept landing back inside the
   lesson that was open. ?screen=subjects (or room, code, progress, settings, subject/<id>, lesson/<id>) sets the
   route at boot, and it also suppresses the restore for that load so the named screen is the one that draws. */
const QS = new URLSearchParams(location.search);
const WANT_SCREEN = (QS.get("screen") || "").trim();
const SCREEN_OK = /^(room|subjects|code|progress|settings|subject|lesson)(\/[A-Za-z0-9_-]+)?$/.test(WANT_SCREEN);

/* THE QUERY STRING NAMES A LANGUAGE ONLY IF IT IS ONE THIS BUILD CARRIES. A ?lang=fr link must open French, and
   ?lang=en must keep opening English; anything else falls through to the stored choice. */
const LANGS = ["ar", "en", "fr"];
const langFrom = (v) => { const t = String(v || "").toLowerCase(); const hit = LANGS.find((l) => t.startsWith(l)); return hit || ""; };
const state = {
  /* THE APP'S LANGUAGE IS THE PRODUCT'S, NOT THE DEVICE'S. Main's rule, 2026-12-25: no app detects the device language;
     each opens in its own default and the person changes it in Settings. In the packaged app the shell hands its declared
     language over as window.__aethonLang before this script runs, so the two can never disagree; on the web there is no
     shell and the default stays Arabic, which is what this centre's page is. */
  lang: langFrom(QS.get("lang")) || LS.get("ah.lang", (window.__aethonLang || "ar")),
  progress: LS.get("ah.progress", {}),          // {lessonId:{ex:{i:true},done:true}}
  recent: LS.get("ah.recent", []),              // [{id, at}] newest first, the lessons he actually opened
  room: { connected: false, conn: 'idle', people: [], messages: [], me: null, beat: null, myHand: false,
          sharer: null, sharing: false, micOn: false, remote: false, note: null, degraded: false, path: "" },
  authMode: LS.get("ah.authMode", "login"),
  role: LS.get("ah.role", "student"),     // decided by the server, never by the device
  office: LS.get("ah.office", false),     // the server says whether the inbox routes are actually served
  view: SCREEN_OK ? {} : LS.get("ah.view", {}),   // a named screen starts at the top; the saved scroll belongs to the section he was in
  pic: LS.get("ah.pic", null),            // his picture: the device keeps it, the account owns it
  picAt: LS.get("ah.picAt", 0),
  cam: null, camBusy: false, picMsg: "", avatars: false,
  /* ASKED ONCE, AT REGISTRATION, NOT BURIED IN SETTINGS. His words, 2026-12-25: «كمان في البرنامج يدخلني اختار صورة
     للملف الشخصي» - the program lets me pick a picture for the profile. A new account is asked here, in the room it
     just entered, and the question is one row with the same three routes the settings card offers: from his photos,
     the camera, or an avatar. Once answered or skipped it is never asked again; the card in the settings stays. */
  picAsk: false,
  explainOpen: false, explainMode: "whole", explainErr: "",
  toolsOpen: false,          // the tools library, opened from inside the code screen and drawn over the code area
  profile: false,          // the profile sheet, opened from the avatar in the header
  signOutAsk: false,       // the sign-out's second tap: the first one asks, the second one ends the session
  officeMsgs: null,          // the student's own thread with the centre, null until it has been read
  officeErr: null,
  officeBusy: false,
  code: { lang: LS.get("ah.code.lang", "javascript"), src: LS.get("ah.code.src", {}), out: null, err: null, frame: null, busy: false, ran: false, explain: null },
  colour: LS.get("ah.colour", { mode: "cycle", pos: 0, dir: 1, seg: 30000 }),
  theme: QS.get("theme") || LS.get("ah.theme", "dark"),   // system | light | dark
  route: SCREEN_OK ? WANT_SCREEN : "room",
  banner: null,                                  // {version, notes}
  updateState: "idle"                            // idle | checking | ready | applying | blocked
};
/* A PACK WINS, THE INLINE OBJECT IS THE FLOOR. The three languages this app has live in window.I18N, which is where
   they were written by hand and where they stay; a language a fill produced arrives as i18n/<code>.json, and the
   pack is what the app reads once it has one. The fallback is not decoration: the app runs offline from a service
   worker, so a pack that has not been cached yet must leave every screen reading exactly what it read before,
   never an empty string and never a key. Measured 2027-01-02: 314 keys in each of ar, en and fr, the three that
   exist; the other 95 are not offered in the picker until a fill has produced them, because a language that
   reads English everywhere is a lie told by the menu. */
window.AH_PACKS = window.AH_PACKS || {};
function loadPack(lang) {
  if (!lang || window.AH_PACKS[lang]) return;
  try {
    fetch("i18n/" + encodeURIComponent(lang) + ".json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d || typeof d !== "object") return;
        window.AH_PACKS[lang] = d;
        if (lang === state.lang) render();
      })
      .catch(() => {});
  } catch (e) { /* offline or blocked: the inline object answers, which is the floor */ }
}
const t = (k) => {
  const pack = window.AH_PACKS[state.lang];
  if (pack && typeof pack[k] === "string" && pack[k]) return pack[k];
  return (window.I18N[state.lang] || window.I18N.ar)[k] || k;
};
/* EVERY COUNT IN THE APP GOES THROUGH THESE TWO, so a number cannot be put beside a noun that does not agree with it -
   which is how «0 من 70 دروس» got onto the live screen. `cnt` is the number and its noun; `unit` is the noun alone,
   for a label that already shows the number beside it. */
const cnt = (n, noun) => window.AH_NUM.count(n, noun, state.lang);
const unit = (n, noun) => window.AH_NUM.form(n, noun, state.lang);
/* Latin runs inside Arabic text get isolated so punctuation does not jump */
const LATIN = /([A-Za-z][A-Za-z0-9'\u2019.,:;!?()\[\]\-\/+&%$#@=_~]*(?:[ \t]+[A-Za-z0-9'\u2019.,:;!?()\[\]\-\/+&%$#@=_~]+)*)/g;
/* COPY THE EXACT BYTES. His words, 2026-12-23: «لما ادوس على حاجة اقدر انسخ اي كود». Every code block on every screen
   carries a copy control, and it copies the block's own text rather than what the DOM renders: a lesson example is a
   column of lines, so innerText loses the indentation and mangles a line that mixes an Arabic comment with Latin code.
   The raw string travels in the button's data-cp attribute, JSON-escaped, so what lands on the clipboard is what the
   lesson author wrote. Phone first: the WebView's clipboard goes through the bridge when the shell provides it. */
async function copyText(text) {
  try {
    if (window.AlHayatNative && typeof window.AlHayatNative.copy === "function") {
      const ok = window.AlHayatNative.copy(String(text));
      if (ok !== false) return true;
    }
  } catch (e) {}
  try { await navigator.clipboard.writeText(String(text)); return true; } catch (e) {}
  try {
    const ta = document.createElement("textarea");
    ta.value = String(text);
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.top = "-1000px"; ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select(); ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand("copy");
    ta.remove();
    return !!ok;
  } catch (e) { return false; }
}

/* One listener for every copy control on every screen, attached once. A handler added inside a render fires
   as many times as the view has been drawn, so the second tap would copy twice and answer twice. */
document.addEventListener("click", async (ev) => {
  const btn = ev.target && ev.target.closest ? ev.target.closest(".cp") : null;
  if (!btn) return;
  ev.preventDefault();
  let text = "";
  try { text = JSON.parse(btn.dataset.cp || '""'); } catch (e) { text = ""; }
  const ok = text ? await copyText(text) : false;
  btn.classList.toggle("ok", ok);
  btn.classList.toggle("bad", !ok);
  const said = btn.textContent;
  btn.textContent = t(ok ? "copied" : "copy_failed");
  setTimeout(() => { btn.textContent = said; btn.classList.remove("ok", "bad"); }, 1600);
});

/* EVERY RUN THIS WRAPS IS ESCAPED FIRST, BECAUSE WHAT IT RETURNS IS MARKUP. bidi() puts a <bdi dir="ltr"> around
   each Latin run and the screens that use it render the result as markup; it used to pass its input through
   untouched, so the two heroes that escaped the result printed the tag itself as text - «الدرس الجاي ·
   <bdi dir="ltr">English</bdi>» on the phone and on the computer (27 Dec). Escaping here makes the output safe
   markup by construction, whatever a subject or lesson is called, and the heroes now render it as markup rather
   than escaping it a second time. escH is declared further down; this body runs at render time, after it. */
const bidi = (x) => escH(String(x == null ? "" : x)).replace(LATIN, '<bdi dir="ltr">$1</bdi>');
const tt = (o) => bidi((o && (o[state.lang] || o.ar || o.en)) || "");
const tdir = (x) => /[\u0600-\u06FF]/.test(String(x == null ? "" : x)) ? (state.lang === "ar" ? "rtl" : "ltr") : "auto";

/* The rotation walks this order, one curated hue after the next, and turns back
   at each end. Only hue and the lightness needed to hold its brightness move;
   saturation is fixed, so the accent keeps the same contrast at every point. */
/* SIXTEEN IN THE PICKER, TWELVE IN THE ROTATION.
   His approval on 2026-12-22 was sixteen colour sets, all of them in the live cycle and every one selectable in the
   picker, none locked. On 2026-12-23 the rotation was set to twelve distinct colours at 4.5 seconds each, because he
   said they did not change fast enough and that similar colours should follow one another gradually.
   On 2026-12-25 this array was cut to three (violet, blue, cyan) for the fleet's accent, and on 2026-12-26 he asked
   for them back: «ورجع كل الالوان وكل الحاجات اللي حذفتها من البرنامج». So the picker draws COLOURS - the sixteen of
   1.5.147 (commit 965b8486) - and the rotation walks CYCLE, the twelve of 1.5.150 (commit 4599277d), in that order.
   Nothing was deleted from the source: the cut replaced the array, and both lists are recovered from those commits
   rather than re-invented. PALETTE keeps its old meaning - the rotation's own list - so at(), LAB, tick(), the dwell
   and the easing are untouched. */
const COLOURS = [
  { id: "mint",   h: 165, s: 65, l: 70.0, ar: "نعناع",  en: "Mint" },
  { id: "green",  h: 142, s: 58, l: 68.0, ar: "أخضر",   en: "Green" },
  { id: "teal",   h: 190, s: 65, l: 70.0, ar: "تركواز", en: "Teal" },
  { id: "sky",    h: 214, s: 65, l: 76.5, ar: "سماوي",  en: "Sky" },
  { id: "steel",  h: 210, s: 9,  l: 74.0, ar: "رصاصي",  en: "Gunmetal" },
  { id: "purple", h: 285, s: 58, l: 78.0, ar: "موف",    en: "Purple" },
  { id: "olive",  h: 78,  s: 45, l: 62.0, ar: "زيتوني", en: "Olive" },
  { id: "indigo", h: 244, s: 55, l: 70.0, ar: "نيلي",   en: "Indigo" },
  { id: "aqua",   h: 186, s: 62, l: 66.0, ar: "فيروزي", en: "Aqua" },
  { id: "violet", h: 285, s: 52, l: 74.0, ar: "بنفسجي", en: "Violet" },
  { id: "brick",  h: 12,  s: 58, l: 60.0, ar: "طوبي",   en: "Brick" },
  { id: "forest", h: 118, s: 52, l: 64.0, ar: "غابة",   en: "Forest" },
  { id: "neon",   h: 330, s: 78, l: 66.0, ar: "نيون",   en: "Neon" },
  { id: "coral",  h: 18,  s: 72, l: 64.0, ar: "مرجاني", en: "Coral" },
  { id: "gold",   h: 42,  s: 70, l: 60.0, ar: "ذهبي",   en: "Gold" },
  { id: "navy",   h: 222, s: 62, l: 62.0, ar: "أزرق",   en: "Navy" },
];
/* the rotation's order, the one he approved on 2026-12-23: every step at least 57 degrees, so a colour can be named
   before the next one arrives */
const CYCLE = ["mint", "navy", "brick", "forest", "sky", "gold", "indigo", "coral", "olive", "neon", "teal", "violet"];
const PALETTE = CYCLE.map((id) => COLOURS.find((c) => c.id === id));
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const shortDelta = (from, to) => ((to - from) % 360 + 540) % 360 - 180;

/* THE CROSSING IS A MIX, NOT A SWAP. «الالوان تكون ميكس مع نفسها لو بين لون ولون عشان متبانش أن الالوان بتتغير
   فجأة» - his words on 2026-12-25. Walking hue and saturation as numbers in HSL does not produce a mix: between two
   saturated colours the midpoint is a duller, darker colour that belongs to neither, and the eye reads the moment it
   arrives as a change rather than a slide. So the palette is converted to OKLab - a space where equal steps look equal -
   the two entries are mixed there, and the result is converted back. Every intermediate frame is a real blend of the
   two colours it sits between, which is the thing he asked for in the words he used.
   Measured 2026-12-25 with tools/colour-sample.mjs: 40 samples across one crossing, the largest step between two
   neighbouring samples is under a third of the smallest palette step. */
const srgbToLinear = (u) => (u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4));
const linearToSrgb = (u) => (u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(u, 1 / 2.4) - 0.055);
function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}
function rgbToHsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  const l = (mx + mn) / 2;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return { h, s: s * 100, l: l * 100 };
}
function rgbToOklab(r, g, b) {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
          1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
          0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
function oklabToRgb(L, A, B2) {
  const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B2, 3);
  const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B2, 3);
  const s = Math.pow(L - 0.0894841775 * A - 1.2914855480 * B2, 3);
  const R = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const G = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const B3 = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  return [linearToSrgb(Math.max(0, Math.min(1, R))), linearToSrgb(Math.max(0, Math.min(1, G))), linearToSrgb(Math.max(0, Math.min(1, B3)))];
}
const labOf = (c) => { const [r, g, b] = hslToRgb(c.h, c.s, c.l); return rgbToOklab(r, g, b); };
const LAB = PALETTE.map(labOf);
/* hue + lightness at a fractional position along the palette, mixed in OKLab */
function at(pos) {
  const n = PALETTE.length;
  const p = Math.max(0, Math.min(pos, n - 1));
  const i = Math.min(Math.floor(p), n - 2);
  const f = p - i;
  const a = LAB[i], b = LAB[i + 1];
  const L = a[0] + (b[0] - a[0]) * f, A = a[1] + (b[1] - a[1]) * f, B2 = a[2] + (b[2] - a[2]) * f;
  const [r, g, bb] = oklabToRgb(L, A, B2);
  const hsl = rgbToHsl(r, g, bb);
  return { h: hsl.h, s: hsl.s, l: hsl.l };
}
/* THE STORED ACCENT RECORD IS THE POSITION. He set the rule on 2026-12-20: the cycling accent resumes where
   it stopped - the next open starts from the colour it closed on and continues the rotation, never from the
   first colour. A position kept only in memory starts at zero on every load, so the record now carries the
   hex of the colour on screen and is written on every change; a record without a position (an older one, or
   one whose position never landed) resumes at the palette entry its hex names. */
const hsl2hex = (h, s, l) => {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const t = (x) => Math.round(255 * f(x)).toString(16).padStart(2, "0");
  return "#" + t(0) + t(8) + t(4);
};
const hexOf = (c) => hsl2hex(c.h, c.s, c.l);
const posOfHex = (hex) => {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  let best = 0, bd = Infinity;
  COLOURS.forEach((p, i) => {
    const c = hsl2hex(p.h, p.s, p.l);
    const d = Math.abs(parseInt(c.slice(1, 3), 16) - r) + Math.abs(parseInt(c.slice(3, 5), 16) - g) + Math.abs(parseInt(c.slice(5, 7), 16) - b);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
};
let pos = Number.isFinite(state.colour.pos) ? state.colour.pos
  : (state.colour.hex ? posOfHex(state.colour.hex) : 0);   // where the rotation is
let dir = state.colour.dir || 1;                  // it walks the hues and turns back
let cur = at(pos);                                // what is on screen
let anim = null;                                  // manual transition
let last = performance.now();
const root = document.documentElement;
/* the ground stays in the design's own teal-to-violet band; the accent carries the rotation */
const GROUND = 215, GROUND_PULL = 0.12;   // the ground barely follows the accent: no frame should look like another screen
/* NINE SECONDS A COLOUR IS THE RULE, NOT FORTY-FIVE SECONDS A PASS. With six entries the two were the same
   number; with sixteen a fixed pass would walk the new sets in three seconds each, which is the flicker he
   ruled out ("يتغير بالتدريج، لون لون"). So the pass is derived from the dwell: the rate is unchanged, the
   pass is longer, and a colour still arrives gradually and leaves gradually. */
/* NINE SECONDS A COLOUR, BECAUSE THAT IS WHAT HE ASKED FOR AND WE HAD MOVED IT THE OTHER WAY. 4599277d1 on
   23 December took this from 9000 to 4500 to make ten seconds show a change; on 30 December he said the colour
   change is too fast and should be very slow again, so the pace goes back and the palette fix that commit also
   made stays. The stored `seg: 30000` in state.colour is not read anywhere - it is a leftover of the first
   draft and the pace has only ever been this constant. */
/* THIRTY MINUTES A STEP. «بطيئة جدا وغير ملحوظة» (1 Jan 2027): a cycle a person notices is the defect,
   not a feature. Twelve colours at 9 s a step moved the hue up to 28 degrees a second mid-palette, and
   measured on the live page that was 175 degrees of hue in twenty seconds - which is what he kept seeing.
   At 1800000 the peak is 0.14 degrees a second and a twenty-second look moves about two degrees, under
   the palette's own step. 600000 (ten minutes a step, 0.42 degrees a second) was the next dial up and was
   rejected as still noticeable; it is written here so the next person knows the dial exists and why it
   was not used. The palette, the blending, the picker and the look are untouched. */
const DWELL_MS = 1800000;
const PASS_MS = DWELL_MS * (PALETTE.length - 1);
const N_STEPS = PALETTE.length - 1;
/* speed eases to a stop at each end and is fastest in the middle, so the turn is never a jerk */
function speedFactor(pos) {
  const u = Math.max(0, Math.min(1, pos / N_STEPS));
  return 0.35 + 0.65 * Math.sin(Math.PI * u);
}
/* These four variables are used across the whole sheet, so writing them restyles the document. paint()
   used to run on every animation frame: measured 2026-12-20 on the room screen, 390x844, 4x CPU
   throttle, 5 s window - 165 style recalcs, 2803 ms in recalc, main thread 4657/5000 = 93%. At 1 Hz
   the same window is 118 recalcs, 226 ms, 19%. A pass of the six colours takes 45 s, so one step a
   second is invisible. */
/* THE ACCENT IS PAINTED WHILE IT MOVES. It used to be written once a second, which is a step of up to 2.5 degrees of
   hue arriving in one frame - small, but a step, and it is the shape he called sudden. Ten times a second with a floor
   of a tenth of a degree keeps the writes cheap and the crossing continuous: no frame carries a jump. */
let lastPaintAt = 0, lastPaintH = -999;
function paint(c) {
  const now = performance.now();
  if (now - lastPaintAt < 100) return;
  if (Math.abs(c.h - lastPaintH) < 0.1 && now - lastPaintAt < 400) return;
  lastPaintAt = now; lastPaintH = c.h;
  root.style.setProperty("--h", c.h.toFixed(2));
  root.style.setProperty("--s", c.s.toFixed(1) + "%");
  root.style.setProperty("--l", c.l.toFixed(2) + "%");
  root.style.setProperty("--bh", (GROUND + GROUND_PULL * shortDelta(GROUND, c.h)).toFixed(2));
  /* the record is written with the colour that is on screen, not with an index that will start at zero next
     time: the hex is the position, so a reopen resumes at this colour and carries on from it */
  state.colour.pos = pos; state.colour.dir = dir; state.colour.hex = hexOf(c);
  try { LS.set("ah.colour", state.colour); } catch (e) {}
  /* THE CHAT TAKES THE COLOUR THE APP IS ON. It runs in an iframe, so it inherits nothing from this document:
     the accent has to be handed to it. Posted from here because paint() is the one place the colour changes,
     at the same 1 Hz the sheet is restyled, so the two surfaces cannot be a step apart - and the chat recolours
     without a reload, which is the point. */
  const office = document.getElementById("office");
  if (office && office.contentWindow) {
    try {
      office.contentWindow.postMessage({ type: "ah-accent", h: c.h, s: c.s, l: c.l, hex: hexOf(c), theme: resolvedTheme() }, location.origin);
    } catch (e) {}
  }
}

function tick(now) {
  const dt = Math.min(now - last, 100); last = now;
  if (anim) {
    const k = Math.min((now - anim.start) / anim.dur, 1), e = easeInOut(k);
    cur = { h: (anim.fromH + shortDelta(anim.fromH, anim.toH) * e + 360) % 360,
            s: anim.fromS + (anim.toS - anim.fromS) * e,
            l: anim.fromL + (anim.toL - anim.fromL) * e };
    if (k >= 1) {
      const end = anim.pos; anim = null;
      pos = end; state.colour.pos = pos; state.colour.dir = dir; LS.set("ah.colour", state.colour);
    }
  } else if (state.colour.mode === "cycle") {
    const base = N_STEPS / PASS_MS;                       // palette steps per millisecond
    pos += dir * base * speedFactor(pos) * dt;
    if (pos >= PALETTE.length - 1) { pos = PALETTE.length - 1; dir = -1; }
    if (pos <= 0) { pos = 0; dir = 1; }
    cur = at(pos);
    state.colour.pos = pos; state.colour.dir = dir;
  }
  paint(cur);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

/* WHICH COLOUR IS ON, NOT WHICH WAS LAST PICKED. The chooser used to mark only a manual pick, so while the
   rotation was running nothing in the list looked selected - he read that as the colours being off. The list
   now marks the entry the rotation is nearest, so it moves with the app and always has one lit. */
function curIdx() {
  let best = 0, bd = Infinity;
  COLOURS.forEach((p, i) => {
    const d = Math.abs(shortDelta(p.h, cur.h));
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

function setColour(id) {
  const idx = COLOURS.findIndex((x) => x.id === id);
  if (idx < 0) return;
  const target = COLOURS[idx];
  anim = { fromH: cur.h, toH: target.h, fromS: cur.s, toS: target.s, fromL: cur.l, toL: target.l, start: performance.now(), dur: 700, pos: idx };
  state.colour.pick = id;
  /* PICKING IS A CHOICE AND THE ROTATION IS THE APP MOVING BY ITSELF - so a pick stops the rotation, the switch
     above it goes off where he can see it, and the line beside the switch says why. Before this, a pick jumped
     the colour and the rotation carried on from there, so his choice was overridden in seconds and nothing on
     the screen had said it would be. */
  state.colour.mode = "fixed";
  /* a colour outside the twelve still has to leave the rotation somewhere sensible when it is switched back on */
  const cyc = PALETTE.findIndex((x) => x.id === id);
  state.colour.pos = cyc >= 0 ? cyc : pos;
  dir = cyc >= PALETTE.length - 1 ? -1 : 1;
  state.colour.dir = dir;
  LS.set("ah.colour", state.colour);
  if (state.route === "settings") render();
}
function setCycle(on) {
  state.colour.mode = on ? "cycle" : "fixed";
  if (!on) state.colour.pos = pos;
  LS.set("ah.colour", state.colour);
  if (state.route === "settings") render();
}

/* ---------- progress ---------- */
const lessonList = () => window.CONTENT.subjects.flatMap((s) => s.units.flatMap((u) => u.lessons.map((l) => ({ ...l, subject: s.id }))));
const getLesson = (id) => lessonList().find((l) => l.id === id);
function lessonDone(l) {
  const p = state.progress[l.id];
  if (!p) return 0;
  const ok = l.ex.filter((_, i) => p.ex && p.ex[i]).length;
  return l.ex.length ? ok / l.ex.length : 0;
}
function subjectStats(subj) {
  const ls = subj.units.flatMap((u) => u.lessons);
  const done = ls.filter((l) => lessonDone(l) === 1).length;
  return { total: ls.length, done, pct: ls.length ? Math.round((done / ls.length) * 100) : 0,
           next: ls.find((l) => lessonDone(l) < 1) || ls[ls.length - 1] };
}
function subjLessons(s) { return s.units.flatMap((u) => u.lessons); }
function subjDetail(s) {
  const ls = subjLessons(s);
  const done = ls.filter((l) => lessonDone(l) === 1).length;
  const exTotal = ls.reduce((a, l) => a + l.ex.length, 0);
  const exDone = ls.reduce((a, l) => a + Object.keys((state.progress[l.id] || {}).ex || {}).length, 0);
  const next = ls.find((l) => lessonDone(l) < 1) || null;
  const lastRef = state.recent.find((r) => ls.some((l) => l.id === r.id));
  const last = lastRef ? ls.find((l) => l.id === lastRef.id) : null;
  const minsLeft = ls.filter((l) => lessonDone(l) < 1).reduce((a, l) => a + l.mins, 0);
  const opened = ls.filter((l) => state.progress[l.id]).length;
  return { total: ls.length, done, exTotal, exDone, next, last, minsLeft, opened,
           pct: ls.length ? Math.round((done / ls.length) * 100) : 0 };
}
function overall() {
  const d = window.CONTENT.subjects.map(subjDetail);
  return {
    total: d.reduce((a, x) => a + x.total, 0),
    done: d.reduce((a, x) => a + x.done, 0),
    exTotal: d.reduce((a, x) => a + x.exTotal, 0),
    exDone: d.reduce((a, x) => a + x.exDone, 0),
    minsLeft: d.reduce((a, x) => a + x.minsLeft, 0)
  };
}
/* what "continue" means: the lesson he opened last, else the first one he has not finished */
function resumeTarget() {
  for (const r of state.recent) {
    const l = getLesson(r.id);
    if (l) return { lesson: l, subject: window.CONTENT.subjects.find((s) => s.id === l.subject) };
  }
  for (const s of window.CONTENT.subjects) {
    const l = subjLessons(s).find((x) => lessonDone(x) < 1);
    if (l) return { lesson: l, subject: s };
  }
  return null;
}
function lessonLine(l) {
  const p = state.progress[l.id] || { ex: {} };
  const got = Object.keys(p.ex || {}).length;
  return `${got} ${t("of")} ${cnt(l.ex.length, "exercise")}`;
}
function statStrip() {
  const o = overall();
  return `<div class="stats">
    <div class="st"><b>${o.done}<span>/${o.total}</span></b><small>${t("stat_lessons")}</small></div>
    <div class="st"><b>${o.exDone}<span>/${o.exTotal}</span></b><small>${t("ex_solved")}</small></div>
    <div class="st"><b>${o.minsLeft}</b><small>${t("mins_left")}</small></div>
  </div>`;
}
function markAnswer(lessonId, i) {
  const p = state.progress[lessonId] || { ex: {} };
  p.ex = p.ex || {}; p.ex[i] = true;
  const l = getLesson(lessonId);
  p.done = l.ex.every((_, k) => p.ex[k]);
  state.progress[lessonId] = p;
  LS.set("ah.progress", state.progress);
  pushProgress();
}

/* The programs' own icons: Microsoft's Office artwork, fetched from Wikimedia Commons
   (see ICONS.md for the source of each file). English gets a globe of our own drawn at
   the same weight, since there is no vendor icon for a language. */
const PROGRAM = {
  word:       { file: "icons/word.svg" },
  excel:      { file: "icons/excel.svg" },
  powerpoint: { file: "icons/powerpoint.svg" },
  access:     { file: "icons/access.svg" },
  outlook:    { file: "icons/outlook.svg" },
  notes:      { file: "icons/notes.svg" },
  english:    { file: "icons/english.svg" }
};
function appIcon(id, size) {
  const s = size || 30;
  if (PROGRAM[id]) {
    return `<img class="pico" src="${PROGRAM[id].file}" width="${s}" height="${s}" alt="" draggable="false">`;
  }
  if (id === "english") {
    return `<span class="pico globe" style="width:${s}px;height:${s}px;border-radius:${Math.round(s * 0.24)}px">
      <svg viewBox="0 0 24 24" width="${Math.round(s * 0.62)}" height="${Math.round(s * 0.62)}" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round">
        <circle cx="12" cy="12" r="8.2"/><path d="M3.8 12h16.4"/><path d="M12 3.8c2.6 2.4 2.6 13.6 0 16.4M12 3.8c-2.6 2.4-2.6 13.6 0 16.4"/>
      </svg></span>`;
  }
  return "";
}
window.APPICON = appIcon;

/* ---------- icons ---------- */
const I = {
  tools: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0 5 5L21 21l-3 .5-9.6-9.6a4 4 0 0 1-5-5L6 4l3.5 3.5 2-2L8 2l3.7-1.2a4 4 0 0 1 3 5.5z"/></svg>',
  room: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 20V9.5L12 4l9 5.5V20"/><path d="M9 20v-6h6v6"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M8 7h7M8 11h7"/></svg>',
  /* and the progress icon was an axis with three bars hanging off it, which at 19px read as the letters لا; it is
     four bars on a baseline now, which is what a progress chart looks like without any letters in it */
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 19v-5M9.7 19V9.5M14.3 19v-7M19 19V5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M14 6l-6 6 6 6"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M10 6l6 6-6 6"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg>',
  /* the code icon was two angle brackets on their own, which read as the literal characters ‹ › in the nav; it is a
     terminal window with a prompt and a cursor now, which reads as a program at 19px */
  code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M7.5 9.5l2.6 2.6-2.6 2.6"/><path d="M13 15h3.6"/></svg>',
  send: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M3 11.5 21 3l-6.5 18-3.2-7.3z"/></svg>'
};
/* The two chevrons, named by what they mean rather than by where they point, because where they point
depends on the interface's direction. A chevron is a direction glyph: in Arabic the reading order runs
right to left, so "back" leaves to the RIGHT and "go in" leads to the LEFT. The old single helper
returned the left chevron for Arabic and the right one for English for BOTH jobs, which is exactly
backwards in each language: the back button pointed forwards and every row's "go in" arrow pointed out
of the row. */
const fwdArrow = () => (state.lang === "ar" ? I.back : I.chev);   // into the row, with the reading order
const backArrow = () => (state.lang === "ar" ? I.chev : I.back);  // out of the screen, against it

/* ---------- shell ---------- */
function clock() {
  const d = new Date();
  let h = d.getHours() % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, "0");
  document.getElementById("clock").textContent = `${h}:${m}`;
}
/* The battery, from the device through the shell. If the shell cannot answer, nothing is drawn: an
   icon that is always 76% full is not a reading, it is a decoration that looks like one. */
/* PERMISSIONS ARE ASKED WHEN A FEATURE NEEDS ONE, AND NEVER BEFORE THERE IS SOMETHING TO PRESS. His rule, and he
   said it twice: nothing is requested at first open. Until 1.5.289 this function asked for the microphone and the
   camera the moment the app started, through the OS prompt on Android and getUserMedia in the browser, gated only by
   a flag in storage - a dialog with nothing behind it, on a screen where the person had not asked for anything. The
   per-action asks already existed and are the whole of it now: CallScreen asks for the microphone when a call starts,
   the WebView answers a capture request when the page actually wants one, and the system picker is the permission for
   files and screen recording. The manifest still declares what the app may use; declaring is not asking. */
function battery() {
  const el = document.getElementById("bat");
  const fill = document.getElementById("batFill");
  if (!el || !fill) return;
  const nat = nativeUpd();
  let pct = -1;
  try { pct = nat && typeof nat.batteryPct === "function" ? Number(nat.batteryPct()) : -1; } catch { pct = -1; }
  /* a battery drawn at 2% is a white box with a dot in it, which reads as broken rather than as empty: at or
     below 1% the device is off, and an icon is only drawn when there is a level to draw */
  if (!(pct > 1)) { el.hidden = true; return; }
  el.hidden = false;
  fill.style.width = Math.max(2, Math.min(100, pct)) + "%";
}
/* THE SCROLL AREA ENDS ABOVE THE BAR, MEASURED RATHER THAN GUESSED. He sent a video of the settings screen with
   its swatch row under the floating bar. A fixed padding is a guess about a bar whose height depends on the
   device, the safe area and whether the app is running inside the Android wrapper - so the bar's own height is
   read after it draws and published as --navh, and the scroll area's bottom inset is that height plus the
   section gap plus the device's safe area. One rule, every screen, including the ones that do not scroll. */
function measureNav() {
  const el = document.getElementById("nav");
  if (!el) return;
  const h = Math.round(el.getBoundingClientRect().height);
  if (h > 0) document.documentElement.style.setProperty("--navh", h + "px");
}
/* ---------- المكتبة: the shelf, a book, a chapter ---------- */
let libArg = null;
async function mountBooks(arg) {
  libArg = arg || null;
  const root = document.getElementById("libRoot");
  if (!root || !window.LIB) return;
  try {
    let html;
    if (!libArg) html = await window.LIB.viewShelf();
    else if (libArg.indexOf("/") < 0) html = await window.LIB.viewBook(libArg);
    else { const [b, n] = libArg.split("/"); html = await window.LIB.viewChapter(b, n); }
    root.innerHTML = html;
    const q = document.getElementById("libQ");
    if (q) {
      q.oninput = async () => {
        const box = document.getElementById("libQr");
        if (box) box.innerHTML = await window.LIB.search(q.value);
      };
      q.onkeydown = (e) => { if (e.key === "Escape") { q.value = ""; const b = document.getElementById("libQr"); if (b) b.innerHTML = ""; } };
    }
    /* the book's own material picker: the choice is stored, then the page is drawn again so the material the
       reader applies is the one just chosen. Re-rendering the same route is the whole of it - no state to
       keep in step, because the pick IS the state. */
    root.querySelectorAll("[data-pick]").forEach((el) => {
      el.onclick = () => {
        const box = el.closest(".matpick");
        if (box) window.LIB.setPick(box.dataset.for, el.dataset.pick);
        mountBooks(libArg);
      };
    });
    root.querySelectorAll("[data-lib]").forEach((el) => {
      el.onclick = () => {
        const k = el.dataset.lib;
        if (k === "shelf") go("books");
        else if (k === "book") go("books/" + el.dataset.book);
        else if (k === "ch") go("books/" + el.dataset.book + "/" + el.dataset.ch);
      };
    });
  } catch (e) {
    root.innerHTML = '<div class="empty">المكتبة مش محمّلة</div>';
    console.error("library:", e);
  }
}

function nav() {
  /* THE BAR CARRIES WHAT IS A DIFFERENT KIND OF WORK, AND NOTHING ELSE. The owner, 1 January 2027, twice in one
     breath: «تقدمي في المواد والأدوات في الكود» and then «غير كدا لا» - progress belongs inside the subject and the
     tools belong inside the code, and nothing else is to be added. Progress and the tools are not a different kind
     of work from the subject and the code; they belong to them, so they are reached from inside those screens and
     not from here. This bar said five places before tonight and carried seven; it says five again, and the five are
     the ones that are their own kind of work: the room, the subjects, the code, the library and the settings. */
  const items = [
    ["room", I.room, "nav_room"],
    ["subjects", I.book, "nav_subjects"],
    ["code", I.code, "nav_code"],
    ["books", I.book, "nav_books"],
    ["settings", I.gear, "nav_settings"]
  ];
  /* A SCREEN LIGHTS THE SECTION IT BELONGS TO, NOT ITS OWN NAME. Progress is reached from a subject and a tool from
     the code screen, so with those two gone from the bar a person inside them would see nothing lit at all - which
     reads as a screen that belongs nowhere. Measured 1 January 2027: the subject's progress lit الغرفة because
     "progress" matched no section. */
  /* THE TEST IS ON THE ROUTE THAT IS ACTUALLY SET, WHICH CARRIES AN ID. go() sets state.route to the whole route -
     "progress/<subject>" - and the comparison here used to be `state.route === "progress"`, which never matched.
     So a subject's progress lit nothing on the served build (measured 2 January 2027 at 360x640: #/progress/powerpoint,
     no bar item carries .on) and lit الغرفة on the installed package. A route is a section plus an id; the section is
     what the bar names. */
  const section = state.route.split("/")[0];
  const active = section === "classroom" || section === "lesson" || section === "subject" || section === "progress" ? "subjects"
    : section === "tools" || section === "tool" ? "code"
    : section;
  /* THE MARK IS NOT A DESTINATION, SO IT IS NOT IN THE DESTINATION BAR. He said it twice, the second time with
     «وقولتلك»: the bottom bar carries the five places a student can go, and the app's own mark was a sixth thing sitting
     at the end of that row that pressed nothing. The mark already sits at the top of every screen; a logo in a nav row
     teaches a student that pressing it does something. It comes off. */
  document.getElementById("nav").innerHTML = ""
    + items.map(([r, ic, k]) =>
    `<button data-nav="${r}" class="${active === r ? "on" : ""}">${ic}<span>${t(k)}</span></button>`).join("");
}

/* ---------- his picture: the account owns it, the device keeps the fast copy ---------- */
function adoptPic(data, at) {
  if (!data || typeof data !== "string") return;
  if ((Number(at) || 0) < (Number(state.picAt) || 0)) return;   // the server wins on conflict
  state.pic = data; state.picAt = Number(at) || Date.now();
  LS.set("ah.pic", state.pic); LS.set("ah.picAt", state.picAt);
}
function setPic(data) {
  state.pic = data; state.picAt = Date.now(); state.picMsg = "";
  LS.set("ah.pic", data); LS.set("ah.picAt", state.picAt);
  const token = LS.get("ah.token", null);
  if (token) fetch(ROOM + "/pic", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ token, pic: { data, at: state.picAt } }) }).catch(() => {});
  render();
}
/* a phone photo must not become a 6 MB avatar: square crop, 144 px, JPEG */
function shrinkToSquare(src, size) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const w = src.width || src.videoWidth, h = src.height || src.videoHeight;
  const s = Math.min(w, h);
  g.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL("image/jpeg", 0.72);
}
async function picFromFile(file) {
  state.picMsg = ""; state.camBusy = true; render();
  try {
    const bmp = await createImageBitmap(file);
    setPic(shrinkToSquare(bmp, 144));
  } catch { state.picMsg = t("pic_photos_fail"); }
  state.camBusy = false; render();
}
async function openCamera() {
  state.picMsg = "";
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    state.picMsg = t("pic_cam_fail"); state.picMsgCode = "pic_cam_fail"; return render();
  }
  state.camBusy = true; render();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 } }, audio: false });
    state.cam = stream; state.camBusy = false; render();
    /* THE CAMERA OPENED, SAID WHERE A GATE CAN READ IT. A preview is a look; this line is the fact that a stream came
       back from the device, which is what the tap was for. */
    try { console.log("AlHayatCam: preview open tracks=" + stream.getVideoTracks().length); } catch (e) {}
  } catch (e) {
    state.cam = null; state.camBusy = false;
    const denied = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
    /* ASK AGAIN FROM INSIDE, AND ONLY THEN POINT AT SETTINGS. Android allows a second request after a first
       refusal, so the first refusal gets another ask rather than an instruction; the settings line appears
       only once the phone has refused twice and will not ask again - and then it carries a button that opens
       the app's own settings page instead of telling him to go hunting for it. */
    if (denied && !state.camRetried) {
      state.camRetried = true;
      state.picMsg = t("pic_cam_denied");
      state.picMsgCode = "pic_cam_denied";
      render();
      setTimeout(() => { openCamera(); }, 250);
      return;
    }
    state.picMsg = denied ? t("pic_cam_blocked") : t("pic_cam_fail");
    state.picMsgCode = denied ? "pic_cam_blocked" : "pic_cam_fail";
    render();
  }
}
function shootPhoto() {
  const v = document.getElementById("camVid");
  if (!v) return;
  try { setPic(shrinkToSquare(v, 144)); } catch { state.picMsg = t("pic_cam_fail"); state.picMsgCode = "pic_cam_fail"; }
  closeCamera();
}
function closeCamera() {
  if (state.cam) { try { state.cam.getTracks().forEach((x) => x.stop()); } catch {} }
  state.cam = null; render();
}
/* avatars drawn in the app's own language: mint geometry on the room's deep navy */
const AVATARS = (() => {
  const bg = "#16263A";
  const wrap = (inner) => "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#D7F5E8"/><stop offset=".55" stop-color="#8FE6C6"/>' +
    '<stop offset="1" stop-color="#3FB9A0"/></linearGradient></defs>' +
    '<circle cx="48" cy="48" r="48" fill="' + bg + '"/>' +
    '<circle cx="48" cy="48" r="45" fill="none" stroke="#2B4055" stroke-width="2"/>' + inner + '</svg>');
  return [
    wrap('<path d="M63 27a22 22 0 1 0 0 42 26 26 0 0 1 0-42z" fill="url(#g)"/>'),
    wrap('<g fill="url(#g)"><rect x="25" y="53" width="10" height="19" rx="4"/><rect x="43" y="41" width="10" height="31" rx="4"/><rect x="61" y="29" width="10" height="43" rx="4"/></g>'),
    wrap('<path d="M24 37c8-6 16-6 24 0v29c-8-6-16-6-24 0z" fill="url(#g)"/>' +
         '<path d="M72 37c-8-6-16-6-24 0v29c8-6 16-6 24 0z" fill="url(#g)" opacity=".62"/>'),
    wrap('<path d="M48 21l7.4 17.6L74 39.4l-14 12.2L64.4 70 48 59.6 31.6 70 36 51.6 22 39.4l18.6-.8z" fill="url(#g)"/>'),
    wrap('<g fill="none" stroke="url(#g)" stroke-width="6" stroke-linecap="round">' +
         '<path d="M19 58c9.7-10.5 19.3-10.5 29 0s19.3 10.5 29 0"/>' +
         '<path d="M19 38c9.7-10.5 19.3-10.5 29 0s19.3 10.5 29 0" opacity=".6"/></g>'),
    wrap('<g fill="url(#g)"><rect x="24" y="24" width="20" height="20" rx="7"/>' +
         '<rect x="52" y="24" width="20" height="20" rx="7" opacity=".68"/>' +
         '<rect x="24" y="52" width="20" height="20" rx="7" opacity=".68"/>' +
         '<rect x="52" y="52" width="20" height="20" rx="7" opacity=".42"/></g>')
  ];
})();
function avatarSheet() {
  return `<div class="modal"><div class="modal-in">
    <span class="mt">${t("pic_avatars_title")}</span>
    <div class="avgrid">${AVATARS.map((a, i) => `<button class="avpick ${state.pic === a ? "on" : ""}" data-av="${i}"><img src="${a}" alt=""></button>`).join("")}</div>
    <div class="modal-row"><button class="btn-sm ghost" id="avCancel">${t("pic_cancel")}</button></div>
  </div></div>`;
}
function camSheet() {
  return `<div class="modal"><div class="modal-in">
    <span class="mt">${t("pic_camera")}</span>
    <video id="camVid" autoplay playsinline muted></video>
    <div class="modal-row"><button class="btn-sm" id="camShot">${t("pic_take")}</button>
      <button class="btn-sm ghost" id="camCancel">${t("pic_cancel")}</button></div>
  </div></div>`;
}
function picCard() {
  const nm = (LS.get("ah.name", "") || "?").trim();
  /* A ROW, WITH THE PICTURE FIRST. The avatar was at one edge and its own label at the other - a 780px gap between a
     thing and its name on a desk screen - and the three routes to changing it were spread across the full width as if
     they were three unrelated choices. They are one choice with three routes, so they sit together on one edge. */
  return `<section class="sect setlist" id="picCard">
    <div class="row picrow">
      ${avatarHTML(nm, state.pic, "lg")}
      <div class="tx"><b>${t("pic_title")}</b><small>${t("pic_hint")}</small></div>
    </div>
    <div class="picbtns">
      <button class="btn-sm ghost" id="picPhotos">${t("pic_photos")}</button>
      <button class="btn-sm ghost" id="picCamera">${t("pic_camera")}</button>
      <button class="btn-sm ghost" id="picAvatars">${t("pic_avatars")}</button>
    </div>
    <input type="file" id="picFile" accept="image/*" style="display:none">
    ${state.picMsg ? `<div class="why" style="color:var(--danger);margin-top:9px">${state.picMsg}</div>` : ""}
    ${state.picMsgCode === "pic_cam_blocked" ? `<button class="btn-sm ghost" id="picOpenSettings" style="margin-top:9px">${t("pic_open_settings")}</button>` : ""}
    ${state.camBusy ? `<div class="why" style="margin-top:9px;color:var(--txt-70)">${t("pic_working")}</div>` : ""}
  </section>`;
}

/* THE BOOK LOOK: which of the reader's materials the shelf draws with. The names come from the reader's own materials
   map (LIB.materialName), not from a list typed here, so a renamed material renames its button and a material the reader
   does not have never appears as a choice that does nothing. `auto` is the reader's own default: each book gets the look
   its catalogue entry asks for. */
function bookLookButtons() {
  const LIB = window.LIB;
  const now = LIB ? String(LIB.setting()) : "auto";
  const names = LIB ? LIB.materialName : ((m) => m);
  const opts = [["auto", "تلقائي"], ["6", names("6")], ["7", names("7")], ["8", names("8")], ["room", names("room")]];
  return opts.map(([v, label]) =>
    `<button data-booklook="${v}" class="${now === v ? "on" : ""}">${escH(label)}</button>`).join("");
}

/* the registration question, drawn with the same row and the same three routes as the settings card */
function picAskCard() {
  return `${picCard()}<div class="second one"><section class="card"><div class="row" style="border-bottom:0">
    <div class="tx"><b>${t("pic_ask_t")}</b><small>${t("pic_ask_m")}</small></div>
    <button class="btn-sm ghost" id="picSkip">${t("pic_skip")}</button></div></section></div>`;
}
function wireDoorRetry() {
  const b = document.getElementById("doorRetry");
  if (b) b.onclick = () => {
    b.disabled = true;
    ensureContent().then(() => { state.contentState = 'ready'; try { console.log('AlHayatContent: state=ready'); } catch (e) {} firstScreen(); })
                   .catch(() => { state.contentState = 'failed'; try { console.log('AlHayatContent: state=failed'); } catch (e) {} render(); });
  };
}
function wirePicAsk() {
  const b = document.getElementById("picSkip");
  if (!b) return;
  b.onclick = () => { LS.set("ah.picAsked", true); state.picAsk = false; render(); };
}
function wirePic() {
  const fileIn = document.getElementById("picFile");
  if (fileIn) {
    fileIn.onchange = () => { if (fileIn.files && fileIn.files[0]) picFromFile(fileIn.files[0]); };
    fileIn.addEventListener("cancel", () => { state.camBusy = false; render(); });   // the picker closed with nothing: no spinner left behind
  }
  const photos = document.getElementById("picPhotos");
  if (photos) photos.onclick = () => {
    state.picMsg = "";
    const f = document.getElementById("picFile");
    if (!f) { state.picMsg = t("pic_photos_fail"); return render(); }
    try { f.click(); } catch { state.picMsg = t("pic_photos_fail"); render(); }
  };
  const cam = document.getElementById("picCamera");
  if (cam) cam.onclick = openCamera;
  /* the settings button only exists after a permanent refusal, and it opens the app's own settings page */
  const pset = document.getElementById("picOpenSettings");
  if (pset) pset.onclick = () => { const n = nativeUpd(); if (n && n.openAppSettings) { try { n.openAppSettings(); return; } catch (e) {} } };
  const avs = document.getElementById("picAvatars");
  if (avs) avs.onclick = () => { state.avatars = true; state.picMsg = ""; render(); };
  const avCancel = document.getElementById("avCancel");
  if (avCancel) avCancel.onclick = () => { state.avatars = false; render(); };
  document.querySelectorAll("[data-av]").forEach((b) => b.onclick = () => {
    state.avatars = false;
    setPic(AVATARS[Number(b.dataset.av)]);
  });
  const camCancel = document.getElementById("camCancel");
  if (camCancel) camCancel.onclick = closeCamera;
  const camShot = document.getElementById("camShot");
  if (camShot) camShot.onclick = shootPhoto;
  const v = document.getElementById("camVid");
  if (v && state.cam) { v.srcObject = state.cam; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
}

/* THE NUMBERS THIS SCREEN IS DRAWN WITH, one tap from the clipboard. The old build carried this and the new one lost
   it: a student reporting "it does not work" is answered by one line he can paste, not by ten questions. Every value
   is read at the moment the line is built, so it cannot describe a build the app is no longer running. */
function diagLine() {
  const people = (state.room.people || []).length;
  const c = state.colour || {};
  return [
    /* a page served straight from the tree has no build stamp and answers 0.0.0; saying "unknown" is honest, and the
       deployed page answers its own version */
    "app=" + (APP_VERSION && APP_VERSION !== "0.0.0" ? APP_VERSION : "unknown"),
    "build=" + ((document.querySelector('meta[name="build"]') || {}).content || (state.banner && state.banner.build) || "-"),
    "device=" + DEVICE,
    "lang=" + state.lang,
    "theme=" + state.theme,
    "colour=" + (c.mode === "cycle" ? "cycle" : (c.pick || "-")),
    "room=" + (state.room.conn || "idle") + "/" + people,
    "account=" + ((LS.get("ah.name", "") || "").trim() ? "yes" : "no"),
    "token=" + (LS.get("ah.token", null) ? "yes" : "no"),
    "screen=" + innerWidth + "x" + innerHeight,
    "shell=" + (window.AlHayatNative ? "native" : "web"),
    "content=" + (window.CONTENT ? (window.CONTENT.version || "loaded") : "none"),
    "route=" + state.route
  ].join(" \u00b7 ");
}

/* THE PROFILE SHEET: the avatar, the picture's three routes, and the way out. He asked for sign-out in the profile
   slot at 23:58 on 26 Dec and for the avatar back in the same breath, so they are one sheet with one door - a slot
   whose two halves live on two screens is not a profile. */
function profileSheet() {
  const nm = (LS.get("ah.name", "") || "").trim();
  const name = nm || t("guest");
  return `<div class="modal" id="profSheet"><div class="modal-in prof-in">
    <div class="prof-h">
      ${avatarHTML(name, state.pic, "lg")}
      <div class="prof-id"><b dir="auto">${escH(name)}</b><small>${escH(t("licence"))}</small></div>
      <button class="prof-x" id="profClose" aria-label="${escA(t("pic_cancel"))}">&#10005;</button>
    </div>
    <div class="lbl">${escH(t("pic_title"))}</div>
    <div class="picbtns">
      <button class="btn-sm ghost" id="profPhotos">${t("pic_photos")}</button>
      <button class="btn-sm ghost" id="profCamera">${t("pic_camera")}</button>
      <button class="btn-sm ghost" id="profAvatars">${t("pic_avatars")}</button>
    </div>
    <input type="file" id="profFile" accept="image/*" style="display:none">
    ${state.picMsg ? `<div class="why" style="color:var(--danger)">${escH(state.picMsg)}</div>` : ""}
    ${state.picMsgCode === "pic_cam_blocked" ? `<button class="btn-sm ghost" id="profOpenSettings">${escH(t("pic_open_settings"))}</button>` : ""}
    ${state.camBusy ? `<div class="why" style="color:var(--txt-70)">${escH(t("pic_working"))}</div>` : ""}
    <div class="prof-out">
      <button class="btn-sm stop" id="profOut">${escH(t(state.signOutAsk ? "sign_out_ask" : "sign_out"))}</button>
      ${state.signOutAsk ? `<button class="btn-sm ghost" id="profCancelOut">${escH(t("pic_cancel"))}</button>` : ""}
    </div>
  </div></div>`;
}
function wireProfile() {
  const c = document.getElementById("profClose");
  if (c) c.onclick = () => { state.profile = false; state.signOutAsk = false; state.avatars = false; state.picMsg = ""; closeCamera(); };
  const ph = document.getElementById("profPhotos");
  if (ph) ph.onclick = () => {
    state.picMsg = "";
    const f = document.getElementById("profFile");
    if (!f) { state.picMsg = t("pic_photos_fail"); return render(); }
    try { f.click(); } catch { state.picMsg = t("pic_photos_fail"); render(); }
  };
  const pf = document.getElementById("profFile");
  if (pf) pf.onchange = () => { if (pf.files && pf.files[0]) picFromFile(pf.files[0]); };
  const pc = document.getElementById("profCamera");
  if (pc) pc.onclick = openCamera;
  const pv = document.getElementById("profAvatars");
  if (pv) pv.onclick = () => { state.avatars = true; state.picMsg = ""; render(); };
  const ps = document.getElementById("profOpenSettings");
  if (ps) ps.onclick = () => { const n = nativeUpd(); if (n && n.openAppSettings) { try { n.openAppSettings(); return; } catch (e) {} } };
  const out = document.getElementById("profOut");
  if (out) out.onclick = () => {
    if (!state.signOutAsk) { state.signOutAsk = true; return render(); }
    signOut();
  };
  const cancel = document.getElementById("profCancelOut");
  if (cancel) cancel.onclick = () => { state.signOutAsk = false; render(); };
}
/* THE SLOT ITSELF IS THE AVATAR. Not a word beside an avatar, not a menu item: his picture when he has one and his
   initials in his name's colour when he has not, in the header of every screen, opening the one sheet. */
function mountProfile(root) {
  if (state.route === "welcome" || !root) return;
  /* THE SLOT IS AT THE TOP OF EVERY SCREEN, INCLUDING THE ONES THAT HAVE NO HEADER. His rule for the account is that
     everything about it lives in the profile slot at the top (2026-12-18); the lesson screen has no .hd of its own -
     it opens on a back arrow - so the slot simply was not there, and neither was the way out of the account. A screen
     without a header gets a slim one for the slot alone rather than the slot moving somewhere else on some screens. */
  let hd = root.querySelector(".hd");
  if (!hd) {
    hd = document.createElement("div");
    hd.className = "hd hd-slim";
    root.insertBefore(hd, root.firstChild);
  }
  if (hd.querySelector("#profBtn")) return;
  const nm = (LS.get("ah.name", "") || "").trim() || t("guest");
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "prof"; btn.id = "profBtn";
  btn.setAttribute("aria-label", t("profile"));
  btn.title = t("profile");
  btn.innerHTML = avatarHTML(nm, state.pic, "sm") + `<span class="pnm" dir="auto">${escH(nm)}</span>`;
  btn.onclick = () => { state.profile = true; state.signOutAsk = false; state.picMsg = ""; render(); };
  hd.classList.add("has-prof");
  hd.appendChild(btn);
}
/* THE SHEETS ARE FILLED AFTER THE SCREEN IS WIRED, not before it. The explainer reads the editor's own text, and the
   editor is drawn by the workspace during wire() - filled earlier, the sheet asked a textarea that did not exist yet
   and answered «اكتب أول سطر» about a file full of code. */
function mountSheets() {
  const slot = document.getElementById("sheetSlot");
  if (!slot) return;
  slot.innerHTML = (state.profile
    ? profileSheet() + (state.avatars ? avatarSheet() : "") + (state.cam ? camSheet() : "")
    : "") + (state.explainOpen ? explainSheet() : "") + (state.toolsOpen ? toolsSheet() : "");
  if (state.profile) { wireProfile(); wirePic(); }
  if (state.explainOpen) wireExplain();
  if (state.toolsOpen) wireToolsSheet();
}

/* END THE SESSION, NOT JUST THE SCREEN. The token is the session: /progress and the room's socket answer to it, and
   in this build it lives only in the page's own storage, so clearing it here is the whole sign-out. Everything the
   account owns on this device goes with it - the name, the room, the picture, the progress, the place in each
   section - because a phone that keeps them hands the next student the last student's progress, and that is the
   failure this must not have. What is not the account's stays: the language, the theme, the colour, and the files in
   the code screen, which were the device's before there were accounts. */
function signOut() {
  if (es) { try { es.close(); } catch (e) {} }
  es = null;
  try { if (state.room.sharing) stopShare(); } catch (e) {}
  try { if (state.room.micOn) toggleMic(); } catch (e) {}
  ["ah.token", "ah.pending", "ah.name", "ah.room", "ah.role", "ah.office", "ah.pic", "ah.picAt", "ah.picAsked",
   "ah.progress", "ah.view", "ah.recent", "ah.refusedUntil"].forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} });
  /* AND THE SHELL'S COPY GOES WITH IT. The four keys are mirrored into the app's preferences (see KEEP above), and a
     kept copy that survives a sign-out would put the last student's token back at the next launch - a silent sign-in
     that is worse than the loss this bridge exists to prevent. A web build has no bridge and nothing here changes. */
  for (const k of KEEP) { try { const n = window.AlHayatNative; if (n && typeof n.forget === "function") n.forget(k); } catch (e) {} }
  state.pic = null; state.picAt = 0; state.picAsk = false;
  state.progress = {}; state.view = {}; state.recent = [];
  state.role = "student"; state.office = false;
  state.room.people = []; state.room.messages = []; state.room.connected = false;
  state.room.conn = "idle"; state.room.me = null; state.room.sharer = null; state.room.sharing = false; state.room.micOn = false;
  state.profile = false; state.signOutAsk = false; state.avatars = false; state.picMsg = ""; state.picMsgCode = null;
  state.route = "welcome";
  try { if (location.hash !== "#/welcome") location.hash = "#/welcome"; } catch (e) {}
  render();
}

/* ---------- اشرح: the explainer that was shipped and never called ----------
   explain.js is in the build, loaded by index.html, and carries the classroom app's own words - a plain sentence per
   line, what each block is for, the variables, what a runtime error means, and the hints a mentor reads. Nothing in the
   page called it. These four functions are the whole of the restore: the live panel under the editor, and the sheet
   behind the header's «اشرح» with the three modes the old build had (the selection, the whole file, a pasted error). */
const EXPLAIN_LANGS = ["python", "javascript", "typescript", "html", "css", "sql", "c", "cpp", "java", "csharp", "kotlin"];
function explainLang() { try { return (window.WS && window.WS.currentLang && window.WS.currentLang()) || "javascript"; } catch (e) { return "javascript"; } }
function explainUI() { return state.lang === "ar" ? "ar" : "en"; }
function explainKnown(lang) { return EXPLAIN_LANGS.indexOf(String(lang || "")) >= 0; }
function explainRun(code, lang) {
  if (!window.EXPLAIN) return null;
  try { return window.EXPLAIN.explain(String(code || ""), lang, explainUI()); } catch (e) { return null; }
}
function editorText() { const ta = document.getElementById("wsTa"); return ta ? ta.value : ""; }
let liveTimer = null, liveAll = false;
function scheduleLive() {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(paintLive, 420);
}
/* ONE PANEL, PAINTED FROM THE EDITOR'S OWN TEXT. It reads the textarea rather than a remembered copy, so what is
   explained is what is on screen - the two cannot drift. */
function paintLive() {
  const sum = document.getElementById("liveSum");
  const body = document.getElementById("liveBody");
  const vars = document.getElementById("liveVars");
  const more = document.getElementById("liveMore");
  if (!sum || !body) return;
  const lang = explainLang();
  const code = editorText();
  sum.textContent = ""; body.innerHTML = ""; if (vars) vars.innerHTML = "";
  if (!explainKnown(lang)) { sum.textContent = t("explain_unsupported"); if (more) more.hidden = true; return; }
  if (!code.trim()) { sum.textContent = t("live_empty"); if (more) more.hidden = true; return; }
  const r = explainRun(code, lang);
  if (!r) { sum.textContent = t("live_empty"); if (more) more.hidden = true; return; }
  sum.textContent = r.summary || "";
  if (vars) vars.innerHTML = (r.vars || []).slice(0, 6).map((v) => `<span class="lv"><b>${escH(v.name)}</b> ${escH(v.role)}</span>`).join("");
  const lines = (r.lines || []).filter((l) => l.say && String(l.src || "").trim());
  const shown = liveAll ? lines : lines.slice(0, 5);
  body.innerHTML = shown.map((l) => `<div class="ll"><span class="n">${l.n}</span><div><code dir="ltr">${escH(String(l.src || "").trim())}</code><p>${escH(l.say)}</p></div></div>`).join("");
  if (more) { more.hidden = lines.length <= 5; more.textContent = t(liveAll ? "live_less" : "live_more"); }
}
function explainSheet() {
  const lang = explainLang();
  const mode = state.explainMode || "whole";
  const sel = (() => { const ta = document.getElementById("wsTa"); if (!ta) return ""; return ta.value.slice(ta.selectionStart, ta.selectionEnd); })();
  const code = mode === "sel" ? sel : editorText();
  const seg = `<div class="seg" id="exSeg">
      <button data-exmode="sel" class="${mode === "sel" ? "on" : ""}">${t("explain_sel")}</button>
      <button data-exmode="whole" class="${mode === "whole" ? "on" : ""}">${t("explain_all")}</button>
      <button data-exmode="error" class="${mode === "error" ? "on" : ""}">${t("explain_err")}</button>
    </div>`;
  let inner = "";
  if (mode === "error") {
    inner = `<textarea id="exErr" class="ws-find-in" rows="3" placeholder="${escA(t("explain_err_ph"))}">${escH(state.explainErr || "")}</textarea>
      <div class="modal-row"><button class="btn-sm" id="exErrGo">${t("explain")}</button></div><div id="exOut"></div>`;
  } else if (!explainKnown(lang)) {
    inner = `<div class="why">${escH(t("explain_unsupported"))}</div>`;
  } else if (!String(code || "").trim()) {
    inner = `<div class="why">${escH(t("live_empty"))}</div>`;
  } else {
    const r = explainRun(code, lang);
    const lines = r ? (r.lines || []).filter((l) => l.say && String(l.src || "").trim()) : [];
    inner = `<div class="ex-sum"><b>${escH(t("explain_what"))}</b><p>${escH(r ? r.summary : "")}</p></div>
      <div class="ex-lines">${lines.map((l) => `<div class="ll"><span class="n">${l.n}</span><div><code dir="ltr">${escH(String(l.src || "").trim())}</code><p>${escH(l.say)}</p></div></div>`).join("")}</div>
      ${(r && r.vars && r.vars.length) ? `<div class="ex-vars"><b>${escH(t("explain_vars"))}</b>${r.vars.map((v) => `<span class="lv"><b>${escH(v.name)}</b> ${escH(v.role)}</span>`).join("")}</div>` : ""}
      ${(state.role === "admin" || state.role === "teacher") && window.EXPLAIN.hints ? `<div class="ex-hints"><b>${escH(t("explain_hints"))}</b><ul>${window.EXPLAIN.hints(code, lang, explainUI()).map((h) => `<li>${escH(h)}</li>`).join("")}</ul></div>` : ""}`;
  }
  return `<div class="modal" id="exSheet"><div class="modal-in ex-in">
    <div class="prof-h"><b class="ex-t">${escH(t("explain"))}</b><button class="prof-x" id="exClose" aria-label="${escA(t("pic_cancel"))}">&#10005;</button></div>
    ${seg}${inner}
  </div></div>`;
}
/* THE TOOLS ARE IN THE CODE, NOT A PLACE OF THEIR OWN. The owner, 1 January 2027: «والأدوات في الكود» - the tools
   belong inside the code screen - and then «غير كدا لا». Until tonight the library had its own destination in the
   bottom bar, which made it a sixth place to go rather than a thing the code screen has. The entry now sits in the
   editor's own toolbar row (#wsTabs, the row the workspace draws above the code), where one more button costs no
   height, and it opens the list over the code area the same way the explanation opens - one surface, closed by
   default, never remembered. Choosing a tool opens that tool; the way back to the code is the back control the
   tool's own screen carries. */
function toolsSheet() {
  const body = (window.AH_TOOLS && window.AH_TOOLS.viewList) ? window.AH_TOOLS.viewList() : "";
  return `<div class="modal tool-sheet" id="toolsSheet"><div class="modal-in ex-in">
    <div class="prof-h"><b class="ex-t">${escH(t("nav_tools"))}</b><button class="prof-x" id="toolsClose" aria-label="${escA(t("pic_cancel"))}">&#10005;</button></div>
    <div class="tool-body">${body}</div>
  </div></div>`;
}
function wireToolsSheet() {
  const c = document.getElementById("toolsClose");
  if (c) c.onclick = () => { state.toolsOpen = false; render(); };
  document.querySelectorAll("#toolsSheet [data-tool]").forEach((row) => {
    row.onclick = () => { state.toolsOpen = false; go("tool/" + row.dataset.tool); };
  });
}
function wireToolsEntry() {
  const tabs = document.getElementById("wsTabs");
  if (!tabs || document.getElementById("toolsBtn")) return;
  const nb = document.createElement("button");
  nb.type = "button"; nb.id = "toolsBtn"; nb.className = "ws-explain";
  nb.textContent = t("nav_tools");
  nb.setAttribute("aria-label", escA(t("nav_tools"))); nb.title = escA(t("nav_tools"));
  nb.onclick = () => { state.toolsOpen = true; render(); };
  tabs.appendChild(nb);
}
function wireExplain() {
  /* THE CONTROL BELONGS TO THE EDITOR'S TOOLBAR, SO IT IS PUT THERE. #wsTabs is the row the workspace draws above the
     code - the files button, the open files, the keys button - and one more button in that row costs no height at all.
     Appended here rather than written into viewCode because that row is the workspace's markup: the page asks for the
     button, the workspace does not have to know about the explanation. */
  const tabs = document.getElementById("wsTabs");
  if (tabs && !document.getElementById("explainBtn")) {
    const nb = document.createElement("button");
    nb.type = "button"; nb.id = "explainBtn"; nb.className = "ws-explain";
    nb.textContent = t("explain");
    nb.setAttribute("aria-label", escA(t("explain"))); nb.title = escA(t("explain"));
    nb.onclick = () => { state.explainOpen = !state.explainOpen; render(); };
    tabs.appendChild(nb);
  }
  const b = document.getElementById("explainBtn");
  if (b && !b.onclick) b.onclick = () => { state.explainOpen = !state.explainOpen; render(); };
  const m = document.getElementById("liveMore");
  if (m) m.onclick = () => { liveAll = !liveAll; paintLive(); };
  const ta = document.getElementById("wsTa");
  if (ta && !ta.dataset.liveBound) { ta.dataset.liveBound = "1"; ta.addEventListener("input", scheduleLive); }
  const c = document.getElementById("exClose");
  if (c) c.onclick = () => { state.explainOpen = false; render(); };
  document.querySelectorAll("[data-exmode]").forEach((x) => x.onclick = () => { state.explainMode = x.dataset.exmode; render(); });
  const g = document.getElementById("exErrGo");
  if (g) g.onclick = () => {
    const src = (document.getElementById("exErr") || {}).value || "";
    state.explainErr = src;
    const out = document.getElementById("exOut");
    if (!out) return;
    try {
      const r = window.EXPLAIN.explainError(src, explainUI());
      out.innerHTML = `<h3>${escH(r.title)}</h3><p>${escH(r.meaning)}</p>${r.why ? `<p class="why">${escH(r.why)}</p>` : ""}${r.line ? `<p class="where">${escH(String(r.line))}</p>` : ""}<ul>${(r.fix || []).map((f) => `<li>${escH(f)}</li>`).join("")}</ul>`;
    } catch (e) { out.innerHTML = `<div class="why">${escH(String(e && e.message || e))}</div>`; }
  };
}

/* ---------- views ---------- */
/* The room is a real room: presence and chat come from the room server. */
/* THE ROOM IS A SERVER, AND A PACKAGED PAGE HAS NO LOCAL ONE. This read http://127.0.0.1:8100 whenever the
   page's protocol was not https - which is every packaged build, since a desktop package loads its page from
   file:// and, once it is given a real origin, from app://. Neither is https, so the computer build asked its own
   machine for a room server that nothing starts, and chat, presence and the classroom iframe have never had a
   server there. The address it should talk to is the hosted one the web page itself uses; the local port stays
   reachable by hand through ah.room or NATIVE.room, which is what the two branches above are for. */
/* ONE LINE, ON PURPOSE. tools/desktop/shell/page-cache.js rewrites a room declaration with the rule
   /^([ \t]*)const ROOM = (.*);[ \t]*$/ - a single line - and refuses a script that names the fallback port in
   any other shape, because a packaged page that computes a dead port opens and never connects. The first cut of
   this change spread the ternary over four lines and the desktop build refused with exactly that sentence, so the
   declaration stays one line and the expression carries the same three branches. */
const HOSTED_ROOM = "https://alhayat-room.aethongroup.workers.dev";
const ROOM = (NATIVE && NATIVE.room) || LS.get("ah.room", location.protocol === "https:" ? location.origin + "/room/hayat" : location.protocol === "http:" ? "http://127.0.0.1:8100" : HOSTED_ROOM + "/room/hayat");
const DEVICE = (() => { let d = LS.get("ah.device", null); if (!d) { d = Math.random().toString(36).slice(2, 8); LS.set("ah.device", d); } return d; })();
const MY_NAME = () => LS.get("ah.name", null) || ("طالب " + DEVICE.slice(0, 2));
let es = null;

/* ---------- ONE STREAM, TWO TRANSPORTS, AND THE SOCKET IS THE ONE THAT COSTS NOTHING WHEN IT IS IDLE ----------
   Measured 2026-12-27: the room's SSE stream holds the Durable Object open for as long as a student is connected, and
   a classroom connected all day exhausts the free tier's daily duration - which took the room, the bridge and the
   router down with it. The Worker answers a websocket on /ws through the Hibernation API, so an idle socket costs
   nothing and the object is woken by the next message instead of being held open.
   THE OLD ROAD STAYS. If the socket does not open, or closes before the room says hello, this falls back to the SSE
   stream the page has always used - a failed upgrade must never leave a student looking at a room that says offline.
   Both transports carry the same event names, so everything downstream is unchanged; the adapter is the new thing. */
function openStream(sseUrl, wsUrl) {
  const handlers = {};
  const backlog = [];
  let sock = null, src = null, closed = false, hello = false, fellBack = false;
  const fire = (name, data) => {
    if (!handlers[name] || !handlers[name].length) { backlog.push([name, data]); if (backlog.length > 200) backlog.shift(); return; }
    for (const fn of handlers[name]) { try { fn({ data: JSON.stringify(data) }); } catch (e) {} }
  };
  const api = {
    /* onerror is a PROPERTY the page assigns (es.onerror = ...), not a listener: the reconnect logic hangs off it, and
       an adapter without it would swallow every drop and leave the room saying connected forever. A socket that closes
       after the hello calls it; a socket that never opened has already fallen back to the SSE stream, which calls it
       the way EventSource always did. */
    onerror: null,
    onopen: null,
    addEventListener(name, fn) {
      (handlers[name] = handlers[name] || []).push(fn);
      for (let i = backlog.length - 1; i >= 0; i--) {
        if (backlog[i][0] === name) { const d = backlog[i][1]; backlog.splice(i, 1); try { fn({ data: JSON.stringify(d) }); } catch (e) {} }
      }
    },
    close() { closed = true; try { if (sock) sock.close(); } catch (e) {} try { if (src) src.close(); } catch (e) {} }
  };
  const fallback = (why) => {
    if (closed || fellBack) return;
    fellBack = true;
    try { if (sock) sock.close(); } catch (e) {}
    try { console.log("AlHayatStream: the socket did not open (" + (why || "?") + "), using the stream"); } catch (e) {}
    try {
      src = new EventSource(sseUrl);
      src.addEventListener("hello", () => { hello = true; });
      src.onerror = () => { try { if (typeof api.onerror === "function") api.onerror(); } catch (e) {} };
      for (const k of ["hello", "presence", "chat", "msg", "relay", "signal", "groups", "self", "state", "pong"]) {
        src.addEventListener(k, (ev) => { let d = {}; try { d = JSON.parse(ev.data); } catch (e) { d = {}; } fire(k, d); });
      }
    } catch (e) {}
  };
  try {
    sock = new WebSocket(wsUrl);
    sock.onmessage = (ev) => {
      let m = null; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!m || !m.e) return;
      if (m.e === "hello") hello = true;
      fire(m.e, m.d);
    };
    sock.onopen = () => { try { if (typeof api.onopen === "function") api.onopen(); } catch (e) {} };
    sock.onerror = () => { if (!hello) fallback("error"); };
    sock.onclose = () => {
      if (!hello) { fallback("closed"); return; }
      try { if (typeof api.onerror === "function") api.onerror(); } catch (e) {}
    };
    setTimeout(() => { if (!hello && !fellBack && !closed) fallback("timeout"); }, 2500);
  } catch (e) { fallback("throw"); }
  return api;
}
function connect() {
  if (es) { try { es.close(); } catch {} }
  try { syncAccount(); } catch (e) {}
  const tok = LS.get("ah.token", null);
  /* THE LABEL FOLLOWS THE STREAM, NOT A GUESS. It read "not connected" whenever the stream had never been
     opened, which is what a student saw on the room while the chat beside it was live. */
  state.room.conn = "connecting";
  const q = "?name=" + encodeURIComponent(MY_NAME()) + "&device=" + DEVICE + (tok ? "&token=" + encodeURIComponent(tok) : "");
  es = openStream(ROOM + "/events" + q, ROOM.replace(/^http/, "ws") + "/ws" + q);
  /* ONE STREAM PER DEVICE, AND THE CHAT RIDES IT. The chat module opened a second /events for the same device, and
     the room keeps one row per device - so the two streams cancelled each other in a loop and whichever was not
     current lost its events. Presence is how a raised hand reaches everyone, so the second stream was not a detail:
     it is why a hand could be raised and nobody saw it. The page's stream is handed over here, by name. */
  try { window.AH_ES = es; } catch (e) {}
  es.addEventListener("hello", (e) => {
    const d = JSON.parse(e.data);
    state.room.retryMs = 5000;
    LS.set("ah.refusedUntil", 0);
    state.room.me = d.you;
    state.room.people = d.people;
    state.room.messages = d.history || [];
    state.room.connected = true;
    state.room.conn = "connected";
    if (state.route === "room") render(); else if (state.route !== "welcome") nav();
  });
  es.addEventListener("presence", (e) => {
    const d = JSON.parse(e.data);
    state.room.people = d.people;
    /* THE SERVER IS THE TRUTH ABOUT MY OWN HAND TOO. It applies the raise to this device's record and answers with
       presence, so the button follows what the room holds rather than what the last tap hoped. */
    const mine = (d.people || []).find((p) => p.id === state.room.me);
    state.room.myHand = !!(mine && mine.hand);
    state.room.connected = true;
    state.room.conn = "connected";
    if (state.route === "room") render(); else if (state.route !== "welcome") nav();
  });
  es.addEventListener("signal", async (e) => {
    const m = JSON.parse(e.data);
    await rtcOnSignal(m.from, m.data);
  });
  es.addEventListener("relay", (e) => {
    try { relayIn(JSON.parse(e.data)); } catch (err) {}
  });
  es.addEventListener("message", (e) => {
    state.room.messages = state.room.messages.concat([JSON.parse(e.data)]).slice(-60);
    if (state.route === "room") render();
  });
  /* A REFUSAL IS NOT A DROP, AND EventSource CANNOT TELL THEM APART. It retries by itself, on the hint the
     stream sends, so a 429 (Cloudflare 1027, the account's daily ceiling) looked exactly like a blip: every
     open tab and every phone reconnected every two seconds for as long as the window lasted, spending the
     budget on failures. Measured 2026-12-22. So an error closes the stream and this decides: one cheap probe
     asks the Worker what it said, a 429 is REMEMBERED for an hour and the room says so instead of trying, and
     anything else reconnects with a growing gap. */
  es.onerror = async () => {
    state.room.connected = false;
    try { es.close(); } catch (e) {}
    const until = Number(LS.get("ah.refusedUntil", 0)) || 0;
    if (until > Date.now()) { state.room.conn = "refused"; state.room.refusedUntil = until; if (state.route === "room") render(); return; }
    if (LS.get("ah.refusedUntil", 0)) LS.set("ah.refusedUntil", 0);
    if (state.room.probing) return;
    state.room.probing = true;
    let limited = false;
    try {
      const r = await fetch(ROOM + "/ping", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ device: DEVICE }) });
      limited = r.status === 429;
    } catch (e) {}
    state.room.probing = false;
    if (limited) {
      const u = Date.now() + 3600000;
      LS.set("ah.refusedUntil", u);
      state.room.conn = "refused"; state.room.refusedUntil = u;
      if (state.route === "room") render(); else if (state.route !== "welcome") nav();
      return;
    }
    state.room.conn = "reconnecting"; if (state.route === "room") render();
    clearTimeout(state.room.retry);
    const wait = state.room.retryMs || 5000;
    state.room.retryMs = Math.min(wait * 2, 120000);
    state.room.retry = setTimeout(() => { try { connect(); } catch (e) {} }, wait);
  };
  /* ONE MINUTE WITH JITTER, NOT FIFTEEN SECONDS. The beat is the room's floor: every open instance spends
     one request per beat, so at 15s a single open room costs 240 requests an hour before anyone says
     anything, and at 60s it costs 60. The random 0-20% keeps a fleet from asking in one voice after a
     deploy. The number this is safe against is the server's own liveness window (ALIVE_MS in
     deploy/src/room.js) and the two moved together: 40000 -> 120000, above the 72s a fully jittered beat
     can reach. A ping only refreshes a row that already exists (ping() in deploy/src/room.js), so a beat
     that arrives after the window has closed does NOT bring the person back - measured on the room server
     on 2026-12-23, not assumed: a client that missed its window stayed out of every presence list while
     it kept pinging. */
  if (state.room.beat) clearTimeout(state.room.beat);
  const BEAT_MS = 60000;
  const beat = () => {
    fetch(ROOM + "/ping", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ device: DEVICE }) }).catch(() => {});
    state.room.beat = setTimeout(beat, Math.round(BEAT_MS * (1 + Math.random() * 0.2)));
  };
  state.room.beat = setTimeout(beat, Math.round(BEAT_MS * (1 + Math.random() * 0.2)));
}

/* THE OFFICE IS THE CHAT SECTION, SEEN BY THE PEOPLE WHO ANSWER. Al-Hayat's chat is students talking to
   each other and watching each other's code, and it stays exactly that for every student: this only
   decides what a teacher or an admin sees in the same place. Two gates, and both must be open. The role
   comes from the server, because a flag kept on the device would put a student one tap from other
   people's conversations; and the assets have to be served, because a frame pointing at routes that are
   not there is worse than no section at all. When either gate is shut, the chat is drawn as it always
   was and nothing of a student's is taken away. */
const isStaff = () => state.role === "admin" || state.role === "teacher";
const officeOpen = () => isStaff() && !!state.office;
function officeSection() {
  /* THE FRAME IS NAMED BY THE ROOM'S OWN ORIGIN, NOT BY A RELATIVE PATH. It was "maktab/?embed=1&...", which
     resolves against whatever the page was loaded from: on the site that is the Worker and the staff desk
     loads, but in a package the page is loaded from file:// or from the app's own scheme, so the same relative
     path asked the package for a directory it does not carry - a staff account that opened this section on the
     desktop got a frame pointing at nothing, which is the one thing a screen may not do. Measured 2026-12-23
     on the 1.5.77 package: maktab is not among its 54 files, and the frame's URL resolved inside it.
     ROOM is the room's API base - window.AH_ROOM_BASE in both packages, the page's own origin on the site -
     so its origin is the host that actually serves /maktab, and the same line is right on the web, on the
     desktop and in the APK. The office's routes are mounted by the Worker only while AH_MAKTAB is "1", and
     state.office comes from the server saying so, which is why this section is never drawn against a host
     that would answer 404. */
  const officeHost = (() => {
    try { return new URL(ROOM, location.href).origin; } catch (e) { return location.origin; }
  })();
  const src = officeHost + "/maktab/?embed=1&lang=" + encodeURIComponent(state.lang) + "&theme=" + encodeURIComponent(resolvedTheme());
  return `<section class="sect office">
    <div class="sect-h"><h2>${t("office")}</h2><span>${t("office_hint")}</span></div>
    <iframe id="office" src="${src}" title="${t("office")}" loading="eager"
      onload="try{this.contentWindow.postMessage({type:'ah-accent',h:${cur.h.toFixed(2)},s:${cur.s.toFixed(1)},l:${cur.l.toFixed(2)},hex:'${hexOf(cur)}',theme:'${resolvedTheme()}'},location.origin)}catch(e){}"></iframe>
  </section>`;
}

/* THE INBOX IS A SECTION, SO IT CAN BE LEFT. The frame asks the page to go back to the chat; the section stays
   where it is and the room scrolls to its top, which is the chat. Nothing is unmounted, so coming back costs
   nothing and a half-typed reply in the desk survives a look at the room. */
window.addEventListener("message", (e) => {
  if (!e.data || e.data.ah !== "office-back") return;
  try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (err) { window.scrollTo(0, 0); }
});


/* ---------- the next action ---------- */
/* THE SCREEN DECIDES WHAT TO DO NEXT, NOT THE ORDER OF A LIST. The chosen direction (his pick, 22 Dec 18:45)
   is that the first screen is one thing: what the student should do now, with the whole top of the page, and
   everything else below a line. So the action is computed from the state the app is actually in - refused,
   disconnected, a lesson in progress, a live session, or nothing started - and each one is a different
   sentence with a different button. Never "the first item in the subjects array", which is what a list would
   have given us. */
const escH = (v) => String(v == null ? "" : v).replace(/[&<>]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"));
/* escH escapes text for a body; an attribute in double quotes also needs the quote itself escaped, or a JSON
   string full of " ends the attribute at its first character and the block's bytes are lost. */
const escA = (v) => escH(v).replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function nextAction() {
  const people = (state.room.people || []).length;
  const live = state.room.connected && (people > 1 || !!state.room.sharer);
  const target = (typeof resumeTarget === "function") ? resumeTarget() : null;

  if (isStaff() && officeOpen()) {
    return { k: "المكتب · الدور عليك", t: "فيه رسايل مستنية رد",
             m: "الطلبة اللي كتبوا للمركز ومحتاجين رد من فريقك",
             a: "افتح المكتب", go: "office" };
  }
  if (state.room.conn === "refused") {
    const until = state.room.refusedUntil ? new Date(state.room.refusedUntil) : null;
    const when = until ? (until.getHours() < 10 ? "0" : "") + until.getHours() + ":00" : "بعد شوية";
    return { k: "الغرفة مشغولة دلوقتي", t: "ترجع " + when,
             m: "الخدمة وصلت لحدها النهارده. دروسك شغالة عادي من غير الغرفة.",
             a: target ? "كمّل الدرس" : "افتح المواد", go: target ? "lesson/" + target.lesson.id : "subjects" };
  }
  if (live) {
    return { k: "فيه حلقة شغالة دلوقتي", t: "ادخل الحلقة",
             /* THE ROOM'S HEADCOUNT IS SAID ONCE, IN THE HEADER. This line repeated it under the lesson card, so the
                same "1 في الغرفة" pill stood twice on one screen - measured on the live room at 390x844. The header
                chip is the presence indicator; here the card only says what the room is doing. */
             m: state.room.sharer ? "فيه شاشة بتتشارك" : "مستنيينك",
             a: "ادخل الحلقة", go: "room" };
  }
  if (target) {
    return { k: "الدرس الجاي · " + tt(target.subject.name), t: "كمّل درس " + tt(target.subject.name),
             m: tt(target.lesson.title) + " · " + lessonLine(target.lesson) + " · " + cnt(target.lesson.mins, "minute"),
             a: "كمّل الدرس", go: "lesson/" + target.lesson.id };
  }
  const first = window.CONTENT && window.CONTENT.subjects && window.CONTENT.subjects[0];
  if (first) {
    const st = subjectStats(first);
    return { k: "ابدأ من هنا", t: "ابدأ درس " + tt(first.name),
             m: st.next ? t("next_lesson") + ": " + tt(st.next.title) : tt(first.desc),
             a: "افتح أول درس", go: "subject/" + first.id };
  }
  return { k: "الحياة", t: "ابدأ من المواد", m: "", a: "افتح المواد", go: "subjects" };
}

/* THE SUBJECTS SCREEN'S OWN NEXT ACTION. The room's nextAction() answers for the room - it can return the
   staff office, or "a circle is running, join it" - and putting that at the top of المواد would be the
   screen deciding something that is not its business. This one answers one question: of the lessons this
   student has open, which one do they continue, and what is its name. Same shape as the room's, because it
   is the same design; a different question, because it is a different screen. */
function subjectsAction() {
  const target = (typeof resumeTarget === "function") ? resumeTarget() : null;
  if (target) {
    const ex = Object.keys((state.progress[target.lesson.id] || {}).ex || {}).length;
    /* ONE SCREEN, ONE VERB. The hero used to say «كمّل درس الانجليزي» in 30px - a call to action - while the
       subject block below it carried the same sentence with the button. The hero now STATES where the student
       is: which lesson, how far in, how long left. The button lives in one place, on the block. */
    return { k: t("next_lesson") + " · " + tt(target.subject.name),
             t: tt(target.lesson.title),
             m: ex + " " + t("of") + " " + cnt(target.lesson.ex.length, "exercise") + " · " + cnt(target.lesson.mins, "minute"),
             a: t("resume"), go: "lesson/" + target.lesson.id };
  }
  const first = window.CONTENT && window.CONTENT.subjects && window.CONTENT.subjects[0];
  if (first) {
    const st = subjectStats(first);
    return { k: t("start_here"), t: t("start") + " " + tt(first.name),
             m: st.next ? t("next_lesson") + ": " + tt(st.next.title) : tt(first.desc),
             a: t("start"), go: "subject/" + first.id };
  }
  return null;
}
function subjectsHero() {
  const n = subjectsAction();
  if (!n) return "";
  /* THE NUMBERS ARE CONTEXT FOR THE ACTION, SO THEY SIT BESIDE IT, not stranded under it. As pills under the
     hero they were a small row in the left half with a large empty area beneath, next to a wall of cards: two
     unrelated halves rather than one region with a hierarchy, and a third of a 1440 window doing nothing. In
     the hero band they answer "how far along am I" next to the thing to do, and the demoted region below the
     rule is only the subjects.
     They are also no longer accent-coloured: below the hero the screen should carry exactly one accent, and
     that is the action. */
  const o = overall();
  return `<section class="hero hero-band">
    <div class="hero-main">
      <div class="hero-k">${n.k}</div>
      <h2 class="hero-t" dir="${tdir(n.t)}">${n.t}</h2>
      ${n.m ? `<div class="hero-m" dir="${state.lang === "ar" ? "rtl" : "ltr"}"><span dir="auto">${n.m}</span></div>` : ""}
    </div>
    <aside class="hero-side">
      <div class="hs"><b>${o.done}<span>/${o.total}</span></b><small>${t("stat_lessons")}</small></div>
      <div class="hs"><b>${o.exDone}<span>/${o.exTotal}</span></b><small>${t("ex_solved")}</small></div>
      <div class="hs"><b>${o.minsLeft}</b><small>${t("mins_left")}</small></div>
    </aside>
  </section>
  <div class="fold"><span>${t("under_rule")}</span></div>`;
}

function heroHTML() {
  const n = nextAction();
  /* THE HEADER OWNS THE ROOM'S STATE, SO THIS LINE DOES NOT REPEAT IT. The chip that stood here said «مش متصل
     بالغرفة» while the header beside الحياة said «1 في الغرفة» - two answers to one question, on one screen (27
     Dec). The header now reads the connection state, refused included, and a second sentence here would be the
     same bug in the other direction. */
  return `<section class="hero">
    <div class="hero-k">${n.k}</div>
    <h2 class="hero-t" dir="${tdir(n.t)}">${n.t}</h2>
    ${n.m ? `<div class="hero-m" dir="${state.lang === "ar" ? "rtl" : "ltr"}"><span dir="auto">${n.m}</span></div>` : ""}
    <div class="hero-act"><button class="hero-btn" data-go="${n.go}">${n.a}</button></div>
  </section>
  <div class="fold"><span>تحت الخط ده · كل حاجة تانية</span></div>`;
}

/* THE HEADER CHIP IS THE ROOM'S PRESENCE AND ITS STATE, AND IT USED TO BE NEITHER. It printed
   Math.max(people.length, 1) - a person invented when there was nobody - beside «في الغرفة», while the chip under
   the title said «مش متصل بالغرفة» on the same screen (27 Dec). Two answers to one question, and the wrong one was
   in the header. So the header reads the connection state the rest of the room reads: the count only while the
   stream is up, and the state's own words when it is not - refused included, in the red the hero chip used to
   carry. «مفيش حد في الغرفة» when the stream is up and nobody is here, because a 0 beside «في الغرفة» reads as a
   fault rather than as an empty room. */
function presence() {
  const conn = state.room.conn;
  const up = state.room.connected || conn === "connected";
  if (up && state.room.people.length) return `<span class="live"><b>${state.room.people.length}</b> ${t("live")}</span>`;
  if (up) return `<span class="live off">${t("room_empty")}</span>`;
  const word = conn === "refused" ? "refused" : conn === "connecting" ? "connecting" : conn === "reconnecting" ? "reconnecting" : "room_offline";
  return `<span class="live off${conn === "refused" ? " bad" : ""}">${t(word)}</span>`;
}

function viewRoom() {
  /* the room opens its own stream: a student who signs in and lands here should never see a room that says
     it is offline while the server is answering */
  if (!es && LS.get("ah.token", null)) { try { connect(); } catch (e) {} }
  const vals = [1, 4, 9, 16, 25];
  return `
  <div class="hd"><div class="hbrand"><img class="cmark" src="brand/alhayat-mark-148.png" alt=""><div><h1>الحياة</h1></div></div>
    ${presence()}</div>
  ${state.picAsk ? picAskCard() : ""}
  ${heroHTML()}
  <section class="card share">
    <div class="share-h">
      <span class="lbl">${t("screen")}</span>
      ${state.room.sharer && !state.room.sharing ? `<span class="chip">${state.room.remote ? t("watching") : t("connecting")}</span>` : ""}
    </div>
    <div class="share-row">
      ${(state.room.sharing || state.room.rec)
        ? `<button class="btn-sm stop" id="stopShare">${t(state.room.rec ? "rec_stop" : "stop_share")}</button>`
        : `<button class="btn-sm" id="startShare">${t(nativeRecord() ? "rec_screen" : "share_screen")}</button>`}
      <button class="btn-sm ghost" id="micBtn">${state.room.micOn ? t("mic_on") : t("mic_off")}</button>
      <!-- HOLD TO TALK. The 2.7.5 room had this beside the open-mic toggle and the web room lost it; the toggle
           is untouched and this sits next to it. The finger owns the mic: press to open, release to close. -->
      <button class="btn-sm ghost" id="pttBtn" aria-label="${t("ptt")}" title="${t("ptt_hint")}">&#127908; ${t("ptt")}</button>
      <!-- THE HAND. The room's object has applied raise-hand since the classroom app and broadcasts it inside
           presence; the page stopped drawing it and stopped sending it. It sits with the mic because it is the
           same kind of thing: something a student does in the room, not a place they go. -->
      <button class="btn-sm ghost${state.room.myHand ? " on" : ""}" id="handBtn" aria-pressed="${state.room.myHand ? "true" : "false"}">&#9995; ${t(state.room.myHand ? "lower_hand" : "raise_hand")}</button>
    </div>
    ${state.room.path ? `<div class="why" id="relayPath" style="color:var(--txt-70)">${t(state.room.path === "relayed" ? "relay_on" : "relay_direct")}${state.room.path === "relayed" ? " · " + t("relay_hint") : ""}</div>` : ""}
    ${nativeRecord() ? "" : `<div class="why" style="color:var(--txt-70)">${t("rec_unavailable")}</div>`}
    ${state.room.remote || state.room.sharing ? `<div class="stage"><video id="remoteVid" autoplay playsinline muted></video>${state.room.degraded ? `<div class="stage-note">${t("degraded")}</div>` : ""}</div>` : ""}
    ${!state.room.remote && !state.room.sharing && state.room.sharer ? `<div class="why" style="color:var(--txt-70)">${t("waiting_stream")}</div>` : ""}
    ${state.room.saved ? `<div class="why" style="color:var(--txt-70)">${state.room.saved}</div>
      <button class="btn-sm ghost" id="recShare" style="margin-top:9px">${t("rec_share")}</button>` : ""}
    ${state.room.note ? `<div class="why" style="color:var(--danger)">${state.room.note}</div>` : ""}
  </section>
  <div class="second">
  <!-- THE SAME SENTENCE TWICE IS A BUG, NOT A STATUS, AND AN EMPTY BOX IS NOT NOTHING. With nobody in the room
       this strip printed the connection state («بيعد الاتصال…»), and the chat prints its own line with the same
       words a few pixels below it - measured on the phone at 1.5.248, one under the fold and one directly above
       الشات. The hero chip above already names the room's state, and the chat's line is the one nearer the thing
       it describes. Removing only the words left the strip's own box behind: measured at 720 it still held 22 css
       px at top 347 and pushed the chat heading down to 387, a hole where a line used to be, which reads as a
       missing element. So the strip is not rendered at all when there is nobody to draw. -->
  ${state.room.people.length ? `<div class="ppl">${state.room.people.map((p) => {
        const pp = (p.id === state.room.me ? state.pic : p.pic) || null;
        /* THE HAND IS THE SERVER'S OWN FIELD. presence carries {id, name, pic, hand} - the room's object has applied
           raise-hand since the classroom app - and this strip used to throw the hand away. */
        const hand = !!p.hand;
        const me = p.id === state.room.me;
        /* THE CLASS LIST IS THIS ROW, AND IT SAYS WHAT THE ROOM KNOWS. The old build had a الفصل tab: every student's
           avatar, name, mentor badge, hand and the lines of their code, and for a mentor, open / present / remove.
           Presence carries id, name, picture and hand - so the avatar, the name, the hand, who is you and who is staff
           are all here, and the three actions are not, because this room has no shared document and no kick. A control
           that cannot do what its name says is the defect this project keeps finding, so the row carries what is true. */
        return `<div class="pi${hand ? " up" : ""}${me ? " me" : ""}"><span class="avwrap">${avatarHTML(p.name, pp, "sm")}${me ? '<i class="adot"></i>' : ""}${hand ? '<i class="hand">✋</i>' : ""}</span><span class="pn" dir="auto">${escH(p.name)}${me ? `<i class="py">${escH(t("you"))}</i>` : ""}</span></div>`;
      }).join("")}</div>` : ""}
${(state.role === "admin" || state.role === "teacher") && state.room.people.some((p) => p.hand)
    ? `<div class="handline">&#9995; ${state.room.people.filter((p) => p.hand).map((p) => escH(p.name)).join(" &middot; ")} &mdash; ${t("hand_up")}</div>` : ""}
${window.CHAT ? window.CHAT.section() : ""}
  <section class="sect">
    <div class="sect-h"><h2>${t("subjects")}</h2><span>${t("subjects_hint")}</span></div>
    ${window.CONTENT ? window.CONTENT.subjects.map((s) => {
      const st = subjectStats(s);
      /* A DESTINATION IS A ROW, NOT A BUTTON. On this screen the one action is the hero's; six cards each
         carrying a bar, an arrow and a surface made six more actions of the same weight, which is the defect
         the native rooms screen was rebuilt for on 23 December. The same facts in a row with a hairline and a
         percentage, in the shape المواد already uses, so both screens read as one product. */
      return `<div class="srow" data-go="subject/${s.id}">
        <span class="ic p${s.id}">${window.APPICON(s.id, 28) || s.code}</span>
        <div class="tx">
          <b dir="auto">${tt(s.name)}</b>
          <small dir="${state.lang === "ar" ? "rtl" : "ltr"}">${st.done} ${t("of")} ${cnt(st.total, "lesson")} · ${t("next_lesson")}: <span dir="auto">${tt(st.next.title)}</span></small>
        </div>
        <span class="pct">${st.pct}%</span>
        <span class="srow-go" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M15 5 L8 12 L15 19"/></svg></span>
      </div>`;
    }).join("") : `<div class="pn" style="margin-top:6px">${t("ws_loading_course")}</div>`}
    ${window.CONTENT && window.CONTENT.subjects && window.CONTENT.subjects.length === 0 ? `<div class="coursestate">
      <b>${t("course_empty_t")}</b><span>${t("course_empty_m")}</span></div>` : ""}
  </section>
  </div>
  ${officeOpen() ? officeSection() : ``}`;
}


function viewSubjects() {
  const o = overall();
  /* ONE ACTION AT THE TOP, CHOSEN FROM THIS SCREEN'S STATE, and everything else below a line that says so.
     The old screen was a summary card, a row of three numbers and six cards that each carried two buttons of
     the same weight - so nothing was the thing to do and every card competed with every other. The continue
     card's own bar and chips are gone with it: the hero says the lesson, the exercise count and the minutes,
     which is the same information without a second card claiming to be the next step. */
  /* NO HEADER BUTTON HERE. The headline under this header IS the action - «كمّل درس الانجليزي» is the biggest thing
     on the screen and it is the same instruction the header button repeated in a smaller box. One action means one,
     and the biggest thing on the page is already it. The header says which screen this is and nothing else. */
  return `<div class="hd"><div><h1>${t("subjects")}</h1><span class="lic">${cnt(o.total, "lesson")} · ${cnt(o.exTotal, "exercise")} · ${cnt(window.CONTENT.subjects.length, "subject")}</span></div></div>
  ${subjectsHero()}
  <div class="second one">
  <section class="sect srows lead">
  ${window.CONTENT.subjects.map((s, i) => {
    const d = subjDetail(s);
    /* A ROW, NOT A CARD. Six cards of the same weight under one hero is the defect: the reader gets no entry point
       and every subject claims the same importance. A row carries the same facts - the name, the counts, the next
       lesson, the percentage - in a line of type separated by a rule, so the hero is the only surface on the screen
       and the eye has somewhere to start. The bar is neutral, not accent: one accent paint per screen, on the one
       action, and six bars in the accent colour is the same defect one level down. */
    return `<div class="srow" data-go="subject/${s.id}">
      <span class="ic p${s.id}">${window.APPICON(s.id, 28) || s.code}</span>
      <div class="tx">
        <b dir="auto">${tt(s.name)}</b>
        <small dir="${state.lang === "ar" ? "rtl" : "ltr"}">${d.done} ${t("of")} ${cnt(d.total, "lesson")} · ${d.exDone} ${t("of")} ${cnt(d.exTotal, "exercise")}${d.minsLeft ? " · " + cnt(d.minsLeft, "minute") : ""}</small>
        <em dir="${state.lang === "ar" ? "rtl" : "ltr"}">${d.next ? t("next_lesson") + ": " + `<span dir="auto">${tt(d.next.title)}</span>` : t("all_done")}</em>
      </div>
      <span class="pct">${d.pct}%</span>
      <span class="srow-go" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M15 5 L8 12 L15 19"/></svg></span>
      ${i === 0 ? `<span class="srow-act">${t(d.next ? "continue_lesson" : "start_lesson")}</span>` : ""}
    </div>`;
  }).join("")}${window.CONTENT.subjects.length === 0 ? `
  <div class="coursestate" id="courseEmpty">
    <b>${t("course_empty_t")}</b>
    <span>${t("course_empty_m")}</span>
  </div>` : ""}</section>
  </div>`;
}

/* الدروس: the same block as المواد, one level down. المواد answers "what now" for the program, this answers it
   for one subject, and الدرس answers it for one lesson - so each screen has one thing at the top at its own
   level, which is the descent the direction is made of. A subject screen with no hero would break that descent
   at exactly the level where the student has already chosen a subject.
   The numbers are this subject's, not the program's: the same three numbers copied down a level would be a lie
   by the second screen. The label names the subject and its progress, the shape settled on الدرس - no
   repetition of the heading. */
/* THE BACK CONTROL SITS IN THE HEADER'S START EDGE, NOT ACROSS THE TOP. His words on 2 January 2027, looking at the
   installed 1.5.360: «يبني زر رجوع يكون موجود في الجمب» - a back button should be on the side. The bar he was looking
   at was this same button stretched to the full width by the screen's own flex column, which turns a control into a
   band that costs a row of the phone. It is a control inside the header row now: the row keeps its height and
   nothing below it moves. */
function backCtl(route) {
  return `<button class="back hd-back" data-go="${route}">${backArrow()}${t("back")}</button>`;
}

function viewSubject(id) {
  const s = window.CONTENT.subjects.find((x) => x.id === id);
/* THE REFERENCE ITEMS, ON THE SUBJECT'S OWN PAGE.
   He set the floor at 500 a subject, and an item a student cannot reach is not content: so the list sits where the
   subject lives, the count at the top is the number the build counts from the same file, the topic is a heading so
   five hundred items do not read as one wall, and the search says in words when it finds nothing rather than
   showing an empty box. Labels are the dialect he asked for; the English sits under the Arabic. */
function refSection(s) {
  if (!s || !s.items || !s.itemCount) return "";
  const en = state.lang === "en", fr = state.lang === "fr", latin = en || fr;
  const topics = Object.keys(s.items);
  const rows = topics.map((k) => `<div class="ref-topic"><h3 class="unit-h">${escH(k)}</h3>
    ${s.items[k].map((it) => `<div class="ref-item"><b dir="auto">${escH(latin ? it.en : it.ar)}</b>${latin ? "" : `<small dir="auto">${escH(it.en)}</small>`}${refExplain(it, latin)}</div>`).join("")}</div>`).join("");
  return `<div class="fold"><span>${s.itemCount} ${fr ? "fiches de référence" : en ? "reference items" : "معلومة مرجعية"}</span></div>
  <div class="ref-wrap">
    <input class="ref-q" type="search" dir="auto" placeholder="${fr ? "Chercher dans les fiches" : en ? "Search the items" : "دوّر على معلومة"}" oninput="ahRefFilter(this.value)">
    <div class="ref-list">${rows}</div>
    <div class="ref-none" hidden>${fr ? "Aucune fiche ne correspond à ce mot. Essayez un autre." : en ? "Nothing matches that word. Try another." : "مفيش معلومة بالكلمة دي. جرّب كلمة تانية."}</div>
  </div>`;
}
/* EVERY ITEM CAN SAY WHAT IT MEANS, IN PLAIN WORDS.
   The owner, 25 December: «وكل معلومة يكون ليها شرح في البرنامج ومبسط عشان لو حد مش فاهم». An item that states a
   rule and nothing else assumes the reader already knows the words in it, which is the one thing a student who is
   stuck does not. So an item may carry a `plain` line - one or two sentences in the dialect, written for someone who
   did not understand the item itself - and the row shows a small "اشرح" control that opens it under the item.
   It opens rather than always showing because five hundred of these in one list is a wall again, and a student who
   does not understand one item wants that item's sentence, not everyone's. An item with no `plain` shows no control
   at all: a button that opens nothing is worse than no button. */
function refExplain(it, en) {
  const text = en ? (it.plainEn || it.plain || "") : (it.plain || "");
  if (!text) return "";
  /* THE EXPLANATION IS TEXT UNDER THE ITEM, NOT SOMETHING BEHIND A BUTTON. The owner corrected the shape on 25
     December: «اقصد الشرح كتابة تحت كل معلومة» - he wants the plain line sitting under each item as he reads down the
     list, with nothing to press and no state to open. A button makes a student ask for the meaning; a line gives it.
     Every explanation already written stays exactly as it is - only the way it is shown changes. */
  return `<div class="ref-plain"><span dir="auto">${escH(text)}</span></div>`;
}

/* The filter runs on what is already on the page: five hundred short lines is small enough that hiding and showing
   is faster than re-rendering, and it keeps the search working with no round trip. */
window.ahRefFilter = function (q) {
  const wrap = document.querySelector(".ref-wrap");
  if (!wrap) return;
  const want = String(q || "").trim().toLowerCase();
  let shown = 0;
  wrap.querySelectorAll(".ref-item").forEach((el) => {
    const hit = !want || el.textContent.toLowerCase().indexOf(want) >= 0;
    el.hidden = !hit;
    if (hit) shown++;
  });
  wrap.querySelectorAll(".ref-topic").forEach((t) => {
    const any = Array.prototype.some.call(t.querySelectorAll(".ref-item"), (el) => !el.hidden);
    t.hidden = !any;
  });
  const none = wrap.querySelector(".ref-none");
  if (none) none.hidden = shown > 0;
};

  if (!s) return `<div class="empty">—</div>`;
  const st = subjectStats(s);
  const sd = subjDetail(s);
  const next = sd.next || s.units[0] && s.units[0].lessons[0] || null;
  const nextDone = next ? lessonDone(next) : 0;
  /* THE SAME TWO NUMBERS WERE IN TWO PLACES. The kicker above this title printed lessons-done/total, and the stats
     three lines down print the same pair under دروس خلصتها. One number lives in one place: the kicker goes, and the
     stats keep it. (His words on the installed 1.5.360: «وفي حاجات واحدة اماكن غلط».) */
  const hero = next ? `<section class="hero hero-band subj-hero">
    <div class="hero-main">
      <h2 class="hero-t">${nextDone > 0 ? t("continue_lesson") : t("start_lesson")}</h2>
      <div class="hero-m" dir="${state.lang === "ar" ? "rtl" : "ltr"}"><span dir="auto">${tt(next.title)}</span> · ${cnt(next.ex.length, "exercise")} · ${cnt(next.mins, "minute")}</div>
      <div class="hero-act"><button class="hero-btn" data-go="lesson/${next.id}">${nextDone > 0 ? t("resume") : t("start")}</button></div>
    </div>
    <aside class="hero-side">
      <div class="hs"><b>${st.done}<span>/${st.total}</span></b><small>${t("stat_lessons")}</small></div>
      <div class="hs"><b>${sd.exDone}<span>/${sd.exTotal}</span></b><small>${t("ex_solved")}</small></div>
      <div class="hs"><b>${sd.minsLeft}</b><small>${t("mins_left")}</small></div>
    </aside>
  </section>
  <div class="fold"><span>${t("under_rule_subject")}</span></div>` : "";
  /* THE SUBJECT'S OWN PROGRESS IS REACHED FROM THE SUBJECT, NOT FROM THE BAR. The owner, 1 January 2027:
     «تقدمي في المواد» - progress in the subjects - and then «غير كدا لا». So the entry sits in this page's header,
     it carries this subject's own numbers rather than a global percentage, and it opens a screen scoped to this
     subject. The bar no longer carries a progress destination at all. */
  const pctDone = st.total ? Math.round((st.done / st.total) * 100) : 0;
  return `<div class="hd prog-head">${backCtl("subjects")}<div><h1>${tt(s.name)}</h1></div>
    <button class="hd-act prog-act" data-go="progress/${s.id}" aria-label="${escA(t("progress"))}">${I.chart}<span>${pctDone}%</span></button></div>
  ${hero}
  <div class="second one">
  ${s.units.map((u) => `<div class="unit"><h3 class="unit-h">${tt(u.title)}</h3>
    ${u.lessons.map((l, i) => {
      const d = lessonDone(l);
      const got = Object.keys((state.progress[l.id] || {}).ex || {}).length;
      return `<button class="les ${d === 1 ? "done" : ""}" data-go="lesson/${l.id}">
        ${d === 1 ? `<span class="no">✓</span>` : ""}
        <span class="tt"><b dir="${tdir(l.title)}">${tt(l.title)}</b><small>${cnt(l.ex.length, "exercise")} · ${cnt(l.mins, "minute")}${got ? " · " + got + " " + t("answered") : ""}</small>
          <span class="bar" style="height:3px;margin-top:6px"><i style="width:${Math.round(d * 100)}%"></i></span></span>
        <span class="go">${fwdArrow()}</span></button>`;
    }).join("")}</div>`).join("")}
  </div>
  ${refSection(s)}`;
}

/* THE LESSON'S NEXT ACTION IS AN EXERCISE, NOT A LESSON. On this screen the question "what do I do now" has
   one answer until the exercises are done: the next one without an answer. When they are all answered it
   becomes the next lesson in the subject, and when there is no next lesson it says so. Same shape as the room
   and المواد - a label, one line, one action - because it is the same design, and a different question,
   because this is a different screen. */
function lessonAction(l, p) {
  const ex = p.ex || {};
  const idx = l.ex.findIndex((_, i) => !ex[i]);
  if (idx >= 0) {
    const e = l.ex[idx];
    const subj = (window.CONTENT.subjects.find((x) => x.id === l.subject) || {}).name;
    return { k: tt(subj || l.subject) + " · " + (idx + 1) + "/" + l.ex.length,
             t: t("lesson_step").replace("{n}", String(idx + 1).padStart(2, "0")),
             m: tt(e.q),
             a: t("open_ex"), jump: idx };
  }
  const list = lessonList().filter((x) => x.subject === l.subject);
  const at = list.findIndex((x) => x.id === l.id);
  const next = at >= 0 ? list[at + 1] : null;
  if (next) {
    return { k: t("lesson_done") + " · " + tt(l.title), t: tt(next.title),
             m: cnt(next.mins, "minute") + " · " + cnt(next.ex.length, "exercise"),
             a: t("next_lesson"), go: "lesson/" + next.id };
  }
  return { k: t("lesson_done"), t: tt(l.title), m: t("all_done"), a: t("back"), go: "subject/" + l.subject };
}
function lessonHero(l, p, back) {
  const n = lessonAction(l, p);
  return `<section class="hero hero-band">
    <div class="hero-main">
      ${back || ""}
      <div class="hero-k">${n.k}</div>
      <h2 class="hero-t" dir="${tdir(n.t)}">${n.t}</h2>
      ${n.m ? `<div class="hero-m" dir="${state.lang === "ar" ? "rtl" : "ltr"}"><span dir="auto">${n.m}</span></div>` : ""}
      <div class="hero-act"><button class="hero-btn" ${n.jump !== undefined ? `data-jump="${n.jump}"` : `data-go="${n.go}"`}>${n.a}</button></div>
    </div>
    <aside class="hero-side">
      <div class="hs"><b>${Object.keys(p.ex || {}).length}<span>/${l.ex.length}</span></b><small>${t("ex_solved")}</small></div>
      <div class="hs"><b>${l.mins}</b><small>${unit(l.mins, "minute")}</small></div>
    </aside>
  </section>
  <div class="fold"><span>${t("under_rule_lesson")}</span></div>`;
}

function viewLesson(id) {
  const l = getLesson(id);
  if (!l) return `<div class="empty">${t("err_lesson")}</div>`;
  const p = state.progress[id] || { ex: {} };
  /* THE EXPLANATION COMES FIRST, THEN THE EXERCISES. It was the other way round in the DOM, so on a phone the
     student met the questions before the text that answers them and the lesson read as a quiz with a footnote.
     His words on 2026-12-23: «الشاشة اللي بتوضيح زبالة ... كأن مفيش شرح» - the screen has to have room for real
     explanation, examples and exercises, and on a phone the order is what decides which of them is seen.
     (This note sits here, outside the template, because the first attempt put it inside the backticks and it was
     rendered on the screen as part of the lesson.) */
  /* THE LESSON GETS THE ROW THE SUBJECT PAGE HAS. It opened on a back arrow and then a slim header was inserted for the
     avatar alone, so the top of the screen was two orphaned things on two lines. One row now: the back control at the
     start edge, the avatar at the end edge, on the same line - and the hero below it keeps its own rhythm.
     THE TWO CHIPS GO WITH IT. 6 تمارين and 12 دقيقة repeated the stats row above them, which is the same fault he
     pointed at on the subject page: one number in two places, neither explaining the other. The stats carry progress,
     so the chips go. */
  /* THE STRAY DIGIT BESIDE الشرح IS GONE, and the note lives here rather than inside the template, because a note
     inside it renders on the screen - this file has made that mistake once already. It was a bare count of the
     lesson's content blocks: not a step, not a count a student can act on. */
  return `<div class="hd">${backCtl(`subject/${l.subject}`)}</div>
  ${lessonHero(l, p)}
  <div class="second one">
  <div class="les-hd"><h2 dir="${tdir(l.title)}">${tt(l.title)}</h2>
    <div class="goal"><b>${t("goal")}:</b> ${tt(l.goal)}</div>
  </div>
  <div class="lgrid"><div class="lbody">
  <div class="sect-h lb-h"><h2>${t("lesson_body")}</h2></div>
  ${l.blocks.map((b) => {
    if (b.t === "p") return `<div class="blk"><p class="p-en" dir="ltr">${b.en || ""}</p>${b.ar ? `<p class="p-ar" dir="rtl">${bidi(b.ar)}</p>` : ""}</div>`;
    if (b.t === "words") return `<div class="blk"><div class="words">${b.items.map(([en, ar]) => `<div><b>${en}</b><span>${ar}</span></div>`).join("")}</div></div>`;
    if (b.t === "ex") {
      /* the raw text, line for line, exactly as the author wrote it - Arabic lines with Latin code inside them included */
      const raw = b.lines.map((x) => [x.en || "", x.ar || ""].filter(Boolean).join("\n")).join("\n");
      return `<div class="ex"><span class="lbl">${t("example")}</span><button class="cp" data-cp="${escA(JSON.stringify(raw))}" aria-label="${t("copy")}" title="${t("copy")}">${t("copy")}</button>${b.lines.map((x, i) => `<div class="exli"><span class="n">${i + 1}</span><div>${x.en ? `<p class="p-en" dir="ltr">${x.en}</p>` : ""}${x.ar ? `<p class="p-ar" dir="rtl">${bidi(x.ar)}</p>` : ""}</div></div>`).join("")}</div>`;
    }
    if (b.t === "note") return `<div class="note"><span class="lbl">${t("note")}</span>${tt(b)}</div>`;
    if (b.t === "tbl") return `<div class="blk"><table class="tbl"><thead><tr>${b.head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    return "";
  }).join("")}
  </div><div class="lex">
  <section class="sect" style="margin-top:0"><div class="sect-h"><h2>${t("exercises")}</h2><span>${Object.keys(p.ex || {}).length}/${l.ex.length}</span></div>
    ${l.ex.map((e, i) => exerciseHtml(l.id, e, i, p.ex && p.ex[i])).join("")}
  </section></div>
  </div>`;
}

/* THE CORRECT ANSWER IS NOT ALWAYS THE FIRST ONE. His words, 26 December 11:32: «كل الاختيارات الصحيحة بتكون في أول
   اختيار ودا خطأ» - every correct answer is the first option, and that is wrong. The stored data has a: 0 on all 189
   choice exercises, so the render order was the stored order and the answer sat first every time.

   The shuffle is at render time and never touches the stored data: the answer stays bound to the option (data-opt keeps
   the STORED index and the grader compares that, so a shuffled render still marks the right option), and the order is
   drawn once per question per page life and then held - an order that changed under the student's finger between two
   paints would move the option he was about to press. */
const optionOrder = new Map();
function orderFor(key, n) {
  const have = optionOrder.get(key);
  if (have && have.length === n) return have;
  const a = [];
  for (let k = 0; k < n; k++) a.push(k);
  for (let k = n - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); const tmp = a[k]; a[k] = a[j]; a[j] = tmp; }
  optionOrder.set(key, a);
  return a;
}

function exerciseHtml(lessonId, e, i, done) {
  const head = `<div class="qn">${String(i + 1).padStart(2, "0")}</div><div class="qh" dir="${tdir(e.q)}">${tt(e.q)}</div>`;
  if (e.type === "task") {
    const key = lessonId + ":" + i;
    return `<div class="exq" data-ex="${key}" data-task="1">${head}
      <div class="simwrap">${window.SIM.html(e, key, state.lang, done)}</div>
      <div class="why" ${done ? "" : "hidden"}><b style="color:var(--accent)">${t("correct")}</b> — ${tt(e.why)}</div></div>`;
  }
  if (e.type === "choice") {
    return `<div class="exq" data-ex="${lessonId}:${i}">${head}
      <div class="opts">${orderFor(lessonId + ":" + i, e.opts.length).map((k) => `<button class="opt ${done && k === e.a ? "ok" : ""}" data-opt="${k}"><span class="mk">✓</span><span>${e.opts[k]}</span></button>`).join("")}</div>
      <div class="why" ${done ? "" : "hidden"}><b style="color:var(--accent)">${t("correct")}</b> — ${tt(e.why)}</div></div>`;
  }
  return `<div class="exq" data-ex="${lessonId}:${i}">${head}
    <div class="fill"><input data-fill placeholder="${t("your_answer")}" aria-label="${escA(t("your_answer"))}" ${done ? "disabled" : ""}><button data-check>${t("check")}</button></div>
    <div class="why" ${done ? "" : "hidden"}><b style="color:var(--accent)">${t("correct")}</b> — ${tt(e.why)}</div></div>`;
}


/* THE SUBJECT'S PROGRESS, AND ONLY A SUBJECT'S. Until 1 January 2027 this screen was global - every subject as a
   row, every finished lesson under them - and it had its own destination in the bar. The owner's rule («تقدمي في
   المواد ... غير كدا لا») makes it the subject's: reached from the subject's header, counting that subject's lessons,
   exercises and minutes, and listing that subject's finished lessons. Nothing in the app reaches a global progress
   screen any more, so the global shape is gone rather than left as a screen with no door. */
function viewProgress(id) {
  const s = (window.CONTENT.subjects || []).find((x) => x.id === id);
  if (!s) {
    /* A progress route with no subject is a link from an older build or a typed address. It says what it needs
       and offers the subjects, rather than drawing a percentage about nothing. */
    return `<div class="hd prog-head">${backCtl("subjects")}<div><h1>${t("progress")}</h1></div></div>
      <section class="card"><div class="empty">${t("progress_pick")}</div>
      <button class="btn ghost" data-go="subjects">${t("nav_subjects")}</button></section>`;
  }
  const d = subjDetail(s);
  const st = subjectStats(s);
  const doneAll = (s.units || []).flatMap((u) => u.lessons).filter((l) => lessonDone(l) === 1);
  const o = { done: st.done, total: st.total, exDone: d.exDone, exTotal: d.exTotal, minsLeft: d.minsLeft };
  /* DIRECTION 2 ON A PROGRESS SCREEN: the number that answers "how far am I" at the top with the one thing
     worth doing next, and the whole record under the rule. A progress screen has no task of its own, so its
     action is the honest one: continue what is unfinished, or say plainly that nothing is. */
  const target = (typeof resumeTarget === "function") ? resumeTarget() : null;
  const pct = o.total ? Math.round((o.done / o.total) * 100) : 0;
  const hero = `<section class="hero hero-band subj-hero">
    <div class="hero-main">
      <div class="hero-k">${escH(t("progress_hint"))}</div>
      <h2 class="hero-t">${pct}%</h2>
      <div class="hero-m" dir="${state.lang === "ar" ? "rtl" : "ltr"}">${o.done} ${t("of")} ${cnt(o.total, "lesson")} · ${o.exDone} ${t("of")} ${cnt(o.exTotal, "exercise")}</div>
    </div>
    <aside class="hero-side">
      <div class="hs"><b>${o.minsLeft}</b><small>${t("mins_left")}</small></div>
    </aside>
  </section>
  <div class="fold"><span>${t("under_rule_progress")}</span></div>`;
  const CHEV = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M15 5 L8 12 L15 19"/></svg>`;
  /* THE RECORD IS A LIST OF ROWS, the same shape المواد has: one surface on the screen (the percentage), then the
     subjects as rows and the finished lessons as rows under the same hairlines. The cards carried a bar, the unit
     breakdown and two buttons each, which is six repeats of chrome on a screen whose whole job is one number. The
     units still exist - they are on the subject screen, where a unit is something you can act on. */
  /* NO ACTION ON A PROGRESS SCREEN, and that is the rule working rather than failing. At most one action means at most
     one; «كمّل» on المواد means continue the lesson he is in, which is a real next step, and the same button here would
     repeat another screen's verb in the most prominent place on a screen that is a report. Every row already opens
     what it counts, so the report has nothing to do that the rows cannot. This is the first screen where the answer to
     "what is the one action" is "there isn't one", and the header says only what the screen is. */
  return `<div class="hd prog-head">${backCtl(`subject/${s.id}`)}<div><h1>${tt(s.name)}</h1></div></div>
  ${hero}
  <div class="second one">
  <section class="sect srows lead">
  ${(s.units || []).map((u) => {
    const uDone = u.lessons.filter((l) => lessonDone(l) === 1).length;
    return `<div class="srow" style="cursor:default">
      <div class="tx">
        <b dir="auto">${tt(u.title)}</b>
        <small dir="${state.lang === "ar" ? "rtl" : "ltr"}">${uDone} ${t("of")} ${cnt(u.lessons.length, "lesson")}</small>
      </div>
      <span class="pct">${u.lessons.length ? Math.round((uDone / u.lessons.length) * 100) : 0}%</span>
    </div>`;
  }).join("")}</section>
  <section class="sect"><div class="sect-h"><h2>${t("lessons_done")}</h2><span>${doneAll.length}</span></div>
    <div class="srows plain">
    ${doneAll.length ? doneAll.map((l) => `<div class="srow" data-go="lesson/${l.id}">
      <span class="ic done-ic" aria-hidden="true">✓</span>
      <div class="tx"><b dir="${tdir(l.title)}">${tt(l.title)}</b><small>${cnt(l.ex.length, "exercise")} · ${cnt(l.mins, "minute")}</small></div>
      <span class="srow-go" aria-hidden="true">${CHEV}</span>
    </div>`).join("")
      : `<div class="srow" style="cursor:default"><div class="tx"><b style="font-weight:600;color:var(--txt-55)">${t("nothing_done")}</b><small>${t("nothing_done_hint")}</small></div></div>`}
    </div>
  </section>
  </div>`;
}

/* THE LEGAL ROW: two links that go somewhere. «عن التطبيق» was dropped rather than pointed at the centre's home
   page - two real links are better than three where one goes nowhere. The pages are the centre's own, written
   from this app's code, and they carry its name and its ministry licence line. A page deployment propagates, so
   a 404 in the half minute after a publish means nothing; both were read back 200 before this row was built. */
const LEGAL = {
  privacy: "https://datum-legal.pages.dev/alhayat/privacy",
  terms: "https://datum-legal.pages.dev/alhayat/terms"
};
/* ---------- the office, from the student's side ----------
   The route exists on the room worker (POST /room/<room>/office, token is the identity) and this is the screen that
   calls it: the thread as rows, a composer at the bottom, and nothing else. The staff desk's own face is not here and
   is not being designed tonight - this is the student's door, which is item 1. */
/* an error code is for the log, not for the student: every code the route can return has a sentence here */
function officeErrText(code) {
  if (code === "slow_down") return t("office_err_slow");
  if (code === "bad_text") return t("office_err_empty");
  if (code === "no_account") return t("office_err_account");
  return t("office_err_offline");
}
function viewOffice() {
  if (state.office === false) {
    return `<div class="hd"><div><h1>${t("office")}</h1></div></div>
      <section class="card"><div class="empty">${t("office_off")}</div></section>`;
  }
  const rows = (state.officeMsgs || []).map((m) => `<div class="srow om${m.from === "student" ? " me" : ""}">
    <div class="tx"><b dir="auto">${m.from === "student" ? t("office_you") : t("office_centre")}</b>
      <small dir="auto">${new Date(Number(m.at) || 0).toLocaleString(state.lang === "ar" ? "ar-EG" : state.lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "short", timeStyle: "short" })}</small>
      <em dir="auto" style="white-space:pre-wrap">${escH(m.text || "")}</em></div></div>`).join("");
  const body = state.officeMsgs === null
    ? `<div class="srow" style="cursor:default"><div class="tx"><b style="font-weight:600;color:var(--txt-55)">${state.officeErr ? escH(officeErrText(state.officeErr)) : t("office_loading")}</b></div></div>`
    : (rows || `<div class="srow" style="cursor:default"><div class="tx"><b style="font-weight:600;color:var(--txt-55)">${t("office_empty")}</b>
        <small>${t("office_empty_hint")}</small></div></div>`);
  /* A MESSENGER'S SHAPE, NOT A PAGE'S: the thread fills everything above the composer and the composer sits at the
     bottom of the screen. It was inside `.second`, which is the room's two-column band - so the thread and the composer
     became grid cells, the composer floated a third of the way down, and the empty state was drawn under the header's
     own box. One column, thread first, composer last, and the thread takes the height. */
  return `<div class="officefit">
  <div class="hd"><div><h1>${t("office")}</h1><span class="lic">${t("office_hint_student")}</span></div></div>
    <section class="sect srows plain office-thread">${body}</section>
    <section class="office-compose">
      <div class="office-row">
        <textarea id="officeText" rows="1" maxlength="2000" dir="auto" aria-label="${t("office_write")}" placeholder="${t("office_placeholder")}"></textarea>
        <button class="btn-sm quiet" id="officeSend" ${state.officeBusy ? "disabled" : ""}>${state.officeBusy ? t("office_sending") : t("office_send")}</button>
      </div>
      ${state.officeErr ? `<span class="why" style="color:var(--danger)">${escH(officeErrText(state.officeErr))}</span>` : ""}
    </section>
  </div>`;
}
async function loadOffice() {
  const token = LS.get("ah.token", null);
  if (!token) { state.officeErr = "no_account"; render(); return; }
  try {
    const r = await fetch(ROOM + "/office", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, since: 0 }) });
    const d = await r.json();
    state.officeMsgs = d && d.ok && Array.isArray(d.messages) ? d.messages : [];
    state.officeErr = d && d.ok ? null : (d && d.error) || "failed";
  } catch (e) { state.officeErr = "offline"; state.officeMsgs = []; }
  if (state.route === "office") render();
}
async function sendOffice() {
  const el = document.getElementById("officeText");
  const text = el ? String(el.value || "").trim() : "";
  const token = LS.get("ah.token", null);
  if (!text || !token || state.officeBusy) return;
  state.officeBusy = true; state.officeErr = null; render();
  try {
    const r = await fetch(ROOM + "/office", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, text }) });
    const d = await r.json();
    if (d && d.ok) { state.officeMsgs = null; await loadOffice(); }
    else state.officeErr = (d && d.error) || "failed";
  } catch (e) { state.officeErr = "offline"; }
  state.officeBusy = false;
  if (state.route === "office") render();
}
/* NO LEGAL LINES INSIDE AN APP. His rule, 12 December: "مفيش سطور خصوصية وشروط جوه أي تطبيق". The two buttons that
   sat at the foot of settings opened the policy pages in a browser; the pages stay live at their own addresses, because a
   store or a legal page may need them, but the row inside the program goes. A link to a policy belongs on the site. */
function viewSettings() {
  const c = state.colour;
  const upTxt = state.banner ? `${t("update_ready")} · ${state.banner.version}`
    : state.updateState === "blocked" ? t("upd_key_title")
    : state.updateState === "checking" ? t("check_updates") + "…" : t("up_to_date");
  /* DIRECTION 2 ON A SETTINGS SCREEN: the thing at the top is the student's own account, because it is the one
     thing here that is his, and the one action is the one people actually come for. When an update is waiting,
     that is the action instead - it is the only thing on this screen with a deadline. Everything else - theme,
     language, colour, version, about - is under the dashed rule, where settings belong: a list of choices, not
     a list of things shouting. */
  const nm = (LS.get("ah.name", "") || "").trim();
  const upd = !!state.banner;
  const hero = `<section class="hero hero-band">
    <div class="hero-main">
      <!-- the update is said ONCE, by the notice, and the action is in the header. This block is the account, which is
           the thing on this screen that is his; it used to become a second, larger copy of the update sentence. -->
      <div class="hero-k">${escH(t("account"))}</div>
      <h2 class="hero-t" dir="auto">${escH(nm || t("guest"))}</h2>
    </div>
  </section>
  `;
  /* the screen's one action is in the header, like المواد and تقدمي; it is the update when one is waiting, because
     that is the only thing here with a deadline, and the picture otherwise, because that is what people come for */
  return `<div class="hd"><div><h1>${t("settings")}</h1></div>
    ${upd ? `<button class="hd-act upd" id="heroUpdate">${escH(t("update_now"))}</button>` : ""}</div>
  ${hero}
  <div class="second one">
  ${picCard()}
  <section class="sect setlist">
    <div class="row"><div class="tx"><b>${t("theme")}</b><small>${t("theme_hint")}</small></div>
      <div class="seg" style="width:300px"><button data-theme="system" class="${state.theme === "system" ? "on" : ""}">${t("theme_system")}</button><button data-theme="light" class="${state.theme === "light" ? "on" : ""}">${t("theme_light")}</button><button data-theme="dark" class="${state.theme === "dark" ? "on" : ""}">${t("theme_dark")}</button></div></div>
  </section>
  <section class="sect setlist">
    <div class="row"><div class="tx"><b>${t("booklook")}</b><small>${t("booklook_hint")}</small></div>
      <div class="seg wrap" style="width:auto">${bookLookButtons()}</div></div>
  </section>
  <section class="sect setlist">
    <div class="row"><div class="tx"><b>${t("lang")}</b><small>${t("lang_hint")}</small></div>
      <div class="seg" style="width:198px">${LANGS.map((l) => `<button data-lang="${l}" class="${state.lang === l ? "on" : ""}">${t(l)}</button>`).join("")}</div></div>
  </section>
  <section class="sect setlist">
    <div class="row"><div class="tx"><b>${t("cycle")}</b><small>${c.mode === "cycle" ? t("cycle_hint") : t("pick_pauses_cycle")}</small></div>
      <div class="sw ${c.mode === "cycle" ? "on" : ""}" id="cycleSw"><i></i></div></div>
    <div class="row" style="border-bottom:0;display:block">
      <b style="font-size:13px;color:var(--ink-text)">${t("pick_colour")}</b>
      <small style="display:block;font-size:11px;color:var(--txt-55);margin-top:2px">${t("pick_colour_hint")}</small>
      <div class="swatches">${COLOURS.map((p, i) => `<button class="sw2 ${(c.mode === "cycle" ? i === curIdx() : c.pick === p.id) ? "on" : ""}" data-colour="${p.id}">
        <span class="dot" style="background:hsl(${p.h} ${p.s}% ${p.l}%);color:hsl(${p.h} ${p.s}% ${p.l}%)"></span><span>${state.lang === "ar" ? p.ar : p.en}</span></button>`).join("")}</div>
    </div>
  </section>
  <section class="sect setlist">
    <div class="row"><div class="tx"><b>${t("version")}</b><small>${upTxt}</small></div><span class="v" id="verLabel">${APP_VERSION}</span></div>
    <div class="row" style="border-bottom:0"><div class="tx"><b>${t("check_updates")}</b><small>${t("update_available_hint")}</small></div>
      <button class="go" id="checkBtn">${t("check_now")}</button></div>
  </section>
  <section class="sect setlist">
    <div class="row"><div class="tx"><b>${t("about_name")}</b><small>${t("licence")}</small></div><img class="cmark sm" src="brand/alhayat-mark-148.png" alt=""></div>
  </section>
  ${state.avatars && !state.profile ? avatarSheet() : ""}
  ${state.cam && !state.profile ? camSheet() : ""}
  ${state.office ? `<section class="sect setlist"><div class="srow" data-go="office">
    <div class="tx"><b>${t("office")}</b><small>${t("office_hint_student")}</small></div>
    <span class="srow-go" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M15 5 L8 12 L15 19"/></svg></span>
  </div></section>` : ""}
  <section class="sect setlist" id="diagBlock">
    <div class="row" style="border-bottom:0;display:block">
      <b style="font-size:13px;color:var(--ink-text)">${escH(t("diag"))}</b>
      <small style="display:block;font-size:11px;color:var(--txt-55);margin-top:2px">${escH(t("diag_hint"))}</small>
      <pre class="diag" id="diagLine" dir="ltr">${escH(diagLine())}</pre>
      <button class="btn-sm ghost" id="diagCopy">${escH(t("diag_copy"))}</button>
    </div>
  </section>
  </div>`;
}

/* THE HONEST SCREEN FOR A ROUTE THAT DID NOT DRAW. It names the route, says what went wrong, and gives a way back
   to the room. It is a string, so it cannot itself fail to render. */
function viewRouteFailed(route, why) {
  const r = escH(String(route || "?"));
  const w = escH(String(why || ""));
  return `<div class="pn" style="padding:28px 18px;text-align:center;line-height:1.9" dir="auto">`
    + `<div style="font-size:17px;font-weight:700;margin-bottom:6px">الشاشة «${r}» مش راضية تترسم.</div>`
    + `<div style="opacity:.7;font-size:12.5px;word-break:break-word">${w}</div>`
    + `<a href="#/room" style="display:inline-block;margin-top:16px;padding:11px 20px;border-radius:12px;`
    + `background:var(--accent,#2ea3a3);color:#04121a;font-weight:700;text-decoration:none">الغرفة / Room</a>`
    + `</div>`;
}

/* THE SCREENS THAT DRAW WITHOUT THE COURSE. Everything else waits for it when it is not here yet: the default is
   wait, not throw, so a screen added later that reads the course is covered without anyone remembering to add it
   to a list. Each name here was read: none of these builders touches window.CONTENT. */
const NO_COURSE_ROUTES = { welcome: 1, tools: 1, tool: 1, settings: 1, code: 1, books: 1 };

function viewWaiting() {
  /* NOT AN ERROR, AND NOT THE DOOR. The course is a file this page fetches; until it is here a screen made of it
     has nothing to draw. The two things this app used to do instead were both untrue: a crash screen naming a route
     as broken, and the door, which reads as «you are signed out». This says the one thing that is actually true. */
  return `<div class="pn" style="padding:28px 18px;text-align:center;line-height:1.9" dir="auto">`
    + `<div style="font-size:16px;font-weight:700;margin-bottom:6px">${escH(t("ws_loading_course"))}</div>`
    + `<div style="opacity:.7;font-size:12.5px">${escH(t("door_slow_t"))}</div>`
    + `</div>`;
}

function viewWelcome() {
  /* ONE DOOR. This offered three at once - sign in, new account, and enter the room - over two fields, and
     he looked at it and said people will not know how to get in. His instruction was that a student enters
     immediately, not that he picks a route first: so the two fields and one button, and the button decides.
     A name and PIN that match an account sign in; a name that has no account yet creates one and signs in.
     There is no second confirmation screen, and the room is the next screen rather than a button here. */
  /* DIRECTION 2 AT THE DOOR: one action, and it is the only thing above the line. The door already had one
     button, but it also carried the licence and the forgot-PIN line inside the same card, so three different
     kinds of thing sat at the same weight on the first screen of the program. The fields and the button are the
     action; the licence and the way back in when the PIN is forgotten are under the rule, where a person looks
     for them once and does not need them while entering. */
  return `<div class="wel">
    <div class="wel-h"><img class="cmark" src="brand/alhayat-mark-148.png" alt=""><h1>الحياة</h1></div>
    ${state.contentState === 'slow' ? `<section class="coursestate" id="doorSlow">
      <b>${t("door_slow_t")}</b><span>${t("door_slow_m")}</span>
      <button class="btn-sm" id="doorRetry">${t("door_retry")}</button></section>` : ""}
    ${state.contentState === 'failed' ? `<section class="coursestate" id="doorOffline">
      <b>${t("door_offline_t")}</b>
      <span>${t("door_offline_m")}</span>
      <button class="btn-sm" id="doorRetry">${t("door_retry")}</button></section>` : ""}
    <section class="hero hero-band wel-hero">
      <div class="hero-main">
        <div class="hero-k">${t("enter_k")}</div>
        <div class="card wel-card">
          <input id="nameIn" class="namein" placeholder="${t("name_ph")}" aria-label="${escA(t("name_label"))}" maxlength="40" autocomplete="username">
          <input id="pinIn" class="namein" placeholder="${t("pin_ph")}" aria-label="${escA(t("pin_label"))}" inputmode="numeric" maxlength="8" autocomplete="current-password">
          <div class="why" id="nameErr" hidden></div>
          <button class="btn" id="nameBtn">${t("enter")}</button>
        </div>
      </div>
    </section>
    <div class="fold"><span>${t("under_rule_door")}</span></div>
    <div class="second one">
      <section class="card"><div class="row" style="border-bottom:0"><div class="tx"><b>${t("forgot_pin_t")}</b><small>${t("forgot_pin_body")}</small></div></div></section>
      <section class="card"><div class="row" style="border-bottom:0"><div class="tx"><b>${t("about_name")}</b><small>${t("licence")}</small></div><img class="cmark sm" src="brand/alhayat-mark-148.png" alt=""></div></section>
    </div>
  </div>`;
}
/* THE DOOR IS LOCAL. Registration used to be a server call, so a slow connection blocked the way in and a
   student who could not reach the server was told "الشبكة ضعيفة" and left outside - which he reported from a
   student's own words. His rule is that a student enters immediately and the room is always open, so the name
   and PIN are written on the device and the student is in the room in the same press, with no server call in
   the path. The account syncs when there is a connection, on the first request that has one. */
async function submitName() {
  const name = (document.getElementById("nameIn").value || "").trim();
  const pin = (document.getElementById("pinIn").value || "").trim();
  const err = document.getElementById("nameErr");
  const fail = (msg) => { err.hidden = false; err.textContent = msg; };
  if (name.length < 2) return fail(t("name_short"));
  if (!/^[0-9]{4,8}$/.test(pin)) return fail(t("pin_bad"));
  LS.set("ah.name", name);
  LS.set("ah.pending", { name: name, pin: pin });
  state.progress = state.progress || {};
  go("room");
  syncAccount();
}

/* The sync, quiet and retried. Called from the door and from every connect, so a student who entered with no
   connection is synced by the first request that has one - not by a timer and not by asking him to press
   anything. A refusal the server makes about the NAME is told to the student inside the app; a failure to
   reach the server at all is not a message at all, it is just left pending for next time. */
let syncingAccount = false;
async function syncAccount() {
  const pend = LS.get("ah.pending", null);
  if (!pend || !pend.name || !pend.pin || syncingAccount) return;
  syncingAccount = true;
  try {
    const post = (mode) => fetch(ROOM + "/account", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: pend.name, pin: pend.pin, mode: mode }) }).then((r) => r.json());
    let d = await post("login");
    if (!d.ok && d.error === "no_account") d = await post("create");
    /* THE MODE THAT WON IS THE ONE THAT IS ASKED ABOUT. This read a bare `mode`, which is defined nowhere in this
       function, so the first line of the success branch threw a ReferenceError and the catch below swallowed it:
       the account was created on the server and the device never stored its token. Measured on the served page
       1.5.254 - every sign-in answered ok, ah.token stayed null, and الشات told a signed-in student to sign in. */
    const created = d && d.created === true;
    if (d.ok) {
      /* a brand-new account is asked for its picture here, where it registered - not in a settings screen it has to
         find. The account that already exists is not asked again: this is the create path only. */
      if (created && !LS.get("ah.pic", null) && !LS.get("ah.picAsked", false)) state.picAsk = true;
      LS.set("ah.token", d.token);
      LS.set("ah.pending", null);
      LS.set("ah.name", d.name);
      state.role = d.role === "admin" || d.role === "teacher" ? d.role : "student";
      LS.set("ah.role", state.role);
      state.office = !!d.office;
      LS.set("ah.office", state.office);
      state.progress = d.progress || state.progress || {};
      if (d.view && typeof d.view === "object") { state.view = mergeView(state.view, d.view); LS.set("ah.view", state.view); }
      LS.set("ah.progress", state.progress);
      adoptPic(d.pic, d.picAt);
      connect();
      if (state.route === "room") render();
    } else if (d.error === "taken" || d.error === "wrong_pin") {
      /* TWO STUDENTS PICKED THE SAME NAME WHILE OFFLINE. The server decides, the student is told which name is
         theirs, and nobody is merged or dropped - and the entry that already happened is not undone. */
      LS.set("ah.pending", null);
      LS.set("ah.clash", pend.name);
      toast(t("name_clash"));
    }
  } catch (e) {
    /* no connection: the account stays pending and the next request tries again */
  }
  syncingAccount = false;
}

/* Declared, because it was read here and defined nowhere: every go() on a signed-in device threw a
   ReferenceError in pushProgress, which aborted navigation before state.route was set. A fresh install
   never noticed, because pushProgress returns before touching the timer when there is no token. */
let pushTimer = null;
function pushProgress() {
  const token = LS.get("ah.token", null);
  if (!token) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    fetch(ROOM + "/progress", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, progress: state.progress, view: state.view }) }).catch(() => {});
  }, 700);
}

/* THE CODE SCREEN OWNS THE FILES. He said it plainly: files belong to the code, not to the room - a room-level
   files list or panel goes, and this screen's own column (الملفات, ملف+ مجلد+ بحث تشغيل) is the only place a
   file is listed and opened. So the column, its tabs, its editor and its console are mounted here, and the room
   no longer hands them a host. The single-file editor that used to live on this screen is gone with them: two
   editors over the same files is how a screen ends up disagreeing with itself about which file is open. */
function viewCode() {
  /* THE LANGUAGE IS CHOSEN AT THE TOP, AND IT IS THE LANGUAGE THAT RUNS. He asked for it in those words
     («والمفروض في الكود اختار اللغة اللي هشتغل بيها من فوق زي قسم الغرفة»). The control sits on the header's
     trailing edge, where a screen's own selector belongs, and choosing one opens (or makes) the file of that
     language and makes it the active file - so the run button, the "where it runs" line and the editor all
     follow the choice instead of a remembered value beside it. */
  const cur = window.WS && window.WS.currentLang ? window.WS.currentLang() : "";
  const list = (window.CODE && window.CODE.L) || [];
  const opts = list.map((l) => `<option value="${escH(l.id)}"${l.id === cur ? " selected" : ""}>${escH(l.name)}</option>`).join("");
  /* THE RUN CONTROL SITS BESIDE THE LANGUAGE, AND THE LANGUAGE IS UNTOUCHED. He asked for every language side by
     side at 09:04 («والافضل أن اللغات تكون كلها جنب بعض زي اللي في الغرفة») and then said the selector as it is is
     better («واختيار اللغة يكون زي ما هو افضل ومكان زر التشغيل يكون جمب اختيار اللغة») - so the picker is exactly the
     control it was, in the same place, and the change is the button beside it: the run control moves out of the files
     column, where it was the third button under «+ ملف» and «+ مجلد», and becomes the glass pane the product uses for
     a surface you look through. Same id, so workspace.js's wire() finds it wherever it is drawn and run() adds .busy. */
  const act = (window.WS && window.WS.state ? window.WS.state().active : "") || "";
  const runBtn = `<button class="run-glass" id="wsRun"${act ? "" : ' disabled aria-disabled="true"'}
      title="${act ? t("run") : t("ws_no_file")}" aria-label="${act ? t("run") : t("ws_no_file")}">${I.play}</button>`;
  /* THE HEADER IS BACK TO THE LAYOUT HE CHOSE, AND THE THREE CONTROLS ARE WHERE THEY WERE. Measured 2026-12-25: he
     said plainly that the thing that moved is the run button, the language picker and the file tabs. The move was
     2b099fa091, which put the tab strip into this header row beside the picker and the run control and pushed the title
     below them. That is undone: the title and its hint are the header's own left side, the picker and the run control
     sit at its trailing edge, and the open files are tabs inside the code area again, where the workspace draws them.
     The run control is written BEFORE the picker so that, in the page's right-to-left row, it lands to the picker's
     right - his words: the run button belongs beside the language picker but on its right, language first then run. */
  /* HIS SCREEN, NOT A THIRD DESIGN FOR IT. 1.5.251 (eb6a3362) is the last code screen he accepted, and its header is
     the title alone with the picker and the run control at the trailing edge - no hint line under the title, no third
     control. The explanation he never asked for, and the version that put its button in the header (1.5.265) is the one
     he rejected twice tonight. It comes back as a control INSIDE the editor's own toolbar, which costs no row until it
     is pressed, and its panel opens over the editor rather than under it. */
  return `<div class="codefit"><div class="hd"><div><h1>${t("nav_code")}</h1></div>
    <div class="code-tools">
      ${runBtn}
      ${list.length ? pickerHTML("codeLang", "lang-pick", list.map((l) => ({ v: l.id, label: l.name })), cur, t("code_lang")) : ""}</div></div>
  <div id="wsHost"></div>
  <!-- THE LIVE CARD IS NOT ON THIS SCREEN. It was the panel that sat under the editor in 1.5.265 and took the code
       area's height, which is the thing he rejected. The explanation he asked for is the sheet the toolbar control
       opens - one surface, over the editor, closed by default and never remembered (state.explainOpen starts false on
       every load). The card stays in the markup, hidden, because paintLive() fills it as he types and the sheet's
       "الملف كله" tab reads the same words; showing it is what changed. -->
  <section class="card live live-over" id="liveCard" hidden>
    <div class="live-h">
      <b>${escH(t("live_t"))}</b><span class="live-hint">${escH(t("live_hint"))}</span>
      <button class="btn-sm ghost" id="liveMore">${escH(t("live_more"))}</button>
    </div>
    <p class="live-sum" id="liveSum"></p>
    <div class="live-vars" id="liveVars"></div>
    <div class="live-body" id="liveBody"></div>
  </section></div>`;
}

/* THE CLASSROOM, ON A COMPUTER. On the phone this is a native screen (ClassroomScreen.java) that serves the
   packaged classroom.html inside the app's own chrome and gives it a way back. The computer had neither: the
   file was in the package from 1.5.79 and nothing opened it, so the lessons engine the students already know
   was bytes on a disk. This is the same screen in the page's own view layer - the app's header, the app's
   back, the engine in a frame between them - not a second design for it.

   The lessons are Arabic, and that is not a defect to patch over: the header says so in whichever language
   the shell is in, which is what makes a shell in English with Arabic lessons read as deliberate.

   Whether the file is there is asked, not assumed. On the served page there is no classroom.html (the build
   fetches it into the package from its own host), so the entry is drawn only where the bytes are - a door
   that opens on "not found" is the dead link he named. A probe that cannot answer at all (a file:// origin,
   which is how the package loads) counts as present: that is the case that carries the file. */
function viewClassroom() {
  if (state.classroom === false) {
    return `<div class="classfit"><div class="hd"><div><h1>${t("classroom")}</h1></div></div>
      <section class="card"><div class="empty">${t("classroom_missing")}</div>
      <button class="btn ghost" data-go="subjects">${t("classroom_back")}</button></section></div>`;
  }
  return `<div class="classfit"><div class="hd"><div><h1>${t("classroom")}</h1></div>
    <button class="btn" style="width:auto;margin:0;padding:8px 14px" data-go="subjects">${t("classroom_back")}</button></div>
    <iframe id="classFrame" src="classroom.html?embed=1" title="${t("classroom")}" loading="eager"
      onerror="try{document.getElementById('classFrame').outerHTML='<div class=\'empty\'>'+window.I18N[document.documentElement.lang].classroom_missing+'</div>'}catch(e){}"></iframe></div>`;
}
function probeClassroom() {
  /* HEAD, not GET: the file is 900 KB and the answer needed is one bit. An answer of 404 is a no; a request
     that cannot be made at all is not a no, it is a question this origin cannot answer, and the package is
     the origin that cannot answer it - so null stays "draw the entry". */
  /* THE FRAME SAYS IT IS A FRAME. `?embed=1` is how the classroom page can tell it is inside another program's chrome
     and keep its own status lines to itself. It is a request, not a fix: the classroom page currently raises a toast
     that reads «You are on the server as Student 36. Cha…» - a debug line, in English, drawn over this app's bottom
     edge - and that belongs to the classroom page's lane, recorded rather than translated or hidden here. */
  try {
    fetch("classroom.html", { method: "HEAD" }).then((r) => {
      const had = state.classroom;
      state.classroom = r.ok ? true : (r.status === 404 ? false : "unknown");
      if (had !== state.classroom && state.route === "subjects") render();
    }).catch(() => { state.classroom = "unknown"; if (state.route === "subjects") render(); });
  } catch (e) { state.classroom = "unknown"; }
}

/* The editor: a textarea he types into, with the painted copy behind it and the numbers beside it.
   The textarea keeps the caret, the selection, the undo stack and the keyboard the phone already
   knows; the copy behind it is the only thing that is coloured, so nothing about typing changed.

/* اشرح: the explainer reads the code in the editor - the selection if there is one, the whole file if
   not - and says what each line is for, in the app's own language. It is the classroom app's own
   explainer, carried over as it was, so the words are the ones the students already know; it runs in
   the page with no model call and no key, which is why it works with the phone offline. */


/* What the output panel says. The rule: after a run no panel may claim that nothing has run, and
   before one nothing may claim that something did. HTML's result is the render above, so the panel
   names it instead of contradicting it; a program that ran and printed nothing says exactly that,
   which is the only case where "nothing yet" would have been a lie dressed as an empty state. */


/* The theme: system by default, and a real choice either way. It is an attribute on <html> rather
   than a class on a subtree, so every rule in styles.css can answer to it. */
function resolvedTheme() {
  if (state.theme === "light" || state.theme === "dark") return state.theme;
  try { return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; }
  catch { return "dark"; }
}
function applyTheme() {
  const mode = resolvedTheme();
  document.documentElement.setAttribute("data-theme", mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", mode === "light" ? "#E9EDF5" : "#0F1620");
}
function setTheme(mode) {
  state.theme = mode;
  LS.set("ah.theme", mode);
  applyTheme();
/* THE READER'S MATERIAL NAMES ARRIVE WITH ITS MAP, NOT WITH THE SHELF. The Settings row draws its buttons from the
   reader's own names, and that map is fetched - so the row is drawn again once it lands, otherwise the first visit shows
   the reader's fallback labels ("مظهر 6") instead of the material's name. Measured in the light room at 1.5.231: without
   this the picker read "مظهر 6 / مظهر 7 / مظهر 8" and the shelf read "زجاج / مجلة / مصباح". */
if (window.LIB && window.LIB.load) window.LIB.load().then(() => { if (state.route === "settings") render(); }).catch(() => {});
  render();
}

/* The avatar's letter, in the interface's own alphabet. The name is stored as the person typed it,
   so an Arabic name in the English interface showed a lone ط that reads as a "b" at 36px. In the
   English interface an Arabic initial becomes the Latin letter that name starts with; in Arabic it
   stays the name's own letter. */
const AR_INITIAL = { "ا": "A", "أ": "A", "إ": "A", "آ": "A", "ب": "B", "ت": "T", "ث": "T", "ج": "J", "ح": "H",
  "خ": "K", "د": "D", "ذ": "D", "ر": "R", "ز": "Z", "س": "S", "ش": "S", "ص": "S", "ض": "D", "ط": "T", "ظ": "Z",
  "ع": "A", "غ": "G", "ف": "F", "ق": "Q", "ك": "K", "ل": "L", "م": "M", "ن": "N", "ه": "H", "و": "W", "ي": "Y",
  "ى": "Y", "ة": "H", "ء": "A" };
function initialOf(name) {
  const nm = String(name || "").trim();
  if (!nm) return "?";
  const ch = nm.charAt(0);
  if (state.lang !== "ar" && AR_INITIAL[ch]) return AR_INITIAL[ch];
  return ch;
}

/* THE AVATAR: one drawing for one identity, in one place, so the header, the room, the chat and the settings can
   never disagree about who somebody is. It is the classroom app's own avatar brought forward: the person's own
   initials in a circle whose colour is derived from the name, so two students are told apart before anyone reads a
   label - and his picture, when he has set one, in the same circle. The colour is a function of the name, not of the
   order people arrived in, so it survives a restart and looks the same on every screen and on every phone. */
function initialsOf(name) {
  const nm = String(name || "").trim();
  if (!nm) return "?";
  if (state.lang !== "ar") {
    const parts = nm.split(/\s+/).filter(Boolean).slice(0, 2);
    return parts.map((w) => AR_INITIAL[w.charAt(0)] || w.charAt(0).toUpperCase()).join("");
  }
  return nm.replace(/\s+/g, " ").slice(0, 2).toUpperCase();
}
function hueOf(name) {
  let h = 0;
  for (const ch of String(name || "?")) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}
/* `cls` is the size: sm (26), default (36), lg (64) */
function avatarHTML(name, pic, cls) {
  const nm = String(name || "").trim() || "?";
  const base = "avt" + (cls ? " " + cls : "");
  const h = hueOf(nm);
  if (pic) return `<span class="${base} has" style="--h:${h}"><img src="${escA(pic)}" alt=""></span>`;
  return `<span class="${base}" style="--h:${h}">${escH(initialsOf(nm))}</span>`;
}

/* ---------- render ---------- */
/* IS THERE A SESSION AT ALL? The name is what the door writes and what the offline registration keeps; the token is
   what the server answers to. Either one means a person is signed in on this device. Neither means nobody is. */
function signedIn() {
  return !!((window.NATIVE && window.NATIVE.name) || LS.get("ah.name", null) || LS.get("ah.token", null));
}

function render() {
  /* THE WHOLE TAIL IS THE LIBRARY'S ARGUMENT. `split("/")[1]` is a book id; a chapter is `books/23/1`, and reading
     only the second segment handed mountBooks "23" on a chapter route - so the chapter was never asked for, its HTML
     (LIB.viewChapter returns it) was never painted, and the book page stayed on the glass while the address said
     books/23/1. Measured 2026-12-27 from the walkthrough recording. Every other route here takes one segment, so the
     tail is only read by the one screen that has three. */
  const routeParts = state.route.split("/");
  const route = routeParts[0];
  const arg = routeParts[1];
  /* A SIGNED-OUT APP DOES NOT WALK BACK INTO ITS OWN SCREENS.
     Measured on the served 1.5.293, 2026-12-27: pressing تسجيل الخروج cleared the token and the name and landed on the
     door - and then the back button, a reload of the address the phone had been on, or any #/room link put the room
     straight back up, signed out, with the previous student's lesson on it and «1 في الغرفة» in the header. The door
     was only ever drawn at boot, so the session ended on one screen and the app went on answering on every other. A
     sign-out that a history entry can undo is not a sign-out. The gate is here, in the one function every route goes
     through - boot, the hash listener, every go() - so there is no path around it. */
  if (route !== "welcome" && !signedIn()) {
    state.route = "welcome";
    try { if (location.hash !== "#/welcome") location.hash = "#/welcome"; } catch (e) {}
    return render();
  }
  document.documentElement.setAttribute("data-simstyle", LS.get("ah.simstyle", "t1"));
  /* THE BUTTON SHAPE IS NOT A SETTING, 2026-12-30. He picked treatment 5 - the Lift - once, for every program,
     and it was read per user out of localStorage, so the same button was the Lift for one person and a raised
     gradient for another. His sentence that some buttons are not Lift at all is that mechanism. The value is
     fixed at 5 here; a stored ah.btns is ignored rather than migrated, so an old browser cannot repaint his
     buttons. */
  document.documentElement.setAttribute("data-btns", "5");
  const view = document.getElementById("view");
  /* A shell without its view is a shell from another build, and every line below writes into it. Returning
     here rather than throwing keeps that state where the boot can see it: drawFirstScreen finds no view, and
     says the sentence into the body instead of leaving a gradient. */
  if (!view) {
    state.renderError = { route: state.route, message: "this shell has no #view, so there is nowhere to draw" };
    return;
  }
  let html = "";
  /* A view is never left empty. Two things used to be able to do it: a route nothing matches, which
     renders "" while the nav below is drawn normally, and a builder that throws, which leaves whatever
     was there before - or nothing, on a first render. Both look identical on a phone: a blank screen
     with the nav still there, which reads as broken even when it recovers a moment later. So an empty
     result or a throw falls back to the last screen that did render, and the reason is kept for the log
     rather than shown as an invented placeholder. */
  /* A SCREEN BUILT FROM THE COURSE CANNOT BE DRAWN BEFORE THE COURSE IS HERE. Measured 2026-12-27: a cold load of
     a section link with a session in the store painted «الشاشة «room» مش راضية تترسم» and stayed there, because a
     render ran while window.CONTENT was still undefined - the boot waits for the course before its own first paint,
     but a render also comes from a timer, a hash change and a presence beat, and every one of those lands here. A
     screen that is not ready yet says so; it never reports a failure it did not have. */
  try {
    if (route === "room") html = viewRoom();
    else if (route === "subjects") html = viewSubjects();
    else if (route === "subject") html = viewSubject(arg);
    else if (route === "lesson") html = viewLesson(arg);
    else if (route === "books") html = '<div id="libRoot"><div class="empty">…</div></div>';
    else if (route === "progress") html = viewProgress(arg);
    else if (route === "settings") html = viewSettings();
    else if (route === "code") html = viewCode();
    /* THE TOOLS LIBRARY: our own utilities, drawn by tools-ui.js. Nothing leaves the device. */
    else if (route === "tools") html = window.AH_TOOLS ? window.AH_TOOLS.viewList() : "";
    else if (route === "tool") html = window.AH_TOOLS ? window.AH_TOOLS.viewTool(arg) : "";
    else if (route === "classroom") html = viewClassroom();
    else if (route === "office") html = viewOffice();
    else if (route === "welcome") html = viewWelcome();
    /* ANYTHING ELSE THAT IS NOT A SCREEN KNOWN TO DRAW WITHOUT THE COURSE WAITS FOR IT. The default is wait, not
       throw: a screen added later that reads the course is covered the day it is written, without anyone having to
       remember this list. The list names only what is known not to read it, so a wrong entry here shows a spinner
       on a screen that would have drawn, while a missing entry used to show a crash screen on a screen that only
       needed a moment. */
    else if (!NO_COURSE_ROUTES[route] && !window.CONTENT) html = viewWaiting();
  } catch (e) {
    state.renderError = { route: state.route, message: String(e && e.message || e) };
    try { console.log("render threw route=" + state.route + " " + String(e && e.message || e)); } catch (_) {}
    try { console.error("render failed for " + state.route, e); } catch {}
    /* A SCREEN THAT THREW WHILE THE COURSE IS NOT HERE HAS NOT FAILED - IT IS EARLY. Measured 2026-12-27: the room
       threw "Cannot read properties of undefined (reading 'subjects')" and the app painted a crash screen naming the
       route, when the only thing missing was a file that was still being fetched. With the course here, a throw is a
       real failure and still says so. */
    html = window.CONTENT ? "" : viewWaiting();
  }
  if (!html) {
    /* A ROUTE THAT FAILED SAYS SO, AND NEVER BORROWS ANOTHER SCREEN'S PIXELS. It used to fall back to the last
       screen that rendered - and at boot that screen is the door, so a route that threw looked exactly like being
       signed out. Measured 2026-12-25: the code route failed to draw and the frame was the door, which reads as
       "you are not signed in" when the truth is "this screen broke". The person now sees the route's own name, the
       reason, and a way back. */
    state.renderError = state.renderError || { route: state.route, message: "no view for route" };
    html = viewRouteFailed(state.route, state.renderError.message);
  } else {
    state.lastHtml = html;
    /* A SCREEN THAT DREW CLEARS THE LAST FAILURE. Measured 2026-12-27: after the crash screen was replaced by the
       real screen, state.renderError still held the old route and message, so anything that reads it later reports
       a failure that is not happening. */
    state.renderError = null;
  }
  /* WHAT WAS ACTUALLY PAINTED, AND FOR WHICH ROUTE. Measured 2026-12-25: the console said the code route neither
     threw nor drew empty, and the frame showed the door - two things that cannot both be true. This line settles
     which it is: the route, and the first thing in the markup that was put on the glass. */
  try { console.log("paint route=" + state.route + " head=" + String(html).replace(/\s+/g, " ").slice(0, 70)); } catch (e) {}
  /* THE DESTINATION BAR, PRINTED ON EVERY PAINT THE RUN ALREADY COUNTS. Two frames of the room show the bar's band
     flat dark and a tap at its centre does nothing, while the CSS puts a 64px pill at bottom 12px + --sa-b. Three
     causes look identical in a screenshot and this line tells them apart: display=none with gated in the body's
     classes is the class bug; display=flex with a rect well above the band is the inset bug and the rect prints the
     number; display=flex inside the band is a modal over it (the count is printed too). Main's line, 27 Dec 03:54. */
  try {
    var n = document.getElementById("nav");
    var r = n ? n.getBoundingClientRect() : null;
    console.log("nav state=" + (document.body.className || "-")
      + " innerH=" + Math.round(window.innerHeight)
      + " saB=" + getComputedStyle(document.documentElement).getPropertyValue("--native-sa-b").trim()
      + " saBcalc=" + getComputedStyle(document.documentElement).getPropertyValue("--sa-b").trim()
      + " display=" + (n ? getComputedStyle(n).display : "no-element")
      + " rect=" + (r ? Math.round(r.top) + ".." + Math.round(r.bottom) + " w=" + Math.round(r.width) : "none")
      + " kids=" + (n ? n.children.length : -1)
      + " modals=" + document.querySelectorAll(".modal").length);
  } catch (e) {}
  view.innerHTML = html;
  /* THE SCREEN SAYS WHICH SCREEN IT IS, SO THE STYLESHEET CAN SIZE IT. «كل شاشة تكون بحجم اكبر من كدا يغطي الشاشة» -
     every screen fills the screen. Each screen is drawn as a run of siblings directly under #view (a title row, a
     hero, the fold, then the body), so a rule cannot tell one screen from another without knowing which one it is
     looking at. One attribute answers that, and the filling rule in styles.css is written against it rather than
     against the shape of the markup, which changes per screen. */
  view.setAttribute("data-route", route);
  /* THE PROFILE SLOT IS MOUNTED ON EVERY SCREEN FROM ONE PLACE, so no screen can be the one that forgot it, and the
     avatar it draws is the same avatar the room and the settings draw. Filled before wire() so the sheet's own
     controls are wired in the same pass as everything else on the screen. */
  mountProfile(view);
  /* THE LIBRARY DRAWS ITSELF AFTER THE PAINT. Its views are async (a book is a file), so the route paints a holder
     and the reader fills it. The holder is never the screen: a book that fails to load leaves the reason in the log
     and the shelf behind it. */
  if (route === "books") mountBooks(routeParts.slice(1).join("/"));

  measureNav();
  const target = pendingScroll !== null ? pendingScroll : 0;
  view.style.scrollBehavior = "auto";
  view.scrollTop = target;
  pendingScroll = null;
  document.documentElement.dir = t("dir");
  document.documentElement.lang = state.lang;
  nav();
  wire();
  if (window.AH_TOOLS && (route === "tools" || route === "tool")) { try { window.AH_TOOLS.wire(view); } catch (e) { try { console.error("tools wire", e); } catch (_) {} } }
  wirePic();
  wirePicAsk();
  mountSheets();
  if (route === "code") { wireExplain(); wireToolsEntry(); paintLive(); }
  wireDoorRetry();
  if (!state.viewScrollBound) {
    state.viewScrollBound = true;
    document.getElementById("view").addEventListener("scroll", () => {
      const v = document.getElementById("view");
      const sec = sectionOf(state.route);
      if (sec === "welcome") return;
      state.view[sec] = { route: state.route, scroll: v.scrollTop, at: Date.now() };
    }, { passive: true });
  }
  if (route === "office" && state.officeMsgs === null && !state.officeErr) setTimeout(() => { try { loadOffice(); } catch (e) {} }, 0);
  document.body.classList.toggle("gated", route === "welcome");
  if (route === "welcome") {
    document.getElementById("nav").innerHTML = "";
    const b = document.getElementById("nameBtn");
    if (b) b.onclick = submitName;
    const i2 = document.getElementById("nameIn");
    if (i2) { i2.onkeydown = (e) => { if (e.key === "Enter") submitName(); }; i2.focus(); }
    const p2 = document.getElementById("pinIn");
    if (p2) p2.onkeydown = (e) => { if (e.key === "Enter") submitName(); };
    document.querySelectorAll("[data-mode]").forEach((m) => m.onclick = () => { state.authMode = m.dataset.mode; render(); });
  }
  drawBanner();
}

function go(r, anyway) {
  /* THE ROOM IS ALWAYS OPEN, so a course that does not arrive is not a locked door. It used to be one: the
     press asked for content.js, the load failed, the promise was swallowed, and the student sat on the door
     with nothing happening and nothing said. A failed course now opens the room, whose lessons section is the
     part that waits. `anyway` is how the retry below gets past this check once. */
  if (!anyway && needsContent(r) && !window.CONTENT) {
    ensureContent().then(() => go(r))
      .catch(() => { try { console.error("the course did not arrive; the room opens without it"); } catch (_) {} go(r, true); });
    return;
  }
  const from = sectionOf(state.route), to = sectionOf(r);
  let jump = null;
  if (to === r && from !== to) {                    // entering a section by its own nav button
    const saved = state.view[to];                   // read before the leave writes, so nothing is clobbered
    if (saved && saved.route && saved.route !== r) jump = saved;
  }
  if (from !== "welcome") { try { saveView(from); } catch (e) { try { console.error("progress push failed", e); } catch (_) {} } }  // leave the section as he left it; a push that fails must not take the tap with it
  if (jump) { r = jump.route; pendingScroll = jump.scroll || 0; }
  state.route = r;
  if (r.startsWith("lesson/")) {
    const id = r.slice(7);
    state.recent = [{ id, at: Date.now() }].concat(state.recent.filter((x) => x.id !== id)).slice(0, 6);
    LS.set("ah.recent", state.recent);
  }
  if (location.hash !== "#/" + r) location.hash = "#/" + r;
  render();
}

/* ---------- interaction ---------- */
function wire() {
  /* The room's file workspace draws itself: it owns its tree, its tabs and its editor, and it reads its own
     state, so the room hands it a host element and nothing else. Wrapped because a workspace that failed to
     wire must not take the rest of the room's controls with it - the chat and the people strip still work. */
  if (window.WS && document.getElementById("wsHost")) {
    try { WS.render(); } catch (e) { try { console.error("the workspace failed to draw", e); } catch (_) {} }
  }
  document.querySelectorAll("[data-nav]").forEach((b) => b.onclick = () => go(b.dataset.nav));
  /* the lesson's hero action goes to the exercise it names, rather than to a screen the student then has to
     search. scrollIntoView on the element the exercise already is: no new state, and a reload lands the same. */
  /* a legal link opens in the phone's browser when the shell can do that, and in a new tab otherwise */
  const hu = document.getElementById("heroUpdate");
  if (hu) hu.onclick = () => { const b = document.getElementById("checkBtn"); if (b) b.click(); };
  document.querySelectorAll("[data-scroll]").forEach((b) => b.onclick = () => {
    const el = document.querySelector(b.dataset.scroll);
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("hit"); setTimeout(() => el.classList.remove("hit"), 1600); }
  });
  document.querySelectorAll("[data-jump]").forEach((b) => b.onclick = () => {
    const i = Number(b.dataset.jump);
    const list = document.querySelectorAll("#view .exq");
    const el = list[i];
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("hit"); setTimeout(() => el.classList.remove("hit"), 1600); }
  });
  const ss = document.getElementById("startShare");
  if (ss) ss.onclick = startShare;
  const stp = document.getElementById("stopShare");
  if (stp) stp.onclick = stopShare;
  const mb = document.getElementById("micBtn");
  if (mb) mb.onclick = toggleMic;
  const ptb = document.getElementById("pttBtn");
  if (ptb) wireHoldToTalk(ptb);
  const hb = document.getElementById("handBtn");
  if (hb) hb.onclick = toggleHand;
  const rs = document.getElementById("recShare");
  if (rs) rs.onclick = () => { const n = window.AlHayatNative; if (n && typeof n.shareRecording === "function") { try { n.shareRecording(); } catch (e) {} } };
  const rv = document.getElementById("remoteVid");
  if (rv && state.room.remoteStream && rv.srcObject !== state.room.remoteStream) {
    rv.srcObject = state.room.remoteStream;
    rv.play().catch(() => {});
  }
  document.querySelectorAll("[data-go]").forEach((b) => b.onclick = () => go(b.dataset.go));
  /* the code screen's picker: one handler, attached after every render, because the header is redrawn */
  /* the picker is the app's own now, so it answers to a row click rather than to a change on a control the OS draws */
  wirePicker(document, "codeLang", (v) => { try { window.WS.pickLang(v); } catch (e) { console.error("code language", e); } render(); });
  document.querySelectorAll("[data-theme]:not(html)").forEach((b) => b.onclick = () => setTheme(b.dataset.theme));
  document.querySelectorAll("[data-booklook]").forEach((b) => b.onclick = () => {
    if (window.LIB) window.LIB.setSetting(b.dataset.booklook);
    render();
  });
  document.querySelectorAll("[data-lang]").forEach((b) => b.onclick = () => {
    state.lang = b.dataset.lang; LS.set("ah.lang", state.lang); loadPack(state.lang); render();
  });
  /* THE PACK FOR THE LANGUAGE THIS APP STARTED IN. Called here, after the picker is wired, so a switch and a cold
     start go through the same function and there is no path that renders with a pack it never asked for. */
  loadPack(state.lang);
  const dg = document.getElementById("diagCopy");
  if (dg) dg.onclick = async () => {
    const ok = await copyText(diagLine());
    dg.textContent = ok ? t("copied") : t("copy_failed");
    setTimeout(() => { dg.textContent = t("diag_copy"); }, 1600);
  };
  const sw = document.getElementById("cycleSw");
  if (sw) sw.onclick = () => { setCycle(state.colour.mode !== "cycle"); };
  document.querySelectorAll("[data-colour]").forEach((b) => b.onclick = () => setColour(b.dataset.colour));
  /* the header's glass run control, on the code screen: the view draws it, the workspace owns what running means */
  const hrun = document.getElementById("wsRun");
  if (hrun && hrun.classList.contains("run-glass") && window.WS && window.WS.run) {
    hrun.onclick = () => { try { window.WS.run(); } catch (e) { console.error("run", e); } };
  }
  const run = document.getElementById("runBtn");
  if (run) run.onclick = runCode;
  const os = document.getElementById("officeSend");
  if (os) os.onclick = sendOffice;
  const send = document.getElementById("sendBtn");
  if (send) send.onclick = sendMsg;
  const msg = document.getElementById("msg");
  if (msg) msg.onkeydown = (e) => { if (e.key === "Enter") sendMsg(); };
  const chk = document.getElementById("checkBtn");
  if (chk) chk.onclick = () => checkForUpdate(true);

  document.querySelectorAll("[data-task]").forEach((box) => {
    const [lessonId, idx] = box.dataset.ex.split(":");
    const i = Number(idx);
    const l = getLesson(lessonId);
    const e = l.ex[i];
    const wrap = box.querySelector(".simwrap");
    const why = box.querySelector(".why");
    box.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-tool],[data-tab]");
      if (!b) return;
      const res = window.SIM.click(e, box.dataset.ex, b.dataset, state.lang);
      wrap.innerHTML = window.SIM.html(e, box.dataset.ex, state.lang, res.ok || !!e.done);
      if (res.ok) {
        why.hidden = false;
        why.innerHTML = `<b style="color:var(--accent)">${t("correct")}</b> — ${tt(e.why)}`;
        markAnswer(lessonId, i);
      } else if (res.msg) {
        why.hidden = false;
        why.innerHTML = `<b style="color:var(--danger)">${t("wrong")}</b> — ${res.msg}`;
      }
    });
  });

  document.querySelectorAll("[data-ex]:not([data-task])").forEach((box) => {
    const [lessonId, idx] = box.dataset.ex.split(":");
    const i = Number(idx);
    const l = getLesson(lessonId);
    const e = l.ex[i];
    if (e.type === "choice") {
      box.querySelectorAll("[data-opt]").forEach((btn) => btn.onclick = () => {
        const k = Number(btn.dataset.opt);
        const ok = k === e.a;
        btn.classList.add(ok ? "ok" : "bad");
        if (ok) {
          box.querySelector(".why").hidden = false;
          markAnswer(lessonId, i);
        } else {
          const why = box.querySelector(".why");
          why.hidden = false; why.innerHTML = `<b style="color:var(--danger)">${t("wrong")}</b>`;
          setTimeout(() => { btn.classList.remove("bad"); if (!box.querySelector(".opt.ok")) why.hidden = true; }, 1600);
        }
      });
    } else {
      const input = box.querySelector("[data-fill]");
      const check = () => {
        const v = (input.value || "").trim().toLowerCase().replace(/[.!؟?]/g, "");
        const ok = e.a.some((x) => x.toLowerCase() === v);
        const why = box.querySelector(".why");
        if (ok) { input.disabled = true; why.hidden = false; markAnswer(lessonId, i); input.style.borderColor = "var(--accent-line)"; }
        else { why.hidden = false; why.innerHTML = `<b style="color:var(--danger)">${t("wrong")}</b>`; input.style.borderColor = "rgba(255,154,154,.6)"; }
      };
      box.querySelector("[data-check]").onclick = check;
      input.onkeydown = (ev) => { if (ev.key === "Enter") check(); };
    }
  });
}

function runCode() {
  const vals = document.getElementById("vals");
  if (!vals) return;
  const out = [1, 4, 9, 16, 25];
  vals.innerHTML = out.map(() => "<span>·</span>").join("");
  out.forEach((v, i) => setTimeout(() => {
    const cells = vals.children;
    if (cells[i]) cells[i].textContent = v;
  }, 180 * (i + 1)));
}
async function sendMsg() {
  const inp = document.getElementById("msg");
  if (!inp || !inp.value.trim()) return;
  const text = inp.value.trim();
  inp.value = "";
  try {
    /* A REFUSED MESSAGE IS NOT A SENT MESSAGE, AND THE STUDENT HAS TO BE TOLD. Measured 2026-12-30: this call
       ignored the answer entirely, so a write the room refused - not enrolled, a test account, a class that has
       ended - looked exactly like a write that worked, and the words simply vanished. The room answers a refusal
       as HTTP 403 with { ok:false, error, say } where `say` is the sentence written for the person, and it sends
       nothing on the socket for it: the socket carries hello, presence, chat, relay, signal and pong, and no
       refusal event exists to listen for. So the refusal is read here, from the answer, and shown where he is
       looking. An answer that carries neither sentence leaves the old behaviour rather than inventing words. */
    const r = await fetch(ROOM + "/send", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: MY_NAME(), device: DEVICE, text, token: LS.get("ah.token", null) })
    });
    if (r && r.ok === false) {
      let d = null;
      try { d = await r.json(); } catch (e) { d = null; }
      const why = d && (d.say || d.error);
      if (why) toast(String(why));
    }
  } catch { toast(t("room_offline")); }
}

/* ---------- screen share and voice over WebRTC ---------- */
/* THE ICE LIST IS NOT A CONSTANT ANY MORE, AND THE RELAY CREDENTIAL NEVER REACHES THE PAGE.
   It was one Google STUN entry, which is enough when two students can reach each other and nothing at all when they
   cannot: no NAT or firewall gets crossed without a relay. The list now comes from the room's own route, which mints
   short-lived TURN credentials server-side and hands back iceServers with the ttl they are good for. This page never
   holds a TURN key or a secret - it holds credentials that expire.
   THE STUN ENTRY STAYS AS THE FALLBACK, because a call that works today must not stop working because a route is
   down: if the fetch fails, or answers nothing, or answers something that is not a list, this is the list. And the
   minted list is never kept past its own ttl - a stale credential is a connection that fails at the worst moment. */
const RTC_FALLBACK = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
let rtcCfg = RTC_FALLBACK;
let rtcCfgUntil = 0;
let rtcCfgPending = null;
async function ensureIce() {
  if (rtcCfgUntil > Date.now()) return rtcCfg;
  if (rtcCfgPending) return rtcCfgPending;
  rtcCfgPending = (async () => {
    try {
      const r = await fetch(ROOM + "/turn/ice", { cache: "no-store" });
      const d = await r.json();
      if (d && d.ok && Array.isArray(d.iceServers) && d.iceServers.length) {
        rtcCfg = { iceServers: d.iceServers };
        const ttl = Number(d.ttl) || 0;
        /* a minute early, and never a zero-length window: a list that expires while a call is being set up is the
           same as no list */
        rtcCfgUntil = ttl > 120 ? Date.now() + (ttl - 60) * 1000 : 0;
        try { console.log("AlHayatIce: relay list from the room, " + d.iceServers.length + " server(s), ttl " + ttl); } catch (e) {}
        return rtcCfg;
      }
      try { console.log("AlHayatIce: the room has no relay list (" + ((d && d.error) || "empty") + "), using STUN only"); } catch (e) {}
    } catch (e) {
      try { console.log("AlHayatIce: the relay route did not answer, using STUN only"); } catch (e2) {}
    }
    rtcCfg = RTC_FALLBACK; rtcCfgUntil = 0; return rtcCfg;
  })();
  try { return await rtcCfgPending; } finally { rtcCfgPending = null; }
}
const peers = new Map();          // peer device -> RTCPeerConnection
let localStream = null;           // screen (and mic when on)

/* ---------- THE RELAY: the audio path for a call that cannot connect directly ----------
   WebRTC carries a call when the two ends can reach each other and nothing at all when they cannot. When the peer
   connection fails - a school firewall, a carrier NAT, two networks that will not meet - the call drops to Opus
   frames over the room's own transport instead of going silent. The room relays them; nobody else sees them and
   there is no per-gigabyte bill.
   IT IS THE SECOND PATH, NOT THE FIRST. A direct connection costs the classroom nothing; every relayed frame costs
   the room's server, so the direct path is tried first, the indicator says which one is in use, and the hint tells
   a teacher what to do about it.
   MEASURED, 2026-12-27, on the live room with 300-byte frames: nine receivers per speaker held at 10, 20, 40 and 60
   posts a second with zero loss and worst p95 60-84 ms. Those were synthetic frames over five-second windows; a real
   encode loop is the next measurement, not an assumption. */
const RELAY_CHUNK_MS = 100;
const RELAY_MIME = "audio/webm; codecs=opus";
const relay = { on: false, why: "", rec: null, ms: null, sb: null, audio: null, seq: 0, pending: [], lastIn: 0 };

function peersConnected() {
  for (const pc of peers.values()) { try { if (pc.connectionState === "connected") return true; } catch (e) {} }
  return false;
}
function relaySupported() {
  try { return !!(window.MediaRecorder && window.MediaSource && window.MediaSource.isTypeSupported(RELAY_MIME)); } catch (e) { return false; }
}
function b64Of(buf) { const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
function u8Of(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

function relayAudioInit() {
  if (relay.audio) return;
  try {
    const a = document.createElement("audio");
    a.id = "relayAudio"; a.autoplay = true; a.setAttribute("playsinline", "");
    a.style.display = "none";
    document.body.appendChild(a);
    relay.audio = a;
    const ms = new MediaSource();
    relay.ms = ms;
    a.src = URL.createObjectURL(ms);
    ms.addEventListener("sourceopen", () => {
      try { relay.sb = ms.addSourceBuffer(RELAY_MIME); relay.sb.mode = "sequence"; } catch (e) { relay.sb = null; }
      for (const c of relay.pending.splice(0)) relayAppend(c);
      a.play().catch(() => {});
    }, { once: true });
  } catch (e) { relay.audio = null; }
}
function relayAppend(u8) {
  if (!relay.sb) { relay.pending.push(u8); if (relay.pending.length > 60) relay.pending.shift(); return; }
  try {
    if (relay.sb.updating) { relay.pending.push(u8); if (relay.pending.length > 60) relay.pending.shift(); return; }
    relay.sb.appendBuffer(u8);
    relay.sb.addEventListener("updateend", () => {
      const next = relay.pending.shift(); if (next) relayAppend(next);
      try {
        const a = relay.audio;
        if (a && relay.sb.buffered.length && a.currentTime - relay.sb.buffered.start(0) > 10) relay.sb.remove(0, a.currentTime - 5);
      } catch (e) {}
    }, { once: true });
  } catch (e) { relay.pending.push(u8); }
}

function relayStart(why) {
  if (relay.on || !relaySupported()) return;
  const src = state.room.micStream;
  if (!src || !src.getAudioTracks().length) return;
  relay.on = true; relay.why = why || "ice";
  state.room.path = "relayed";
  try { console.log("AlHayatRelay: on (" + relay.why + ")"); } catch (e) {}
  relayAudioInit();
  if (state.route === "room") render();
  try {
    const rec = new MediaRecorder(src, { mimeType: RELAY_MIME, audioBitsPerSecond: 24000 });
    relay.rec = rec;
    rec.ondataavailable = async (ev) => {
      if (!ev.data || !ev.data.size) return;
      let b64 = "";
      try { b64 = b64Of(await ev.data.arrayBuffer()); } catch (e) { return; }
      if (!b64 || b64.length > 4000) return;
      relay.seq++;
      try {
        await fetch(ROOM + "/relay", { method: "POST", cache: "no-store", headers: { "content-type": "application/json" },
          body: JSON.stringify({ token: LS.get("ah.token", null), from: myDevice(), seq: relay.seq, b64 }) });
      } catch (e) {}
    };
    rec.start(RELAY_CHUNK_MS);
  } catch (e) {
    try { console.log("AlHayatRelay: the recorder refused (" + ((e && e.name) || "?") + ")"); } catch (e2) {}
    relayStop("encode_failed");
  }
}

function relayStop(why) {
  if (!relay.on) return;
  relay.on = false; relay.why = "";
  state.room.path = state.room.micOn ? "direct" : "";
  try { if (relay.rec && relay.rec.state !== "inactive") relay.rec.stop(); } catch (e) {}
  relay.rec = null;
  try { if (relay.ms && relay.ms.readyState === "open" && relay.sb && !relay.sb.updating) relay.ms.endOfStream(); } catch (e) {}
  relay.ms = null; relay.sb = null; relay.pending.length = 0;
  try { if (relay.audio) { relay.audio.pause(); relay.audio.removeAttribute("src"); relay.audio.load(); relay.audio.remove(); } } catch (e) {}
  relay.audio = null;
  try { console.log("AlHayatRelay: off (" + (why || "") + ")"); } catch (e) {}
  if (state.route === "room") render();
}

function relayIn(d) {
  if (!d || !d.b64) return;
  relay.lastIn = Date.now();
  if (!relay.on) {
    relay.on = true; relay.why = "incoming";
    state.room.path = "relayed";
    relayAudioInit();
    try { console.log("AlHayatRelay: receiving"); } catch (e) {}
    if (state.route === "room") render();
  }
  try { relayAppend(u8Of(d.b64)); } catch (e) {}
}

function myDevice() { return DEVICE; }
function otherDevices() { return state.room.people.filter((p) => p.id !== state.room.me); }

/* RAISE THE HAND, OR PUT IT DOWN. One signal, no payload beyond its type: the room's object turns it into this
   person's presence and every listener learns it the same way, including one that joins later and reads it from the
   hello it is sent. Nothing here decides who sees it - that is presence's job. */
function toggleHand() {
  const up = !state.room.myHand;
  state.room.myHand = up;
  signalSend(null, { type: up ? "raise-hand" : "lower-hand" });
  if (state.route === "room") render();
}

async function signalSend(to, data) {
  try {
    await fetch(ROOM + "/signal", { method: "POST", headers: { "content-type": "application/json" },
      /* THE SIGNAL CARRIES THE ACCOUNT THAT SENT IT. Harmless while the server ignores it, and the thing the
         server needs once it stops relaying signals from devices it cannot name. Shipped one release ahead of
         that change on purpose: a student on an older build keeps screen sharing until their app updates. */
      body: JSON.stringify({ token: LS.get("ah.token", null), from: myDevice(), to, data }) });
  } catch {}
}

function newPeer(peerDevice) {
  if (peers.has(peerDevice)) return peers.get(peerDevice);
  const pc = new RTCPeerConnection(rtcCfg);
  pc.onicecandidate = (ev) => { if (ev.candidate) signalSend(peerDevice, { type: "ice", candidate: ev.candidate }); };
  pc.ontrack = (ev) => {
    state.room.remoteStream = ev.streams[0];
    state.room.remote = true;
    if (state.route === "room") render();
    const v = document.getElementById("remoteVid");
    if (v) { v.srcObject = ev.streams[0]; v.play().catch(() => {}); }
  };
  /* THE MOMENT A DIRECT CALL IS KNOWN TO HAVE FAILED, the relay takes over rather than leaving silence. */
  pc.onconnectionstatechange = () => {
    try {
      if (pc.connectionState === "failed") relayStart("ice_failed");
      /* THE LINE FOLLOWS WHAT CARRIES THE VOICE, NOT WHAT THE PEER CONNECTION DID. A call that is being relayed
         can still see its own peer connection reach "connected" - the signalling socket is up, and on one machine
         ICE always succeeds - so this line rewrote a relayed call to «الصوت مباشر» while every frame was going
         through the room. Measured 2026-12-27 on 1.5.293: both ends read direct, the sender had 80 frames accepted
         and the receiver had received all 80. When the relay is on, it is what is heard. */
      if (pc.connectionState === "connected" && !relay.on) { state.room.path = "direct"; if (state.route === "room") render(); }
    } catch (e) {}
    const bad = ["disconnected", "failed", "closed"].includes(pc.connectionState);
    if (bad) { state.room.degraded = true; if (state.route === "room") render(); }
  };
  peers.set(peerDevice, pc);
  return pc;
}

/* IS THERE A RECORDER IN THIS SHELL. The app has one (the wrapper's own MediaProjection service); the
   browser and the desktop do not, and there the real getDisplayMedia share below is what runs. */
function nativeRecord() {
  const n = window.AlHayatNative;
  return !!(n && typeof n.startRecord === "function");
}

async function startShare() {
  /* IN THE APP, THE RECORDING HE ASKED FOR. Android's WebView implements no getDisplayMedia, so this is the
     only path that can work there: the shell's own MediaProjection recorder. Android asks its own consent
     question, the notification stays up while it records, and the MP4 lands in Movies/Al-Hayat, where the
     composer's attach button finds it. */
  if (nativeRecord()) {
    try {
      window.AlHayatNative.startRecord();
      /* rec, not sharing: a recording draws no stage, because there is no stream coming back to watch */
      state.room.rec = true;
      state.room.note = null;
      state.room.saved = null;
      state.room.degraded = false;
      if (state.route === "room") render();
      return;
    } catch (e) { /* no recorder after all: fall through to the browser's own share */ }
  }
  try {
    /* the real browser and system picker, every time */
    localStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
    state.room.sharing = true;
    state.room.note = null;
    state.room.degraded = false;
    localStream.getVideoTracks()[0].onended = () => stopShare();
    if (state.route === "room") render();
    signalSend(null, { type: "share-start", name: MY_NAME() });
    await ensureIce();
    for (const p of otherDevices()) {
      const pc = newPeer(p.id);
      localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      signalSend(p.id, { type: "offer", sdp: pc.localDescription });
    }
  } catch (err) {
    state.room.sharing = false;
    state.room.note = (err && err.name === "NotAllowedError")
      ? "مشاركة الشاشة مرفوضة. المتصفح أو النظام رفض، والشاشة مش بتتشارك. تقدر تسمح بيها من إعدادات الموقع وتجرّب تاني."
      : "مشاركة الشاشة مش متاحة على الجهاز ده.";
    if (state.route === "room") render();
  }
}

function stopShare() {
  /* the shell's recorder stops itself and reports back through __screenRecord, so this only asks it to stop */
  if (nativeRecord() && state.room.rec) {
    state.room.rec = false;
    state.room.note = t("rec_saving");
    try { window.AlHayatNative.stopRecord(); } catch (e) {}
    if (state.route === "room") render();
    return;
  }
  if (localStream) localStream.getTracks().forEach((t) => t.stop());
  localStream = null;
  state.room.sharing = false;
  for (const [id, pc] of peers) { try { pc.close(); } catch {} peers.delete(id); }
  signalSend(null, { type: "share-stop" });
  if (state.route === "room") render();
}

/* THE RECORDER'S ANSWER, FROM THE SHELL: saved with where and how many bytes, denied when the person said
   no to Android's own consent question, or failed when the encoder could not start. The panel says which,
   and where the file is, because a recording he cannot find is the same as no recording. */
window.__screenRecord = (st, where, bytes) => {
  state.room.rec = false;
  state.room.sharing = false;
  state.room.degraded = false;
  /* a saved recording is not an error, so it is not drawn in the error colour */
  if (st === "saved") {
    state.room.note = null;
    state.room.saved = t("rec_saved").replace("{mb}", (Math.max(0, Number(bytes) || 0) / 1048576).toFixed(1));
  } else if (st === "denied") { state.room.saved = null; state.room.note = t("rec_denied"); }
  else { state.room.saved = null; state.room.note = t("rec_failed"); }
  if (state.route === "room") render();
};

/* HOLD TO TALK - THE FINGER OWNS THE MIC.
   Three things have to hold or this button is worse than no button in a classroom:
   the finger may slide off the button and back and it keeps transmitting (pointer capture does that);
   a release that lands outside the button, outside the window, or after the screen locks still closes the mic
   (pointerup, pointercancel, lostpointercapture, window blur, and a hidden document all route to the same stop);
   and a release that arrives while the microphone is still opening closes it as soon as it opens, because
   getUserMedia is a promise and a fast tap beats it. The open-mic toggle keeps its own state: if it was already
   on when the hold started, the release leaves it on. */
let pttHeld = false;
let pttWasOn = false;
async function pttStart() {
  if (pttHeld) return;
  pttHeld = true;
  pttWasOn = !!state.room.micOn;
  if (state.room.micOn) return;
  try { await toggleMic(); } catch (e) { try { console.log("AlHayatPtt: open failed " + e); } catch (x) {} }
  /* THE TAP THAT ENDED WHILE THE MIC WAS OPENING. */
  if (!pttHeld && state.room.micOn) { try { toggleMic(); } catch (e) {} }
}
function pttStop() {
  if (!pttHeld) return;
  pttHeld = false;
  if (!pttWasOn && state.room.micOn) { try { toggleMic(); } catch (e) {} }
}
let pttBtn = null;
let pttWindowWired = false;
function pttRelease() {
  if (pttBtn) pttBtn.classList.remove("on");
  pttStop();
}
function wireHoldToTalk(b) {
  pttBtn = b;
  /* THE ROOM REDRAWS WHEN THE MIC OPENS, so the button that was pressed is a new element. A hold in progress
     has to look held on the new one, or the press state disappears exactly when the mic comes on. */
  if (pttHeld) b.classList.add("on");
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch (err) {}
    b.classList.add("on");
    pttStart();
  });
  b.addEventListener("pointerup", pttRelease);
  b.addEventListener("pointercancel", pttRelease);
  b.addEventListener("lostpointercapture", pttRelease);
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  /* ONCE PER PAGE, NOT ONCE PER RENDER. The room redraws and the button with it, so the listeners that can outlive
     the button live on window and document and are added exactly once. */
  if (pttWindowWired) return;
  pttWindowWired = true;
  window.addEventListener("pointerup", pttRelease);
  window.addEventListener("pointercancel", pttRelease);
  window.addEventListener("blur", pttRelease);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pttRelease(); });
}

async function toggleMic() {
  if (state.room.micOn) {
    state.room.micOn = false;
    try { console.log("AlHayatMic: off"); } catch (e) {}
    for (const pc of peers.values()) for (const t of pc.getSenders()) if (t.track && t.track.kind === "audio") { try { pc.removeTrack(t); } catch {} }
    if (state.room.micStream) { state.room.micStream.getTracks().forEach((t) => t.stop()); state.room.micStream = null; }
    if (state.route === "room") render();
    return;
  }
  try {
    const mic = await navigator.mediaDevices.getUserMedia({ audio: true });   // the real prompt
    state.room.micStream = mic;
    state.room.micOn = true;
    state.room.note = null;
    /* THE MIC IS LIVE, AND THE LINE SAYS SO. A microphone that opens and a microphone that is refused look the same in
       a frame; they do not look the same in the log. */
    try { console.log("AlHayatMic: on tracks=" + mic.getAudioTracks().length); } catch (e) {}
    await ensureIce();
    if (!relay.on) state.room.path = "direct";
    /* IF NOTHING CONNECTS, THE RELAY TAKES IT: longer than a normal negotiation, shorter than a lesson spent
       wondering why nobody can hear anybody. */
    setTimeout(() => { if (state.room.micOn && !peersConnected()) relayStart("timeout"); }, 10000);
    if (LS.get("ah.forceRelay", false)) relayStart("forced");
    for (const p of otherDevices()) {
      const pc = newPeer(p.id);
      mic.getTracks().forEach((t) => pc.addTrack(t, mic));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      signalSend(p.id, { type: "offer", sdp: pc.localDescription });
    }
  } catch (err) {
    state.room.micOn = false;
    /* THE REFUSAL IS A LINE, NOT A SILENCE. A microphone that is refused and a microphone that was never asked for look
       identical in a frame and identical in the log, which is how a run reported "the mic never reported on and off" for
       a refusal it could have named. The name is the browser's own (NotAllowedError, NotFoundError, NotReadableError), so
       the line says which of the three happened. */
    try { console.log("AlHayatMic: fail " + ((err && err.name) || "unknown") + " " + ((err && err.message) || "")); } catch (e) {}
    state.room.note = (err && err.name === "NotAllowedError")
      ? "المايك مرفوض. الغرفة شغالة عادي، بس الصوت مش هيتنقل لحد ما تسمح بالمايك من إعدادات المتصفح."
      : "المايك مش متاح على الجهاز ده.";
  }
  if (state.route === "room") render();
}

async function rtcOnSignal(from, data) {
  if (!data) return;
  if (data.type === "share-start") { state.room.sharer = from; state.room.degraded = false; if (state.route === "room") render(); return; }
  if (data.type === "share-stop") {
    state.room.sharer = null; state.room.remote = false;
    for (const [id, pc] of peers) { try { pc.close(); } catch {} peers.delete(id); }
    if (state.route === "room") render();
    return;
  }
  if (data.type === "offer") {
    await ensureIce();
    const pc = newPeer(from);
    await pc.setRemoteDescription(data.sdp);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    signalSend(from, { type: "answer", sdp: pc.localDescription });
    return;
  }
  if (data.type === "answer") {
    const pc = peers.get(from);
    if (pc) await pc.setRemoteDescription(data.sdp);
    return;
  }
  if (data.type === "ice") {
    if (!peers.get(from)) await ensureIce();
    const pc = peers.get(from) || newPeer(from);
    try { await pc.addIceCandidate(data.candidate); } catch {}
  }
}

/* ---------- where he was in each section ---------- */
function mergeView(local, server) {
  const out = Object.assign({}, local || {});
  for (const [sec, sv] of Object.entries(server || {})) {
    if (!sv || typeof sv !== "object") continue;
    const lv = out[sec];
    if (!lv || (Number(sv.at) || 0) >= (Number(lv.at) || 0)) out[sec] = sv;   // the server wins a tie
  }
  return out;
}
function sectionOf(route) {
  if (!route) return "room";
  if (route.startsWith("lesson") || route.startsWith("subject")) return "subjects";
  return route.split("/")[0];
}
function saveView(section) {
  if (!section || section === "welcome") return;
  const v = document.getElementById("view");
  state.view[section] = { route: state.route, scroll: v ? v.scrollTop : 0, at: Date.now() };
  LS.set("ah.view", state.view);
  pushProgress();                     // one call carries progress and place together
}
let pendingScroll = null;                 // applied inside render, before the first paint
function restoreFor(route) {
  const saved = state.view[sectionOf(route)];
  if (!saved) return { route, scroll: 0 };
  if (saved.route === route) return { route, scroll: saved.scroll || 0 };
  return { route, scroll: 0 };
}

/* ---------- who is this ---------- */
async function resolveIdentity() {
  /* the app's session first, adopted through this page's own store so every line below works unchanged */
  let token = LS.get("ah.token", null);
  try { console.log("resolve before: token=" + String(token || "").length + " native=" + (NATIVE ? NATIVE.token.length : -1)); } catch (e) {}
  if (NATIVE && NATIVE.token) {
    token = NATIVE.token;
    LS.set("ah.token", token);
    if (NATIVE.name) LS.set("ah.name", NATIVE.name);
    if (NATIVE.room) LS.set("ah.room", NATIVE.room);
  }
  if (token) {
    let reached = false;
    try {
      const r = await fetch(ROOM + "/progress?token=" + encodeURIComponent(token));
      const d = await r.json();
      /* WHAT ANSWERED, AND WHERE FROM. Measured 2026-12-25: the code screen painted and 2.3 s later the page painted
         the door, and the only line that can do that is this one - so something answered this fetch with ok falsy.
         The room's own log has no /progress at all, so this line names the server that answered. */
      try { console.log("progress url=" + r.url + " status=" + r.status + " ok=" + (d && d.ok)); } catch (_) {}
      /* ONLY THE ROOM'S OWN "NO" SIGNS A STUDENT OUT. Measured 2026-12-25: the code screen drew, and 2.3 s later the
         door replaced it because this check took some answer for a refusal - and the room's own log shows the room
         was never asked. A failed request, a non-2xx status, or an answer that did not come from the room is "I could
         not ask", which this page already forgives when the network is down; it forgives it here too. A signed-in
         student is only sent to the door by a definite ok:false from the room itself. */
      if (!r.ok) { try { console.log("progress status " + r.status + " is not the room's answer - session kept"); } catch (_) {} return; }
      if (d && d.ok) {
        LS.set("ah.name", d.name);
        state.role = d.role === "admin" || d.role === "teacher" ? d.role : "student";
        LS.set("ah.role", state.role);
        state.office = !!d.office;
        LS.set("ah.office", state.office);
        state.progress = d.progress || {};
        LS.set("ah.progress", state.progress);
        adoptPic(d.pic, d.picAt);
        if (d.view && typeof d.view === "object") {      // the server wins on where he was
          state.view = mergeView(state.view, d.view);
          LS.set("ah.view", state.view);
        }
        return;                                        // same account, same progress, any device
      }
      /* AN ANSWER THAT DID NOT COME FROM THE ROOM IS NOT THE ROOM SPEAKING. It is "I could not ask", and the page
         already forgives that when the network is down. Only a definite ok:false from the room itself signs a
         signed-in student out. */
      if (!(typeof r.url === "string" && ROOM && r.url.indexOf(ROOM) === 0)) {
        try { console.log("answer came from " + r.url + ", not the room - session kept"); } catch (_) {}
        return;
      }
      reached = true;
    } catch (e) { try { console.log("progress failed " + (e && e.message ? e.message : e)); } catch (_) {} }
    if (!reached) return;   // no network: stay signed in on the device's own copy, the server catches up
    LS.set("ah.token", null);
  }
  state.route = "welcome";
  render();
}

/* ---------- update flow ---------- */
async function serverVersion(manual) {
  try {
    /* One read, at most once per four hours unless a person asked, with the ETag sent back so the first ask
       after the window is a 304 rather than a document. A skipped or 304 read answers with the last document
       this device saw, so what the page says does not change because the cadence changed. */
    const r = await AethonVersionCheck.fetchDoc("version.json", { manual: !!manual });
    return r && r.doc ? r.doc : null;
  } catch { return null; }
}
async function checkForUpdate(manual) {
  state.updateState = "checking";
  state.manualCheck = !!manual;
  const nat = nativeUpd();
  if (nat && typeof nat.checkUpdate === "function") {
    /* the shell does the fetch: it lives on a loopback origin and would fail CORS, and the shell
       is also the thing that installs. Its answer arrives at window.__upd. */
    const now = Date.now();
    if (!manual && now - (state.lastNativeCheck || 0) < 600000) { state.updateState = "idle"; return; }
    state.lastNativeCheck = now;
    /* THE PERSON'S INTENT GOES WITH THE ASK. Without it the shell cannot tell an explicit check from its own
       automatic one, and it answered a person's press with "this build checked for updates checked-recently and will
       not ask again yet" - measured 2026-12-28 on 1.5.326: the page's shortcut reached the bridge and the shell
       skipped the ask. */
    try { nat.checkUpdate(FEED_URL, !!manual); }
    catch { state.updateState = "idle"; if (manual) toast(t("update_fail")); }
    if (state.route === "settings") render(); else drawBanner();
    return;
  }
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) { try { await reg.update(); } catch {} }
  let v = await serverVersion(manual);
  /* BY CONTENT, NOT BY NUMBER. A deploy that changes the bytes under an unchanged version is announced now,
     because the served content id differs from this page's; the version numbers decide only where one side
     carries no id, and the decision says which. */
  let decision = v ? AethonVersionCheck.offer(v, APP_BUILD, APP_VERSION) : { offer: false };
  /* A DIFFERENT ID AT THE SAME VERSION IS A QUESTION, NOT AN ANSWER. The document this device holds may be hours old
     and no longer describe the page it is running, so the document is read again - once, without the cadence and
     without the stored ETag - and the decision is made on what the host serves now. Measured on the live page
     2027-01-01: a document stored at 16:04Z named build v551df211e87f for 1.5.352 while the page was vc0abd1a33efe,
     and the banner offered that update until the stored copy expired. */
  if (v && decision.offer && decision.unsettled) {
    const fresh = await AethonVersionCheck.fetchDoc("version.json", { force: true });
    if (fresh && fresh.doc) { v = fresh.doc; decision = AethonVersionCheck.offer(v, APP_BUILD, APP_VERSION); }
  }
  if (v && decision.offer) {
    state.banner = v;
    state.updateState = "ready";
  } else {
    state.banner = null;
    state.updateState = "idle";
    if (manual) toast(t("up_to_date") + " · " + APP_VERSION);
  }
  if (state.route === "settings") render(); else drawBanner();
}
/* THE SHORTCUT THE MENU PROMISES, ANSWERED WHERE THE KEYBOARD IS. The desktop shell registers "Check for
   updates…" with CommandOrControl+Shift+U, and on Windows and Linux its window is frameless - there is no menu bar
   at all, so the accelerator was the only way to reach that item. Measured 2026-12-28 in two proof runs: one press
   landed as a character in the name field, and the next produced no check at all. The page is where the update UI
   lives and where the key arrives, so it answers the same combination itself, with manual=true so a dismissal or
   the four-hour cadence cannot swallow a person's explicit ask. */
try {
  window.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || !e.shiftKey) return;
    /* THE PHYSICAL KEY, NOT THE LETTER IT PRODUCES. Under an Arabic keyboard layout the U key produces "ي", so a
       handler that matches e.key === "u" never fires for the person this program is for - measured 2026-12-28: the
       frame showed "ي" sitting in the login field, which is the key arriving and the handler not matching it.
       e.code is the position on the keyboard and is the same under every layout; e.key is kept as a fallback for a
       keyboard that reports no code. */
    const physical = String(e.code || "");
    const letter = String(e.key || "").toLowerCase();
    if (physical !== "KeyU" && letter !== "u") return;
    e.preventDefault();
    checkForUpdate(true);
  });
} catch (_) {}

async function applyUpdate() {
  const nat = nativeUpd();
  /* THE SHELL INSTALLS ON A PHONE, AND A TAP THAT CANNOT START SAYS SO. This used to fall through to the
     service-worker path when the banner carried no apk, and in the packaged app that path has no worker to
     talk to: the button was pressed and nothing happened, with no line anywhere. A phone that has the shell
     but no feed row to install says so instead of going quiet. */
  if (nat && typeof nat.installUpdate === "function" && !(state.banner && state.banner.apk)) {
    toast(t("update_fail"));
    return;
  }
  if (nat && typeof nat.installUpdate === "function" && state.banner && state.banner.apk) {
    const f = state.banner;
    state.updateState = "applying";
    const b = document.querySelector("#bannerSlot .go");
    if (b) b.textContent = t("updating");
    /* the press is what authorises this: the shell refuses an install that was not armed from a click
       within the last minute, so nothing can replace the app on its own */
    try { if (typeof nat.armUpdate === "function") nat.armUpdate(); nat.installUpdate(f.apk, f.sha256, f.size, f.version || ""); }
    catch { state.updateState = "idle"; state.banner = null; toast(t("update_fail")); drawBanner(); }
    return;
  }
  const reg = await navigator.serviceWorker.getRegistration();
  state.updateState = "applying";
  const btn = document.querySelector("#bannerSlot .go");
  if (btn) btn.textContent = t("updating");
  const activate = (w) => w && w.postMessage({ type: "SKIP_WAITING" });
  if (reg && reg.waiting) activate(reg.waiting);
  else if (reg && reg.installing) {
    reg.installing.addEventListener("statechange", () => { if (reg.waiting) activate(reg.waiting); });
  }
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  setTimeout(() => location.reload(), 2500);
}

/* the shell's report, one function for every step of an update. It only ever moves the banner that
   already exists; nothing here installs anything the feed did not name, and the shell re-checks the
   sha256 and the signing key before Android shows its own install screen. */
window.__upd = function (kind, a, b, c) {
  const nat = nativeUpd();
  /* The desktop shell knows the version it is on, so "nothing newer" reaches the page as a sentence with
     the number in it rather than as an empty feed, and a check that failed says what failed. Both are said
     out loud on a manual check - an Update button that ends in silence is the one answer this row must not
     give. The phone half never sends these two; a shell that does is answered here rather than ignored. */
  if (kind === "uptodate" || kind === "failed" || kind === "keychange") {
    /* THE ONE FAILURE THAT NAMES ITS CAUSE. A signing-key mismatch is said here, before the banner is
       even consulted, because a reason that can be dropped by a cleared banner is a reason that goes
       missing exactly when it is needed.
       Two ways to arrive: 'keychange', which is Updater.java comparing the two certificates before the
       installer is asked - but only on API 28 and up; and ('failed','install','conflict'), which is the
       installer's own UPDATE_INCOMPATIBLE where that check is skipped. Same cause, same two steps. */
    if (kind === "keychange" || (kind === "failed" && a === "install" && b === "conflict")) {
      sayKeyChanged(); return;
    }
    state.updateState = "idle"; state.banner = null;
    /* A FAILURE AFTER A TAP IS ALWAYS SAID. This only spoke when the student had reached the banner through a
       manual check in Settings; an install that failed after he pressed the button on the banner cleared the
       banner and said nothing at all, which is exactly what he recorded on 1.5.28 - the ripple, then nothing.
       "Nothing newer" stays quiet unless he asked, because that is not news; "it did not install" is. */
    if (kind === "failed") toast(failureWords(a, b));
    else if (state.manualCheck) toast(t("up_to_date") + " · " + (String(b || a || "") || APP_VERSION));
    if (state.route === "settings") render(); else drawBanner();
    return;
  }
  if (kind === "feed") {
    let f = null;
    try { f = JSON.parse(a); } catch { return; }
    if (!f || !f.apk || !/^[0-9a-f]{64}$/i.test(String(f.sha256 || "")) || !(Number(f.size) > 0)) return;
    let mine = 0;
    try { mine = Number(nat.versionCode()) || 0; } catch { mine = 0; }
    if (!mine || Number(f.versionCode) <= mine) {
      state.banner = null; state.updateState = "idle";
      if (state.manualCheck) toast(t("up_to_date") + " · " + APP_VERSION);
    } else {
      state.banner = { version: f.versionName || String(f.version || ""), notes: f.notes || {}, apk: f.apk,
        sha256: f.sha256, size: Number(f.size), versionCode: Number(f.versionCode) };
      state.updateState = "ready";
    }
    if (state.route === "settings") render(); else drawBanner();
    return;
  }
  if (kind === "nofeed") {
    state.updateState = "idle";
    if (state.manualCheck) toast(t("update_fail"));
    if (state.route === "settings") render();
    return;
  }
  if (kind === "busy" || !state.banner) return;
  if (kind === "started") state.updateState = "applying";
  else if (kind === "progress") { state.updateState = "applying"; state.updPct = Number(a) || 0; }
  else if (kind === "verifying" || kind === "installing" || kind === "confirm") state.updateState = "applying";
  else if (kind === "installed") state.updateState = "idle";
  else if (kind === "needsource" || kind === "noperm") { state.updateState = "ready"; toast(t("update_source")); }
  /* 'failed' and 'badhash' still say the retryable thing: a download can be retried, a wrong-hash file
     can be fetched again, and a key mismatch - which cannot - is answered above. */
  else if (kind === "failed") {
    state.updateState = "idle"; state.banner = null; toast(failureWords(a, b)); drawBanner(); return;
  }
  else if (kind === "badhash") {
    state.updateState = "idle"; state.banner = null; toast(t("upd_badhash")); drawBanner(); return;
  }
  if (state.route === "settings") render(); else drawBanner();
};

/* THE ONE UPDATE FAILURE THAT SAYS WHAT IT IS, AND WHAT TO DO.
   The words for the reason are the native row's own (nativeui/UpdateRow.java), which said this
   correctly and was unreachable while NATIVE_UI is false - so the build that could explain the problem
   was never the build anybody was running. It lives in the page now, in both languages, with the two
   steps that do work and both addresses they work from. */
function sayKeyChanged() {
  state.updateState = "blocked";
  state.banner = null;
  if (state.route === "settings") render(); else drawBanner();
}

/* WHICH FAILURE IT WAS, IN WORDS A PERSON CAN ACT ON.
   The shell reports the step and a short code ('install'/'download', then 'net', 'storage', 'cancelled',
   'blocked', 'invalid', 'statusN'). The page used to paste the step word onto the end of the sentence, so
   a person read "could not reach the update right now · download" - the second half is the shell's own
   name for what it was doing, and it also called a full disk a network problem. Each code with a known
   cause now gets the sentence the native row already carried; the rest keep the retryable line, because
   for a download most of them are. A key mismatch never reaches here - it is answered above. */
function failureWords(a, b) {
  if (b === "storage" || (a === "download" && b === "disk")) return t("upd_no_space");
  if (b === "cancelled") return t("upd_cancelled");
  if (a === "install") return t("upd_install_failed");
  return t("update_fail");
}

function drawBanner() {
  const slot = document.getElementById("bannerSlot");
  /* THE APP COMES FIRST. The notice used to sit above the header, so on a phone the order was the clock, news about
     the program, and only then the program's mark and the screen's name - and a sticky header would have stuck under
     a banner instead of at the top of the screen. It is placed inside the content, directly under the header, and
     taken out again on every pass so a re-render cannot leave a copy behind. */
  document.querySelectorAll("#view > .banner").forEach((e) => e.remove());
  /* NOT PLACED UNDER THE HEADER YET. Moving the notice into the view to sit under the header works in the DOM - it is
     a sibling of the header, measured - but the header's own box reaches 96px and its stacking order draws over the
     notice, so the frame showed a ghost with the text hidden. The fix is for the notice to be rendered BY the view
     (one markup fragment, in the screen's own header block) rather than moved into it afterwards. Until that is done
     the notice stays in its slot above the content, where it is legible. */
  const blocked = state.updateState === "blocked";
  document.body.classList.toggle("has-banner", !!(state.banner || blocked));
  if (blocked) {
    slot.innerHTML = `<div class="banner blocked" role="alert"><div class="tx">
      <b>${t("upd_key_title")}</b>
      <small>${t("upd_key_why")}</small>
      <small>${t("upd_key_steps")}</small>
      <small>${t("upd_key_keeps")}</small></div>
      <div class="updlinks"><button class="go" id="updDl1">${t("upd_key_get")}</button>
      <button class="go ghost" id="updDl2">${t("upd_key_mirror")}</button>
      <button class="quiet" id="updOk">${t("upd_key_ok")}</button></div></div>`;
    document.getElementById("updDl1").onclick = () => openDownload(UPDATE_DOWNLOAD_LINKS[0]);
    document.getElementById("updDl2").onclick = () => openDownload(UPDATE_DOWNLOAD_LINKS[1]);
    document.getElementById("updOk").onclick = () => { state.updateState = "idle"; drawBanner(); };
    placeBanner();
    return;
  }
  if (!state.banner) { slot.innerHTML = ""; return; }
  const v = state.banner;
  slot.innerHTML = `<div class="banner"><div class="tx"><b>${t("update_ready")} · ${v.version}</b>
    <small>${tt(v.notes || {})}</small></div><button class="go" id="doUpdate">${t("update_now")}</button></div>`;
  document.getElementById("doUpdate").onclick = applyUpdate;
  placeBanner();
}
/* the notice belongs to the screen, so it is drawn under the screen's header and moves with it */
function placeBanner() {
  const slot = document.getElementById("bannerSlot");
  const bar = slot.firstElementChild;
  const view = document.getElementById("view");
  const hd = view && view.querySelector(".hd");
  /* a SIBLING of the header inside the view, not a child of it: the header is a flex row, so a child of it becomes a
     flex item and the notice wrapped onto a second line inside the header's own box, where the header's stacking
     order drew over it. The parent is checked rather than assumed. */
  if (bar && hd && hd.parentElement === view) {
    /* INSIDE the header, as its last line, not after it. The header is sticky, so a notice after it can be scrolled
       under it, and the two frames that came out of placing it there showed exactly that: the notice's box at
       hd.top+48 while the header's box ran to hd.bottom. Inside the header it is part of the same box, it cannot be
       overlapped, and it stays on screen with the header. */
    hd.appendChild(bar);
    /* the slot the notice came out of was holding 48px of layout above the view, so the header's sticky offset was
       computed against a scrollport that then moved. Forcing the layout to settle here is what makes the header and the
       notice agree in the same frame instead of a frame later. */
    void view.offsetHeight;
    /* what the DOM says at the moment of insertion, because measuring the result twice told me two different stories */
    try {
      window.__noticeLog = (window.__noticeLog || []).concat([{
        parent: bar.parentElement ? (bar.parentElement.className || bar.parentElement.tagName) : null,
        prev: bar.previousElementSibling ? (bar.previousElementSibling.className || bar.previousElementSibling.tagName) : null,
        next: bar.nextElementSibling ? (bar.nextElementSibling.className || bar.nextElementSibling.tagName) : null,
        hdBottom: Math.round(hd.getBoundingClientRect().bottom), barTop: Math.round(bar.getBoundingClientRect().top),
        hdH: Math.round(hd.getBoundingClientRect().height), scroll: document.getElementById("view").scrollTop
      }]);
    } catch (e) {}
  }
}
function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast"; el.textContent = msg;
  document.getElementById("app").appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

/* ---------- the course, fetched when it is wanted ---------- */
/* content.js is the course itself: 158 KB of subjects, units and lessons, and the door reads none of it.
   It used to be a <script> in the document, so the door could not paint until the whole course had been
   downloaded and parsed. It is fetched after the first screen is up and every screen that needs it waits
   for it, so a phone on a slow connection gets the door first and the course a moment later. */
let contentLoad = null;
function ensureContent() {
  if (window.CONTENT) return Promise.resolve();
  if (!contentLoad) {
    contentLoad = new Promise((res, rej) => {
      const el = document.createElement("script");
      el.src = "content.js";
      /* ONLOAD IS NOT ARRIVAL. A script that comes back as HTML - which is what a server answers for a file
         it does not have - loads, fails to parse, and fires onload anyway. Resolving on onload alone sent the
         caller round again with no course and no error, which is how a press on the door froze the page on
         2026-12-19. The promise is kept only when the course is actually there. */
      el.onload = () => { if (window.CONTENT) {
        /* THE COURSE ARRIVED, AND HOW BIG IT IS. Without this line a door that never got its course and a door that
           got one and drew it look the same in a frame, and the only way to tell was to guess. */
        try { console.log("AlHayatContent: loaded subjects=" + ((window.CONTENT.subjects || []).length)); } catch (e) {} /* the items join the course here, because this is the first moment both
         files exist in the page (see content-merge.js) */ if (window.ahMergeItems) window.ahMergeItems(); if (window.ahMergeLessons) window.ahMergeLessons(); res(); } else { console.log("AlHayatContent: loaded but carried no course"); contentLoad = null; rej(new Error("content.js loaded but carried no course")); } };
      el.onerror = () => {
        contentLoad = null;
        /* WHAT THE SERVER SAID, NOT ONLY THAT IT SAID NO. A script tag reports no status, so the same URL is asked
           for once more and its status and type are logged: 404 means the package has no course file, 200 with
           text/html means the server answered with the page, and a network error means the request never left. */
        try {
          fetch("content.js", { cache: "no-store" }).then((r) => {
            console.log("AlHayatContent: failed status=" + r.status + " type=" + (r.headers.get("content-type") || "?") +
                        " len=" + (r.headers.get("content-length") || "?"));
          }).catch((e) => { console.log("AlHayatContent: failed to reach content.js " + (e && e.message ? e.message : e)); });
        } catch (e) {}
        rej(new Error("content.js did not load"));
      };
      document.head.appendChild(el);
    });
  }
  return contentLoad;
}
const needsContent = (r) => String(r || "").split("/")[0] !== "welcome";

/* ---------- boot ---------- */
function boot() {
  if (location.hash) state.route = location.hash.replace(/^#\//, "") || "room";
  /* THE PHONE'S CALL OPENS THE PAGE'S OWN ROOM, AND ASKS FOR THE MIC OR THE SCREEN ON THE WAY IN. Measured 2026-12-25:
   the native room has no mic and no screen share, so the two controls there open this page with ?mic=1 or ?share=1 and
   the page presses its own control once it is up. The prompt, the refusal and the words are the page's own, and the
   capture stops with the page because the screen that hosts it stops it on the way out. */
const AUTO_MEDIA = (QS.get("mic") ? "micBtn" : QS.get("share") ? "startShare" : "");
if (AUTO_MEDIA) setTimeout(function () { const b = document.getElementById(AUTO_MEDIA); if (b) b.click(); }, 1600);

clock(); setInterval(clock, 20000);
  battery(); setInterval(battery, 60000);
  probeClassroom();
  /* A cold start with no name has nothing to show but the door, and the door needs none of the course. The
     default route is the room, and the room is made of the course, so without this the first paint waited
     for 158 KB of lessons: measured on the live host 2026-12-19, the door painted at 1,259 ms on this build
     against 566 ms on the one before the split. The door goes up first, whatever the course is doing. */
  if (!((NATIVE && NATIVE.name) || LS.get("ah.name", null))) state.route = "welcome";
  try { console.log("boot route=" + state.route + " name=" + (((NATIVE && NATIVE.name) || LS.get("ah.name", null)) ? "yes" : "no")); } catch (e) {}
  const savedView = state.view[sectionOf(state.route)];
  if (savedView && savedView.route === state.route) pendingScroll = savedView.scroll || 0;   // a reload lands where he was
  /* The splash leaves when the first screen is painted, not after a fixed wait. It used to be a 1,250 ms
     timer: measured on a mid-range phone profile the door was ready at 566 ms and the person sat looking at
     the opening until 1,791 ms - 1.2 s of waiting while nothing was loading. The opening still plays; it
     just stops holding the app back. The floor keeps the mark from blinking for a frame on a fast device. */
  const born = performance.now();
  /* A SPLASH MUST NOT BE ABLE TO TRAP ANYONE. It used to leave only after the first render succeeded, so
     any boot path that never got there - a course fetch that never settled, a route that threw, a service
     worker serving a half-cached shell - left the mark and الحياة on the screen for ever. That is the state
     he was holding on 2026-12-19 in 1.5.32: the app sat on the opening and never opened. So it leaves on
     the first paint, on an error, or on a timeout, and what it leaves behind is the door, which needs
     nothing at all. */
  let splashGone = false;
  const splashAway = () => {
    if (splashGone) return;
    splashGone = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const left = Math.max(0, 600 - (performance.now() - born));
      setTimeout(() => { const el = document.getElementById("splash"); if (el) el.classList.add("gone"); }, left);
    }));
  };
  /* A SCREEN THAT DRAWS NOTHING IS A FAILURE THIS APP MUST NOT BE ABLE TO SHOW. On 2026-12-19 a phone
     showed a bare background with one pill on it: the first render threw (a half-installed service worker
     can serve an index.html from one build beside an app.js from another), the throw was caught, and the
     view stayed empty - the splash was gone, so the person was left looking at a gradient. Caught is not
     the same as drawn. So the first screen is checked: if the view came out empty, the door is drawn
     instead, and if even that comes out empty the person is told, in words, rather than shown nothing.

     THE SENTENCE IS UNCONDITIONAL, AND IT DOES NOT DEPEND ON THE VIEW EXISTING. It used to be written into
     #view - so the one case it was written for, a shell whose index.html and app.js are not from the same
     build, could take the view itself away and leave the sentence nowhere to go: render() threw on a null
     #view, the check below found no view to test, and the screen stayed a gradient. Now the sentence is a
     string that is put wherever there is to put it - the view if it is there, the document body if it is
     not - and nothing in that path calls anything that can throw the same way the render did. */
  const sayItPlainly = () => {
    const html = '<div id="plain" style="padding:28px 18px;text-align:center;font:16px/1.8 Cairo,system-ui,sans-serif">'
      + '<div style="font-size:17px;font-weight:700;margin-bottom:10px">التطبيق محتاج يتقفل ويتفتح</div>'
      + '<div style="opacity:.8">اقفل التطبيق من الزرار الأخير وافتحه تاني. لو فضل كده، كلّم المدرّب.</div></div>';
    try {
      const v = document.getElementById("view");
      if (v) { v.innerHTML = html; return; }
    } catch (_) {}
    try {
      if (document.body) document.body.insertAdjacentHTML("beforeend", html);
    } catch (_) {}
  };
  const drawFirstScreen = () => {
    try { render(); } catch (e) { try { console.error("the first screen failed to draw", e); } catch (_) {} }
    const drawn = () => {
      const v = document.getElementById("view");
      return !!(v && String(v.innerHTML || "").trim());
    };
    if (!drawn()) {
      /* A ROUTE THAT DRAWS NOTHING FALLS TO THE DOOR, AND THE DOOR LOOKS LIKE A SIGN-IN PROBLEM. Measured
         2026-12-25: with the app's session in the store (token=32) and the route on code, the frame was still the
         door - because this line is what put it there. It now says which route drew nothing and what the render
         caught, so the next frame comes with its reason attached. */
      try { console.log("first-draw empty route=" + state.route + " err=" + JSON.stringify(state.renderError || null)); } catch (e) {}
      try {
        state.route = "welcome";
        render();
      } catch (e) { try { console.error("the door failed to draw too", e); } catch (_) {} }
    }
    if (!drawn()) sayItPlainly();
    splashAway();
  };
  const firstScreen = drawFirstScreen;
  // The last resort, and it is unconditional: whatever the boot is waiting for, the opening clears.
  /* THE SPLASH IS CAPPED AT 1600ms, NOT 2500. He said the opening is the mark once and then the app: a splash
     that waits on a slow boot is the app holding him, so the cap is shorter than the time a slow first paint
     can take, and the screen behind it is already the app's own ground. */
  setTimeout(splashAway, 1600);
  if (needsContent(state.route) && !window.CONTENT) {
    /* A reload that lands on a screen made of the course waits for it - but only briefly, and never at the
       cost of the screen. If the course is not here within 700 ms the door goes up (it needs nothing) and
       the room is drawn when the course arrives. A student looking at a splash is worse than a student
       looking at the door for a moment. */
    let settled = false;
    const toDoor = () => {
      try { console.log("todoor from route=" + state.route + " content=" + (window.CONTENT ? "yes" : "no") + " state=" + state.contentState); } catch (e) {}
      if (settled) return;
      settled = true;
      state.route = "welcome";
      firstScreen();
    };
    const patience = setTimeout(toDoor, 700);
    /* A SENTENCE FOR THE STUDENT WHO IS ACTUALLY WAITING. A fast start shows the door and the course arrives
       behind it, so nothing needs saying. A slow one sits on a door that says nothing about the subjects being
       on their way - so if they have not arrived after a second, the door says so, and it is taken away again
       the moment they do. */
    /* TWO AND A HALF SECONDS, NOT ONE. One second is a fast connection's second: on a shared phone connection a
       working app showed "المواد لسه بتوصل" nearly every time it opened, so the card told the truth and read as a
       fault. 2.5 s is still immediate to a person and no longer the common case. The sentence stays, and the card
       now carries the retry in this state as well as in the failed one - a screen that says the materials have not
       arrived and offers nothing tells a student they are stuck and leaves them there. */
    setTimeout(() => { if (!window.CONTENT && state.contentState !== 'failed') { state.contentState = 'slow'; try { console.log('AlHayatContent: state=slow'); } catch (e) {} render(); } }, 2500);
    ensureContent().then(() => {
      try { console.log("content-ok " + (window.CONTENT ? "content" : "none")); } catch (_) {}
      if (settled) { if (LS.get("ah.name", null)) firstScreen(); return; }
      settled = true; clearTimeout(patience); firstScreen();
    }).catch((e) => { try { console.log("content-failed " + (e && e.message ? e.message : e)); } catch (_) {} clearTimeout(patience); state.contentState = 'failed'; try { console.log('AlHayatContent: state=failed'); } catch (e) {} toDoor(); });
  } else {
    firstScreen();
    /* THE SAME SECOND ON A RETURNING STUDENT'S SCREEN. This branch is a route that needs no course, so the door
       is already up; a second later, if the course still has not arrived, the door says so in a sentence. It was
       first written as a block inside the room - measured 2026-12-23: unreachable, because a cold landing on a
       course route is taken over by the door at 700 ms, so the block could never render and was removed rather
       than shipped unproved. The sentence a student actually reads is this one. */
    setTimeout(() => { if (!window.CONTENT && !needsContent(state.route)) { state.contentState = 'slow'; try { console.log('AlHayatContent: state=slow'); } catch (e) {} render(); } }, 2500);
    /* The course is walked once here, behind the door, so that the tap on ادخل does not pay for the first
       walk of it. Measured: the room's first render went from 114 ms to 193 ms when the course stopped
       loading with the document, because that walk moved from the boot to the tap. */
    ensureContent().then(() => { try { lessonList(); } catch (e) {} }).catch(() => {});
  }
  if ("serviceWorker" in navigator) {
    /* updateViaCache none, and the new worker takes over at once: a worker that stays "waiting" is what
       serves one build's index.html beside another build's app.js, and the screen that comes out of that is
       the blank one above. A shell that is replaced whole cannot be half-old. */
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
      /* A WORKER ALREADY WAITING IS THE ONE THAT NEVER ACTIVATES. updatefound fires for a worker installed
         in THIS session; one installed last time and still waiting was never asked to skip, so a student who
         never saw the notice kept the old shell for as long as the tab lived. It is asked here, on load,
         unconditionally - the notice is a way to hurry an update, not the only way one can happen. */
      try { if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" }); } catch (_) {}
      try { reg.addEventListener("updatefound", () => { const w = reg.installing; if (w) w.addEventListener("statechange", () => { if (w.state === "installed") { try { w.postMessage({ type: "SKIP_WAITING" }); } catch (_) {} try { reg.waiting && reg.waiting.postMessage({ type: "SKIP_WAITING" }); } catch (_) {} } }); }); } catch (_) {}
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) checkForUpdate(false);
        });
      });
    }).catch(() => {});
  }
  /* ONE RELOAD WHEN THE NEW WORKER TAKES OVER, and never a second: a page that reloads on every
     controllerchange is a page that can loop. */
  try {
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (state.workerReloaded) return;
      state.workerReloaded = true;
      location.reload();
    });
  } catch (_) {}
  resolveIdentity().then(() => { if (LS.get("ah.token", null)) connect(); });
  setTimeout(() => checkForUpdate(false), 1200);
  /* Launch is one check. After that every few hours, never while the app is in the background, and a
     failed check waits longer instead of coming back on the same beat. 20 s was 180 requests an hour
     for every instance left open, and that single timer was the floor of the Workers quota the fleet
     hit - an app that updates itself does not need to ask three times a minute. */
  const UPDATE_EVERY_MS = 3 * 60 * 60 * 1000;
  let updateTimer = null, updateFails = 0, lastUpdateCheck = Date.now();
  function scheduleUpdateCheck(ms) {
    clearTimeout(updateTimer);
    updateTimer = setTimeout(runUpdateCheck, Math.round(ms * (1 + Math.random() * 0.2)));   // jitter, so a fleet does not ask in one voice
  }
  async function runUpdateCheck() {
    updateTimer = null;
    if (document.visibilityState === "hidden") { scheduleUpdateCheck(UPDATE_EVERY_MS); return; }   // never while it is in the background
    lastUpdateCheck = Date.now();
    try {
      await checkForUpdate(false);
      updateFails = 0;
      scheduleUpdateCheck(UPDATE_EVERY_MS);
    } catch {
      updateFails = Math.min(updateFails + 1, 4);
      scheduleUpdateCheck(UPDATE_EVERY_MS * Math.pow(2, updateFails));   // 3 h, 6 h, 12 h, 24 h - the base is UPDATE_EVERY_MS, and it is three hours, not six
    }
  }
  scheduleUpdateCheck(UPDATE_EVERY_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || updateTimer) return;
    if (Date.now() - lastUpdateCheck >= UPDATE_EVERY_MS) runUpdateCheck();   // it came back after a long time away
  });
}
window.addEventListener("beforeunload", () => {
  saveView(sectionOf(state.route));
  LS.set("ah.view", state.view);
});
applyTheme();
try { window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (state.theme === "system") { applyTheme(); render(); } }); } catch {}
window.addEventListener("hashchange", () => {
  const r = location.hash.replace(/^#\//, "") || "room";
  if (r !== state.route) { state.route = r; render(); }
});
document.addEventListener("DOMContentLoaded", boot);
