#!/usr/bin/env node
// Does the page draw the update offer the shell hands it, and when it does not, does it say why?
//
// The fault this exists for: the shipped shell logs "check: available version 1.10.22" and the page
// shows no offer, with nothing anywhere saying whether the event arrived, whether a listener was
// attached, or whether the bridge read rejected. Both catches in the page were empty, so "rejected"
// and "never there" looked the same from outside.
//
// Each case loads the real page in headless Chrome with a stub that behaves like preload.js plus the
// main process, then reads back two things the page writes on <body>: data-ota-log (window.__lucidOtaLog)
// and data-ota-card (whether #otacard is in the document and which class it carries). Nothing here
// clicks anything: the defect is that no offer appears without a person doing something.
//
// Usage:
//   node tools/release/lucid-update-card-test.mjs                       # the page in this tree
//   node tools/release/lucid-update-card-test.mjs --page /tmp/www/index.html
//   node tools/release/lucid-update-card-test.mjs --chrome /usr/bin/chromium
//
// Exit 0 every case landed, 1 a case landed wrong, 3 the browser or the page could not be used.

import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const pagePath = arg("--page", join(here, "..", "..", "lucid-web", "index.html"));
const chrome = arg("--chrome", "google-chrome");

let page;
try {
  page = readFileSync(pagePath, "utf8");
} catch (e) {
  console.log(`COULD-NOT-MEASURE the page could not be read at ${pagePath}: ${e.message}`);
  process.exit(3);
}
const MARKER = "<script>/* In-app update card.";
if (!page.includes(MARKER)) {
  console.log(`COULD-NOT-MEASURE ${pagePath} carries no in-app update card block, so no case can run against it`);
  process.exit(3);
}

// The stub is the shell: preload.js exposes update.{state,check,download,onState}, the main process
// answers the first two with the object its own log line describes.
function stub(kind) {
  return `<script>
(function(){
  var listeners=[];
  var AVAIL={app:'lucid',os:'windows',current:'1.10.21',status:'available',version:'1.10.22',url:'https://x/LUCID.Setup.1.10.22.exe',sha256Url:'https://x/sha',checks:1,error:null,errorKind:null,target:null,file:'LUCID.Setup.1.10.22.exe',verified:false,handed:false,progress:0};
  var IDLE={app:'lucid',os:'windows',current:'1.10.21',status:'idle',version:null,checks:0,error:null,errorKind:null};
  function report(){
    var c=document.getElementById('otacard');
    document.body.setAttribute('data-ota-card', c ? ('present:'+(c.className||'(no class)')) : 'absent');
    document.body.setAttribute('data-ota-text', c ? (c.textContent||'') : '');
    try{document.body.setAttribute('data-ota-log', JSON.stringify(window.__lucidOtaLog||[]));}catch(e){document.body.setAttribute('data-ota-log','unreadable');}
    document.body.setAttribute('data-ota-perm', window.__permOpened?'opened':'not-opened');
  }
  setTimeout(report, 1400);
  var KIND=${JSON.stringify(kind)};
  if(KIND==='bridge-missing') return;
  /* The phone's bridge: a Capacitor plugin registered as LucidUpdate. Same four calls the desktop
     shell exposes, so the card must take one code path for both and never notice which it is on. */
  if(KIND.indexOf('android-')===0){
    window.__permOpened=false;
    var listeners2=[];
    var AVAIL2={status:'available',version:'1.10.39',current:'1.10.38',target:'https://x/LUCID-1.10.39-release.apk'};
    window.Capacitor={Plugins:{LucidUpdate:{
      state:function(){ return Promise.resolve({state:AVAIL2}); },
      check:function(){ return Promise.resolve({state:AVAIL2}); },
      download:function(){
        if(KIND==='android-permission') return Promise.resolve({state:{status:'error',errorKind:'permission',error:'Android has not allowed this app to install packages yet, so the installer was not opened',current:'1.10.38'}});
        /* The feed advertised a version whose APK is not there - the shape the site was in for a few
           minutes on 14 December. The card must stop offering an install and say it could not install,
           with Try again, rather than keep an offer up that cannot be pressed into anything. */
        if(KIND==='android-missing') return Promise.resolve({state:{status:'error',errorKind:'missing',error:'the feed advertises 1.10.39 and its APK answered 404, so there is nothing to install yet and what is installed is unchanged',current:'1.10.38'}});
        return Promise.resolve({state:{status:'handed',version:'1.10.39',current:'1.10.38'}});
      },
      openInstallPermission:function(){ window.__permOpened=true; return Promise.resolve({opened:true}); },
      addListener:function(ev,cb){ listeners2.push(cb); return Promise.resolve({}); }
    }}};
    if(KIND==='android-missing'){
      setTimeout(function(){ var b=document.querySelector('#otacard .ota-go'); if(b) b.click(); }, 700);
    }
    if(KIND==='android-permission'){
      /* The first press is the one that asks for a download and is refused for the permission; the
         second is the one that must go to the settings screen instead of asking again. */
      setTimeout(function(){ var b=document.querySelector('#otacard .ota-go'); if(b) b.click(); }, 700);
      setTimeout(function(){ var b=document.querySelector('#otacard .ota-go'); if(b) b.click(); }, 1100);
    }
    return;
  }
  var rejected=new Error('no handler registered for lucid:update:state');
  window.aethonDesktop={update:{
    state:function(){ return KIND==='state-rejected' ? Promise.reject(rejected) : Promise.resolve(KIND==='late-push'?IDLE:AVAIL); },
    check:function(){ return KIND==='state-rejected' ? Promise.reject(rejected) : Promise.resolve(KIND==='late-push'?IDLE:AVAIL); },
    download:function(){ return Promise.resolve(AVAIL); },
    onState:function(cb){ listeners.push(cb); }
  }};
  if(KIND==='late-push'){ setTimeout(function(){ listeners.forEach(function(cb){ cb(AVAIL); }); }, 500); }
  if(KIND==='card-removed'){ setTimeout(function(){ var c=document.getElementById('otacard'); if(c&&c.parentNode) c.parentNode.removeChild(c); }, 500); }
})();
</script>
`;
}

const cases = [
  { kind: "offer-at-load", wantCard: true, wantVersion: "1.10.22", wantLog: ["bridge-present", "state"], why: "the shell offers a build and the page draws it" },
  { kind: "late-push", wantCard: true, wantVersion: "1.10.22", wantLog: ["pushed"], why: "a state that arrives after the page loaded still reaches a listener" },
  { kind: "state-rejected", wantCard: false, wantLog: ["state-rejected"], why: "a rejected bridge read is named instead of swallowed" },
  { kind: "bridge-missing", wantCard: false, wantLog: ["bridge-missing"], why: "a page with no desktop bridge says so" },
  { kind: "card-removed", wantCard: true, wantVersion: "1.10.22", wantLog: ["reattached"], why: "a card taken out of the document by a rebuild is put back" },
  { kind: "android-offer", wantCard: true, wantVersion: "1.10.39", wantLog: ["bridge-present"], wantText: ["Update"], why: "the phone's LucidUpdate plugin is used as the update bridge, and the button offers to install rather than to refresh" },
  { kind: "android-permission", wantCard: true, wantText: ["Open settings"], wantPerm: true, why: "a phone that has not allowed installs gets the settings sentence, and the second press opens the settings screen instead of downloading again" },
  { kind: "android-missing", wantCard: true, wantText: ["Could not install the update.", "Try again"], wantNoText: ["1.10.39"], why: "a version advertised with no artifact stops offering an install, says it could not install, and offers Try again" },
];

function run(c) {
  const dir = mkdtempSync(join(tmpdir(), "ota-"));
  const file = join(dir, "index.html");
  writeFileSync(file, page.replace(MARKER, stub(c.kind) + MARKER), "utf8");
  let dom;
  try {
    dom = execFileSync(chrome, [
      "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
      "--virtual-time-budget=4000", "--dump-dom", "file://" + file,
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    return { ok: false, why: `chrome could not load the page: ${e.message}` };
  }
  const attr = (n) => {
    const m = new RegExp(`data-ota-${n}="([^"]*)"`).exec(dom);
    return m ? m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">") : null;
  };
  const card = attr("card");
  const text = attr("text") || "";
  const logRaw = attr("log");
  let log = null;
  try { log = logRaw ? JSON.parse(logRaw) : null; } catch { log = null; }
  if (card === null) return { ok: false, why: "the page never reported a card state, so nothing was measured" };

  const present = card.startsWith("present");
  const up = /(^|\s)up(\s|$)/.test(card.replace("present:", ""));
  const whats = (log || []).map((e) => e.what);
  const notes = [];
  if (c.wantCard && !(present && up)) notes.push(`no visible card (card=${card})`);
  if (!c.wantCard && present && up) notes.push(`a card was shown when none was expected (card=${card})`);
  if (c.wantVersion && !text.includes(c.wantVersion)) notes.push(`card does not name ${c.wantVersion} (text=${JSON.stringify(text.slice(0, 80))})`);
  for (const w of (c.wantText || [])) if (!text.includes(w)) notes.push(`the card does not say "${w}" (text=${JSON.stringify(text.slice(0, 120))})`);
  for (const w of (c.wantNoText || [])) if (text.includes(w)) notes.push(`the card still says "${w}" when it should have stopped offering it (text=${JSON.stringify(text.slice(0, 120))})`);
  if (c.wantPerm && attr("perm") !== "opened") notes.push(`the settings screen was not opened (perm=${attr("perm")})`);
  for (const w of (c.wantLog || [])) if (!whats.includes(w)) notes.push(`the page log has no "${w}" (log=${JSON.stringify(whats)})`);
  return { ok: notes.length === 0, why: notes.join("; "), log: whats };
}

let bad = 0;
for (const c of cases) {
  const r = run(c);
  if (r.ok) {
    console.log(`ok    ${c.kind}: ${c.why}`);
  } else {
    bad++;
    console.log(`FAIL  ${c.kind}: ${r.why}`);
  }
}
console.log(bad === 0
  ? `lucid-update-card-test: PASS (${cases.length} cases against ${pagePath})`
  : `lucid-update-card-test: FAIL (${bad} of ${cases.length} cases against ${pagePath})`);
process.exit(bad === 0 ? 0 : 1);
