/* OMNIVERSE HTML guard — last line of defence for every `innerHTML =` / insertAdjacentHTML in the app.
 * The markup is parsed once, in an inert <template>, the resulting DOM is cleaned and only then moved into
 * the page (never re-serialised, so no mutation-XSS). The app uses no inline handlers, so nothing legitimate is lost. */
(function () {
  'use strict';
  if (typeof Element === 'undefined' || window.__omniGuard) return;
  var XHTML = 'http://www.w3.org/1999/xhtml';
  var BAD_TAGS = /^(script|iframe|frame|frameset|object|embed|applet|base|meta|portal|noembed|noframes)$/i;
  var URL_ATTRS = /^(href|src|xlink:href|action|formaction|data|poster|background|ping|codebase|longdesc|manifest|cite|usemap|lowsrc|dynsrc)$/i;
  var NATIVE_CTX = /^(template|textarea|style|script|title|noscript|iframe|xmp|plaintext|noembed|noframes|select|table|thead|tbody|tfoot|tr|colgroup)$/i;
  var ANIM = /^(animate|set|animatetransform|animatemotion)$/i;

  function dangerousUrl(v) {
    var s = String(v).replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\ufeff]+/g, '').toLowerCase();
    return /^(javascript|vbscript|livescript|mocha):/.test(s) ||
      /^data:(?!image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,])/.test(s);
  }
  function cleanElement(el) {
    var tag = el.localName;
    if (BAD_TAGS.test(tag)) { el.remove(); return false; }
    if (ANIM.test(tag)) {
      var an = el.getAttribute('attributeName');
      if (an && /^(on|(xlink:)?href|formaction|srcdoc)/i.test(an)) { el.remove(); return false; }
    }
    var attrs = el.attributes;
    for (var i = attrs.length - 1; i >= 0; i--) {
      var a = attrs[i], n = a.name.toLowerCase();
      if (n.indexOf('on') === 0 || n === 'srcdoc') { el.removeAttribute(a.name); continue; }
      if (URL_ATTRS.test(n) && dangerousUrl(a.value)) { el.removeAttribute(a.name); continue; }
      if (n === 'style' && /expression\s*\(|javascript:|behavior\s*:|-moz-binding/i.test(a.value)) el.removeAttribute(a.name);
    }
    if (tag === 'use') {
      var h = el.getAttribute('href') || el.getAttribute('xlink:href');
      if (h && h.charAt(0) !== '#') { el.removeAttribute('href'); el.removeAttribute('xlink:href'); }
    }
    return true;
  }
  function cleanTree(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT), n, list = [];
    while ((n = w.nextNode())) list.push(n);
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (!root.contains(el)) continue;                       // already removed with its parent
      if (cleanElement(el) && el.localName === 'template' && el.content) cleanTree(el.content);
    }
  }

  var proto = Element.prototype;
  var d = Object.getOwnPropertyDescriptor(proto, 'innerHTML');
  if (!d || !d.set) return;
  var nativeSet = d.set;

  Object.defineProperty(proto, 'innerHTML', {
    configurable: true, enumerable: d.enumerable, get: d.get,
    set: function (v) {
      var html = v === null ? '' : String(v);
      if (html.indexOf('<') < 0) { nativeSet.call(this, html); return; }
      if (this.namespaceURI !== XHTML || NATIVE_CTX.test(this.localName)) {      // keep native parsing context, clean in place
        nativeSet.call(this, html);
        cleanTree(this.localName === 'template' && this.content ? this.content : this);
        return;
      }
      try {
        var t = document.createElement('template');
        nativeSet.call(t, html);                                                  // inert: no loads, no handlers
        cleanTree(t.content);
        while (this.firstChild) this.removeChild(this.firstChild);                // (replaceChildren is missing on older WebViews)
        this.appendChild(t.content);
      } catch (err) {                                                             // never break the app: fall back to native + in-place clean
        nativeSet.call(this, html);
        cleanTree(this);
      }
    }
  });

  var nativeIAH = proto.insertAdjacentHTML;
  proto.insertAdjacentHTML = function (pos, html) {
    html = String(html);
    if (html.indexOf('<') < 0) return nativeIAH.call(this, pos, html);
    var t = document.createElement('template');
    nativeSet.call(t, html);
    cleanTree(t.content);
    var f = t.content, p = String(pos).toLowerCase();
    if (p === 'beforebegin') { if (this.parentNode) this.parentNode.insertBefore(f, this); }
    else if (p === 'afterbegin') this.insertBefore(f, this.firstChild);
    else if (p === 'beforeend') this.appendChild(f);
    else if (p === 'afterend') { if (this.parentNode) this.parentNode.insertBefore(f, this.nextSibling); }
    else throw new DOMException('The value provided (' + pos + ') is not one of beforebegin, afterbegin, beforeend, afterend.', 'SyntaxError');
  };
  Object.defineProperty(window, '__omniGuard', { value: true });
})();

(()=>{var zf=Object.defineProperty;var Rs=(n,t)=>()=>(n&&(t=n(n=0)),t);var Hf=(n,t)=>{for(var e in t)zf(n,e,{get:t[e],enumerable:!0})};var id,sd=Rs(()=>{id=["en","ar","af","sq","am","hy","az","eu","be","bn","bs","bg","ca","ceb","ny","zh-CN","zh-TW","hr","cs","da","nl","et","tl","fi","fr","fy","gl","ka","de","el","gu","ht","ha","he","hi","hu","is","ig","id","ga","it","ja","jw","kn","kk","km","rw","ko","ku","ky","lo","la","lv","lt","mk","mg","ms","ml","mt","mi","mr","mn","my","ne","no","ps","fa","pl","pt","pa","ro","ru","gd","sr","sn","sd","si","sk","sl","so","es","su","sw","sv","tg","ta","te","th","tr","uk","ur","ug","uz","vi","yi","or","co","haw"]});function vr(){return da}function x(n){return da==="en"||!Is?n:Is[n]||n}async function rd(n){let t=["/i18n/"+n,"i18n/"+n,"./i18n/"+n];for(let e of t)try{let i=await fetch(e);if(i.ok)return await i.json()}catch{}for(let e of t)try{let i=await new Promise((s,r)=>{let o=new XMLHttpRequest;o.open("GET",e),o.onload=()=>(o.status===200||o.status===0)&&o.responseText?s(o.responseText):r(),o.onerror=r,o.send()});return JSON.parse(i)}catch{}return null}async function od(){if(gr)return gr;let n=await rd("index.json");return gr=n&&n.languages&&n.languages.length>2?n:{languages:id},gr}function ad(n){try{return new Intl.DisplayNames([n],{type:"language"}).of(n)||n}catch{return n}}async function ha(n,t=!0){let e=!0;if(n!=="en"){let s=await rd(n+".json");if(s)try{localStorage.setItem("omni.dict."+n,JSON.stringify(s))}catch{}else try{s=JSON.parse(localStorage.getItem("omni.dict."+n)||"null")}catch{s=null}s?Is=s:(e=!1,Is=null,n="en")}else Is=null;da=n;let i=ca.includes(n);return document.documentElement.dir=i?"rtl":"ltr",document.documentElement.lang=n,t&&localStorage.setItem("omni.lang",n),document.dispatchEvent(new CustomEvent("omni:lang",{detail:{ok:e}})),e}async function ld(){let e=new URL(location.href).searchParams.get("lang")||localStorage.getItem("omni.lang")||"en";e&&e!=="en"?await ha(e,!0):document.documentElement.dir="ltr"}var ca,Is,da,gr,ee=Rs(()=>{sd();ca=["ar","he","fa","ur","ps","ku","sd","yi","ug"],Is=null,da="en",gr=null});var ua,k,ne=Rs(()=>{ua="omni.",k={get(n,t){try{let e=localStorage.getItem(ua+n);return e==null?t:JSON.parse(e)}catch{return t}},set(n,t){localStorage.setItem(ua+n,JSON.stringify(t)),document.dispatchEvent(new CustomEvent("omni:store:"+n))},remove(n){localStorage.removeItem(ua+n)}}});function wd(){k.get("notifs",null)||(k.set("notifs",[{id:"n1",time:Date.now(),icon:"\u{1F44B}",titleKey:"Welcome to OMNIVERSE",bodyKey:"This early build runs on your device; published spaces also appear in the shared OMNI NETWORK directory.",read:!1},{id:"n2",time:Date.now(),icon:"\u{1F9EA}",titleKey:"Demo content",bodyKey:"Worlds, notifications and market items marked DEMO are samples, not live services.",read:!1}]),Us())}function qn({icon:n="\u{1F514}",titleKey:t,bodyKey:e,app:i="OMNIVERSE"}){let s=k.get("notifs",[]);s.unshift({id:"n"+Date.now().toString(36),time:Date.now(),icon:n,titleKey:t,bodyKey:e,app:i,read:!1}),k.set("notifs",s.slice(0,50)),Us()}function Os(){return k.get("notifs",[])}function ks(n){k.set("notifs",n),Us()}function Sd(){ks(Os().map(n=>({...n,read:!0})))}function Us(){let n=k.get("notifs",[]),t=document.getElementById("notif-dot");t&&(t.hidden=!n.some(e=>!e.read))}function bd(){let n=document.getElementById("tb-notif"),t=document.getElementById("notif-panel");document.addEventListener("click",e=>{!t.hidden&&!e.target.closest("#notif-panel")&&!e.target.closest("#tb-notif")&&(t.hidden=!0)}),document.addEventListener("omni:lang",()=>{t.hidden||Ed(t)})}function xr(n){let t=Math.max(0,Math.round((Date.now()-n)/6e4));if(t<1)return x("just now");if(t<60)return t+" "+x("min ago");let e=Math.round(t/60);return e<24?e+" "+x("h ago"):Math.round(e/24)+" "+x("d ago")}function Ed(n){let t=k.get("notifs",[]);n.innerHTML=`<div class="np-card">
    <div class="np-head">${x("Notifications")}
      ${t.length?`<button class="ghost small" id="np-clear">${x("Clear all")}</button>`:""}</div>
    ${t.map(i=>`<div class="np-item">
      <span class="np-icon">${i.icon}</span>
      <div><b>${x(i.titleKey)}</b><p>${x(i.bodyKey)}</p><span class="np-time">${xr(i.time)}</span></div>
    </div>`).join("")||`<div class="np-item">${x("No notifications.")}</div>`}
  </div>`;let e=n.querySelector("#np-clear");e&&(e.onclick=()=>{k.set("notifs",[]),Us(),Ed(n)}),k.set("notifs",t.map(i=>({...i,read:!0}))),Us()}var Fs=Rs(()=>{ee();ne()});var qc={};Hf(qc,{close:()=>ui,dev:()=>Ie,initShade:()=>Gc,isOpen:()=>Vn,open:()=>$c,showVolume:()=>Wc,toggle:()=>df});function Ix(){$n=document.createElement("div"),$n.id="shade-scrim",$n.hidden=!0,re=document.createElement("div"),re.id="shade",re.setAttribute("aria-hidden","true"),document.getElementById("root").append($n,re),$n.onclick=()=>ui()}function Vn(){return re&&re.classList.contains("open")}function $c(){hi(),$n.hidden=!1,requestAnimationFrame(()=>{re.classList.add("open"),$n.classList.add("open"),re.style.transform=""}),re.setAttribute("aria-hidden","false"),Sd()}function ui(){re&&(re.classList.remove("open"),$n.classList.remove("open"),re.style.transform="",re.setAttribute("aria-hidden","true"),setTimeout(()=>{Vn()||($n.hidden=!0)},320))}function df(){Vn()?ui():$c()}function af(n,t,e,i,s){return`<div class="qs-slider ${s?"":"off"}" data-s="${n}"><span class="qs-ic">${t}</span><div class="qs-track"><i style="width:${Math.round((i??.5)*100)}%"></i><input type="range" min="0" max="100" value="${Math.round((i??.5)*100)}" ${s?"":"disabled"} aria-label="${e}"></div></div>`}function lf(n){let t={};return n.forEach(e=>{var i;(t[i=e.app||e.package]||(t[i]=[])).push(e)}),t}function hi(){let n=Os(),t={};n.forEach(u=>{var g;(t[g=u.app||"OMNIVERSE"]||(t[g]=[])).push(u)});let e=Ie.getVolume(),i=Ie.getBrightness(),s=!!Vc(),r=Hc(ue("getBattery")),o=ue("isWifiEnabled"),a=zi("listNotifications"),l=Ie.notifAccess(),c=l?Ie.notifs().filter(u=>!u.ongoing||u.clearable):[],d=new Date,h=(()=>{try{return[document.documentElement.lang||void 0]}catch{return[]}})();re.innerHTML=`<div class="shade-in">
    <div class="shade-head"><div><div class="sh-time">${d.toLocaleTimeString(h,{hour:"2-digit",minute:"2-digit"})}</div><div class="sh-date">${d.toLocaleDateString(h,{weekday:"long",day:"numeric",month:"long"})}</div>${r?`<div class="sh-bat">${r.percent}%${r.charging?" \u26A1":""}${o===!0?" \xB7 Wi-Fi":""}</div>`:""}</div>
      <button class="sh-x" id="sh-close" aria-label="${x("Close")}">${qe.x}</button></div>
    <div class="qs-tiles">
      <button class="qs-tile" data-q="theme">${qe.palette}<span>${x("Style")}</span></button>
      <button class="qs-tile" data-q="lang">${qe.lang}<span>${x("Language")}</span></button>
      <button class="qs-tile" data-q="full">${qe.full}<span>${x("Fullscreen")}</span></button>
      <button class="qs-tile" data-q="home">${qe.home}<span>${x("Home screen")}</span></button>
      <button class="qs-tile" data-q="settings">${qe.gear}<span>${x("Settings")}</span></button>
      ${s?`<button class="qs-tile" data-q="android">${qe.phone}<span>${x("Phone settings")}</span></button>`:""}
      ${zi("setFlashlight")?`<button class="qs-tile ${ue("isFlashlightOn")?"on":""}" data-q="flash">${qe.sun}<span>${x("Flashlight")}</span></button>`:""}
      ${zi("openPanel")?[["internet","Internet"],["bluetooth","Bluetooth"],["airplane","Airplane"],["hotspot","Hotspot"],["dnd","Do not disturb"],["display","Display"]].map(([u,g])=>`<button class="qs-tile" data-q="panel:${u}">${qe.gear}<span>${x(g)}</span></button>`).join(""):""}
    </div>
    <div class="qs-sliders">
      ${af("vol",qe.vol,x("Volume"),e,Ie.hasVolume())}
      ${af("bri",qe.sun,x("Brightness"),i,Ie.hasBrightness()&&Ie.canWrite())}
      ${Ie.hasBrightness()&&!Ie.canWrite()?`<button class="ghost small" id="bri-grant">${x("Allow brightness control")}</button>`:""}
      ${!Ie.hasVolume()&&!Ie.hasBrightness()?`<p class="muted small">${x("Volume and brightness control the phone only inside the OMNIVERSE Android app.")}</p>`:""}
    </div>
    <div class="nt-head"><b>${x("Notifications")}</b>${n.length||c.length?`<button class="ghost small" id="nt-clear">${x("Clear all")}</button>`:""}</div>
    ${a&&!l?`<div class="nt-group nt-access"><p>${x("Show your phone notifications here by allowing notification access.")}</p><button class="cta small" id="nt-grant">${x("Allow notification access")}</button><p class="muted small">${x("If access is greyed out on Android 13 or newer: open the OMNIVERSE app info, tap the three dots, then Allow restricted settings.")}</p><button class="ghost small" id="nt-appinfo">${x("Open app info")}</button></div>`:""}
    ${Object.entries(lf(c)).map(([u,g])=>`<section class="nt-group nat" data-napp="${u.replace(/"/g,"")}"><div class="nt-gh"><span class="g-name"></span></div>${g.map((_,M)=>`<div class="nt-card nat-card" data-key="${_.key}"><span class="nt-ic"><img alt=""></span><div class="nt-tx"><b></b><p></p></div><span class="nt-ago"></span></div>`).join("")}</section>`).join("")}
    <div class="nt-groups">${Object.entries(t).map(([u,g])=>`<section class="nt-group" data-app="${u}">
      <div class="nt-gh"><span>${u}</span><button class="nt-gx" data-clear="${u}">${x("Clear")}</button></div>
      ${g.map(_=>`<div class="nt-card" data-id="${_.id}"><span class="nt-ic">${_.icon}</span><div class="nt-tx"><b>${_.title||x(_.titleKey)}</b><p>${_.body||x(_.bodyKey)}</p></div><span class="nt-ago">${xr(_.time)}</span></div>`).join("")}
    </section>`).join("")||`<p class="muted nt-none">${x("No notifications.")}</p>`}</div>
    <div class="sh-grab"></div>
  </div>`,re.querySelector("#sh-close").onclick=ui;let p=re.querySelector("#nt-grant");p&&(p.onclick=()=>ue("requestNotificationAccess"));let m=re.querySelector("#nt-appinfo");m&&(m.onclick=()=>ue("appInfo","com.aethon.omniverse"));let v=re.querySelector("#bri-grant");v&&(v.onclick=()=>ue("requestWriteSettings")),re.querySelectorAll(".nt-group.nat").forEach(u=>{let g=lf(c)[u.dataset.napp]||[];u.querySelector(".g-name").textContent=u.dataset.napp,u.querySelectorAll(".nat-card").forEach((_,M)=>{let f=g[M];if(!f)return;_.querySelector("b").textContent=f.title||"",_.querySelector("p").textContent=f.text||"",_.querySelector(".nt-ago").textContent=f.time?xr(f.time):"";let S=_.querySelector("img");try{let A=ue("getIcon",f.package,64);A?S.src=/^data:|^https?:/.test(A)?A:"data:image/png;base64,"+A:S.remove()}catch{S.remove()}_.onclick=()=>{_.__sw||f.hasIntent&&(ui(),ue("openNotification",f.key))},_.dataset.id="n:"+f.key,_.dataset.clearable=f.clearable?"1":""})});let y=re.querySelector("#nt-clear");y&&(y.onclick=()=>{ks([]),ue("dismissAllNotifications"),hi()}),re.querySelectorAll("[data-clear]").forEach(u=>u.onclick=()=>{ks(Os().filter(g=>(g.app||"OMNIVERSE")!==u.dataset.clear)),hi()}),re.querySelectorAll(".qs-tile").forEach(u=>u.onclick=()=>{let g=u.dataset.q;if(g==="theme"){let _=k.get("theme","glass");k.set("theme",zc[(zc.indexOf(_)+1)%zc.length]),k.set("accent",""),document.dispatchEvent(new CustomEvent("omni:theme"));return}if(g==="flash"){let _=!ue("isFlashlightOn");ue("setFlashlight",_),u.classList.toggle("on",_);return}ui(),g.startsWith("panel:")?ue("openPanel",g.slice(6)):g==="lang"?document.getElementById("lang-modal").hidden=!1:g==="full"?document.getElementById("tb-full").click():g==="home"?document.getElementById("tb-home").click():g==="settings"?window.__omni.openApp("settings"):g==="android"&&ue("openSettings")}),re.querySelectorAll(".qs-slider input").forEach(u=>{let g=u.closest(".qs-slider").dataset.s;u.oninput=()=>{let _=u.value/100;u.previousElementSibling.style.width=u.value+"%",g==="vol"?(Ie.setVolume(_),Wc(_,!0)):Ie.setBrightness(_)}}),re.querySelectorAll(".nt-card").forEach(u=>{let g=0,_=0,M=!1;u.addEventListener("pointerdown",S=>{g=S.clientX,_=0,M=!0}),u.addEventListener("pointermove",S=>{M&&(_=S.clientX-g,Math.abs(_)>8&&(u.style.transition="none",u.style.transform=`translateX(${_}px)`,u.style.opacity=String(1-Math.min(1,Math.abs(_)/220))))});let f=()=>{M&&(M=!1,u.style.transition="",Math.abs(_)>90?(u.classList.add("gone"),u.style.transform=`translateX(${_>0?400:-400}px)`,u.style.opacity="0",setTimeout(()=>{u.dataset.key?ue("dismissNotification",u.dataset.key):ks(Os().filter(S=>S.id!==u.dataset.id)),hi()},220)):(u.style.transform="",u.style.opacity=""))};u.addEventListener("pointerup",f),u.addEventListener("pointercancel",f),u.addEventListener("pointerleave",f)})}function Wc(n,t){n==null&&(n=Ie.getVolume()??.5),An||(An=document.createElement("div"),An.id="vol-panel",document.getElementById("root").appendChild(An)),An.dataset.style=k.get("volstyle","pill");let e=Math.round(n*100);An.style.setProperty("--v",e+"%"),An.style.setProperty("--vn",n),An.innerHTML=`<span class="vp-ic">${e===0?qe.mute:qe.vol}</span><div class="vp-bar"><i></i></div><b class="vp-n">${e}</b>
    <svg class="vp-ring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" /><circle class="vp-arc" cx="22" cy="22" r="18" style="stroke-dasharray:${(113*n).toFixed(1)} 113"/></svg>`,An.classList.add("show"),clearTimeout(cf),cf=setTimeout(()=>An.classList.remove("show"),1800)}function Gc(){Ix();let n=document.getElementById("tb-notif");n&&(n.onclick=s=>{s.stopPropagation(),df()});let t=null,e=0,i="";document.addEventListener("touchstart",s=>{let r=s.touches[0];Vn()?(t=r.clientY,e=r.clientX,i="close"):r.clientY<34?(t=r.clientY,e=r.clientX,i="open"):t=null},{passive:!0}),document.addEventListener("touchmove",s=>{if(t==null)return;let r=s.touches[0].clientY-t;i==="open"&&r>60&&Math.abs(s.touches[0].clientX-e)<r?(t=null,$c()):i==="close"&&r<-70&&!s.target.closest(".nt-groups")&&(t=null,ui())},{passive:!0}),document.addEventListener("touchend",()=>{t=null},{passive:!0}),document.addEventListener("keydown",s=>{s.key==="Escape"&&Vn()&&ui()}),window.addEventListener("omni-volume",s=>{let r=s.detail||{},o=r.percent!=null?r.percent/100:r.max?r.level/r.max:Ie.getVolume();Wc(o??void 0)}),window.addEventListener("omni-notifications",()=>{Vn()&&hi()}),window.addEventListener("focus",()=>{Vn()&&hi()}),document.addEventListener("omni:lang",()=>{Vn()&&hi()}),document.addEventListener("omni:theme",()=>{Vn()&&hi()})}var Vc,zi,ue,Hc,Ie,qe,zc,re,$n,An,cf,ta=Rs(()=>{ee();ne();Fs();Vc=()=>window.OmniNative||null,zi=n=>{let t=Vc();return!!(t&&typeof t[n]=="function")},ue=(n,...t)=>{try{return zi(n)?Vc()[n](...t):void 0}catch{return}},Hc=n=>{try{return typeof n=="string"?JSON.parse(n):n}catch{return null}},Ie={hasVolume(){return zi("getVolume")},hasBrightness(){return zi("getBrightness")},getVolume(n="music"){let t=Hc(ue("getVolume",n));return t==null?null:typeof t=="number"?t/100:t.percent!=null?t.percent/100:t.max?t.level/t.max:null},setVolume(n,t="music"){ue("setVolume",t,Math.round(n*100))},getBrightness(){let n=ue("getBrightness");return n==null?null:+n/100},setBrightness(n){ue("setBrightness",Math.max(1,Math.round(n*100)))},canWrite(){let n=ue("canWriteSettings");return n===void 0?!0:!!n},notifAccess(){return zi("listNotifications")&&!!ue("hasNotificationAccess")},notifs(){let n=Hc(ue("listNotifications"));return Array.isArray(n)?n:[]}},qe={vol:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/></svg>',mute:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',sun:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',palette:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a3 3 0 003-3c0-6-4-11-8-11z"/><circle cx="7.5" cy="11" r="1"/><circle cx="11" cy="7" r="1"/><circle cx="16" cy="8" r="1"/></svg>',lang:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h8M7 3v2M4 9c1 3 3 5 6 6M10 5c-1 5-3 8-7 10M13 21l4-10 4 10M14.5 18h5"/></svg>',full:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',gear:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/></svg>',phone:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',home:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/></svg>',x:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'},zc=["glass","neon","frost","sunset","forest","ocean","amoled","sakura"]});ee();ne();ee();var cd={home:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 8l4 2.3v4.4L12 17l-4-2.3v-4.4z"/>',browser:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',files:'<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V17a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',world:'<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-24 12 12)"/>',identity:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.2c.7-1.6 2-2.3 3.2-2.3s2.5.7 3.2 2.3M14.5 10h4M14.5 13.5h3"/>',creator:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9"/>',market:'<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 016 0V8"/>',store:'<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 13.5v7M13.5 17h7"/>',settings:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>',calc:'<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>',notes:'<path d="M6 3h9l4 4v12a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M8 11h8M8 15h6"/>',drawer:'<circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="8.2" stroke-opacity=".35" stroke-dasharray="1.4 3"/><g class="orbit"><circle cx="12" cy="3.8" r="2.2" fill="currentColor" stroke="none"/></g>',tv:'<rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M8 21h8M12 17v4M10.5 9.5l4 2-4 2z"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'},dd={home:["#6a8dff","#3c3cff"],browser:["#35d6ff","#2a6bff"],files:["#ffbf47","#ff7a2f"],search:["#b07bff","#6a3cff"],world:["#2fe0b4","#0b8fd6"],identity:["#ff7aa8","#c23cff"],creator:["#ff8a5b","#e8365d"],market:["#4ee38a","#0fa46a"],store:["#5b9bff","#7a4bff"],settings:["#9aa7c7","#58658a"],about:["#6fd0ff","#4a7bff"],calc:["#ffd25b","#ff9f1c"],drawer:["#56627f","#2a3250"],notes:["#ffe27a","#f2b01e"],clock:["#7d8cff","#3b4bd8"],tv:["#ff5b7a","#b51f66"]};function Vf(n){return`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${cd[n]||cd.home}</svg>`}function Zt(n,t=""){let e=dd[n]||dd.home;return`<span class="itile ${t}" style="--g1:${e[0]};--g2:${e[1]}">${Vf(n)}</span>`}ne();function hd(){try{if(new URL(location.href).searchParams.get("tv")==="1")return!0;let t=window.OmniNative;if(t&&typeof t.isTv=="function"&&t.isTv())return!0;let e=navigator.userAgent||"";if(/Android TV|SMART-?TV|SmartTV|Tizen|Web0S|WebOS|AFTM|BRAVIA|GoogleTV|HbbTV|CrKey|MiTV|\bTV\b/i.test(e))return!0;let i=s=>window.matchMedia&&window.matchMedia(s).matches;if(innerWidth>=1200&&innerWidth/innerHeight>1.6&&i("(hover: none)")&&!navigator.maxTouchPoints)return!0}catch{}return!1}function fa(){let n=r=>{let o=document.getElementById(r);return o&&!o.hidden&&o.offsetParent!==null?o:null},t=document.getElementById("shade");if(t&&t.classList.contains("open"))return t;let e=n("lang-modal");if(e)return e;let i=n("start-menu");if(i)return i;let s=[...document.querySelectorAll(".window")].filter(r=>!r.classList.contains("min")).pop();return s||document.querySelector(".home")||document.getElementById("screen")}function pa(n){return[...n.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(t=>!t.disabled&&t.offsetParent!==null&&t.getClientRects().length)}function $f(n){let t=fa();if(!t)return!1;let e=pa(t);if(!e.length)return!1;let i=document.activeElement;if(!i||!t.contains(i)||i===document.body)return e[0].focus(),!0;let s=i.getBoundingClientRect(),r=s.left+s.width/2,o=s.top+s.height/2,a=null,l=1/0;for(let c of e){if(c===i)continue;let d=c.getBoundingClientRect(),h=d.left+d.width/2,p=d.top+d.height/2,m=h-r,v=p-o,y,u;if(n==="right"?(y=m,u=Math.abs(v)):n==="left"?(y=-m,u=Math.abs(v)):n==="down"?(y=v,u=Math.abs(m)):(y=-v,u=Math.abs(m)),y<=4)continue;let g=y+u*2.2;g<l&&(l=g,a=c)}return a?(a.focus(),a.scrollIntoView({block:"nearest",inline:"nearest",behavior:"smooth"}),!0):!1}function ud(){document.addEventListener("keydown",n=>{if(!document.body.classList.contains("tv"))return;let t=(n.target.tagName||"").toLowerCase(),e={ArrowRight:"right",ArrowLeft:"left",ArrowDown:"down",ArrowUp:"up"};if(e[n.key]){if((t==="input"||t==="textarea")&&(n.key==="ArrowLeft"||n.key==="ArrowRight")||t==="select"||t==="input"&&n.target.type==="range"&&(n.key==="ArrowLeft"||n.key==="ArrowRight"))return;n.preventDefault(),$f(e[n.key])}else(n.key==="Escape"||n.key==="BrowserBack"||n.key==="GoBack")&&(n.preventDefault(),Wf())}),document.addEventListener("omni:ui",()=>setTimeout(()=>{if(document.body.classList.contains("tv")){let n=fa(),t=n&&pa(n)[0];t&&t.focus()}},300))}function $i(){let n=fa(),t=n&&pa(n)[0];t&&t.focus()}function Wf(){let n=document.getElementById("shade");if(n&&n.classList.contains("open"))return document.getElementById("sh-close").click();let t=document.querySelector(".tv-dialog");if(t)return t.remove(),$i();let e=document.getElementById("lang-modal");if(e&&!e.hidden){e.hidden=!0;return}let i=document.getElementById("start-menu");if(i&&!i.hidden)return i.hidden=!0,$i();ve().length&&(Ps(),setTimeout($i,250))}var fd=(()=>{try{return new URL(location.href).searchParams.get("desktop")}catch{return null}})(),ma=["orbit","lanes","deck","mosaic","carousel","panels","classic"].includes(fd)?fd:null;if(ma)try{localStorage.setItem("omni.deskMode",JSON.stringify(ma))}catch{}function pd(){return k.get("deskMode","classic")}function md(){if(ma)return"desktop";let n=k.get("uiMode","auto");return n==="desktop"||n==="phone"||n==="tv"?n:hd()?"tv":window.innerWidth>760?"desktop":"phone"}function Ls(){return md()==="desktop"}function yr(){let n=md();document.body.dataset.ui=n,n==="desktop"&&pd()!=="classic"?document.body.dataset.desk=pd():delete document.body.dataset.desk,document.body.dataset.dock=k.get("dockPos","bottom"),document.body.classList.toggle("tv",n==="tv")}var Ye=new Map,gd=10,ga=0;var Ns=()=>{let n=window.__omniDesk;return n&&n.active()?n:null};function Gf(){return document.getElementById("taskbar")}function Ds(){let n=Gf(),t=[...Ye.values()];if(n.hidden=t.length===0&&!Ls(),n.innerHTML="",Ls()){let i=document.createElement("button");i.className="start-btn",i.id="start-btn",i.innerHTML=Zt("home","mini")+"<span>"+x("Start")+"</span>",i.onclick=()=>qf(),n.appendChild(i)}for(let i of t){let s=document.createElement("button");s.className="task-item"+(i.el.classList.contains("min")?" min":""),s.innerHTML=`${Zt(i.appId,"mini")}<span>${x(i.titleKey)}</span>`,s.onclick=()=>{i.el.classList.contains("min")?(i.el.classList.remove("min"),Wi(i)):i.el.classList.contains("focus")?(i.el.classList.add("min"),Ds()):Wi(i)},n.appendChild(s)}let e=Ns();e&&e.sync()}function Wi(n){n.el.style.zIndex=++gd;for(let t of Ye.values())t.el.classList.remove("focus");n.el.classList.add("focus"),Ds()}function ve(){return[...Ye.values()]}function Fe(n){let t=Ye.get(n);t&&(t.el.classList.remove("min"),Wi(t))}function vd(){let n=[...Ye.values()];if(n.length<2)return;let t=n.findIndex(e=>e.el.classList.contains("focus"));Fe(n[(t+1)%n.length].id)}function Ps(){let n=[...Ye.values()].find(t=>t.el.classList.contains("focus"));n&&Gn(n.id)}function qf(){document.dispatchEvent(new CustomEvent("omni:start"))}function un(){for(let n of[...Ye.values()])Gn(n.id)}function Gn(n){let t=Ye.get(n);t&&(t.el.remove(),Ye.delete(n),Ds())}function Ft(n,t={}){let{APPS:e}=window.__omni,i=e[n];if(!i)return;try{let m=JSON.parse(localStorage.getItem("omni.recentApps")||"[]").filter(v=>v.id!=="app:"+n);m.unshift({id:"app:"+n,kind:"app",ref:n,t:Date.now()}),localStorage.setItem("omni.recentApps",JSON.stringify(m.slice(0,8)))}catch{}for(let m of Ye.values())if(m.appId===n&&!t.multi){m.el.classList.remove("min"),t.params&&m.refresh&&m.refresh(t.params),Wi(m);return}let s="win"+ ++ga,r=document.createElement("div");r.className="window focus",r.style.zIndex=++gd;let o=Ls(),a=o?Ns():null;a?(r.style.width="760px",r.style.height="520px"):o?(r.style.width=Math.min(880,window.innerWidth-80)+"px",r.style.height=Math.min(600,window.innerHeight-130)+"px",r.style.left=60+ga%5*36+"px",r.style.top=66+ga%4*30+"px"):r.classList.add("sheet"),r.innerHTML=`
    <div class="titlebar">
      <span class="w-icon">${Zt(n,"mini")}</span>
      <span class="w-title">${x(i.nameKey)}</span>
      <span class="w-badge">${x("LOCAL")}</span>
      <span class="w-actions">
        <button class="w-min" title="${x("Minimize")}">\u2013</button>
        <button class="w-max" title="${x("Maximize")}">\u25A2</button>
        <button class="w-close" title="${x("Close")}">\u2715</button>
      </span>
    </div>
    <div class="w-body"></div>
    <div class="w-resize"></div>`,(a?a.host():document.getElementById("screen")).appendChild(r);let l=r.querySelector(".w-body"),c={id:s,appId:n,el:r,icon:i.icon,titleKey:i.nameKey,refresh:null};c.refresh=i.render(l,t.params||{},{close:()=>Gn(s),openApp:Ft,setBadge:m=>{r.querySelector(".w-badge").textContent=m}}),Ye.set(s,c),a&&(a.onOpen(c),Wi(c)),r.querySelector(".w-close").onclick=()=>Gn(s),r.querySelector(".w-min").onclick=()=>{r.classList.add("min"),Ds()};let d=()=>{let m=Ns();m&&m.onMax?m.onMax(c):r.classList.toggle("max")};r.querySelector(".titlebar").ondblclick=m=>{!m.target.closest("button")&&Ls()&&d()},r.querySelector(".w-max").onclick=d,r.addEventListener("pointerdown",()=>Wi(Ye.get(s)||c),!0),r.querySelector(".titlebar").addEventListener("pointerdown",m=>{if(r.classList.contains("sheet")||r.classList.contains("max")||m.target.closest("button"))return;let v=Ns();if(v&&v.noDrag)return;let y=v&&v.scale&&v.scale()||1,u=m.clientX,g=m.clientY,_=r.offsetLeft,M=r.offsetTop,f=A=>{r.style.left=(v&&v.scale?_+(A.clientX-u)/y:Math.max(0,_+A.clientX-u))+"px",r.style.top=(v&&v.scale?M+(A.clientY-g)/y:Math.max(44,M+A.clientY-g))+"px",v&&v.onMoved&&v.onMoved()},S=()=>{window.removeEventListener("pointermove",f),window.removeEventListener("pointerup",S)};window.addEventListener("pointermove",f),window.addEventListener("pointerup",S)}),r.querySelector(".w-resize").addEventListener("pointerdown",m=>{m.preventDefault();let v=Ns();if(v&&v.noDrag)return;let y=v&&v.scale&&v.scale()||1,u=r.offsetWidth,g=r.offsetHeight,_=m.clientX,M=m.clientY,f=A=>{r.style.width=Math.max(320,u+(A.clientX-_)/y)+"px",r.style.height=Math.max(220,g+(A.clientY-M)/y)+"px",v&&v.onMoved&&v.onMoved()},S=()=>{window.removeEventListener("pointermove",f),window.removeEventListener("pointerup",S)};window.addEventListener("pointermove",f),window.addEventListener("pointerup",S)}),Ds()}ee();ne();ee();ne();var Xf="Google|google.com;YouTube|youtube.com;Facebook|facebook.com;Instagram|instagram.com;WhatsApp Web|web.whatsapp.com;X Twitter|x.com;TikTok|tiktok.com;Wikipedia|wikipedia.org;Reddit|reddit.com;Amazon|amazon.com;Netflix|netflix.com;LinkedIn|linkedin.com;GitHub|github.com;Gmail|mail.google.com;Google Maps|maps.google.com;Google Drive|drive.google.com;Google Translate|translate.google.com;Bing|bing.com;DuckDuckGo|duckduckgo.com;Yahoo|yahoo.com;Twitch|twitch.tv;Discord|discord.com;Telegram|web.telegram.org;Snapchat|snapchat.com;Pinterest|pinterest.com;Spotify|spotify.com;SoundCloud|soundcloud.com;Apple|apple.com;Microsoft|microsoft.com;Outlook|outlook.com;Office|office.com;Zoom|zoom.us;Dropbox|dropbox.com;Notion|notion.so;Stack Overflow|stackoverflow.com;MDN Web Docs|developer.mozilla.org;npm|npmjs.com;Cloudflare|cloudflare.com;ChatGPT|chatgpt.com;Claude|claude.ai;Gemini|gemini.google.com;Perplexity|perplexity.ai;Hugging Face|huggingface.co;Medium|medium.com;Quora|quora.com;Wikipedia Arabic|ar.wikipedia.org;Aljazeera|aljazeera.com;Al Jazeera Arabic|aljazeera.net;BBC|bbc.com;CNN|cnn.com;Reuters|reuters.com;The Guardian|theguardian.com;New York Times|nytimes.com;Youm7|youm7.com;Masrawy|masrawy.com;Al Ahram|ahram.org.eg;Filgoal|filgoal.com;Kooora|kooora.com;Yallakora|yallakora.com;Shahid|shahid.mbc.net;Watch It|watchit.com;Anghami|anghami.com;Noon|noon.com;Jumia|jumia.com.eg;OLX Egypt|olx.com.eg;Souq|souq.com;AliExpress|aliexpress.com;eBay|ebay.com;Etsy|etsy.com;Shopify|shopify.com;PayPal|paypal.com;Booking|booking.com;Airbnb|airbnb.com;Uber|uber.com;Google Scholar|scholar.google.com;Khan Academy|khanacademy.org;Coursera|coursera.org;Udemy|udemy.com;edX|edx.org;Duolingo|duolingo.com;Canva|canva.com;Figma|figma.com;Pexels|pexels.com;Unsplash|unsplash.com;Archive|archive.org;Weather|weather.com;Open Meteo|open-meteo.com;Google News|news.google.com;Steam|store.steampowered.com;Epic Games|epicgames.com;Roblox|roblox.com;Minecraft|minecraft.net;IMDb|imdb.com;Goodreads|goodreads.com;Aladhan|aladhan.com;Islamweb|islamweb.net;Quran|quran.com;Sunnah|sunnah.com;Wolfram Alpha|wolframalpha.com;Desmos|desmos.com;GeoGebra|geogebra.org;Replit|replit.com;CodePen|codepen.io;Vercel|vercel.com;Pages Cloudflare|pages.dev;Python|python.org;Node.js|nodejs.org;Android|android.com;Chrome Web Store|chromewebstore.google.com;Mozilla|mozilla.org",Yf=Xf.split(";").map(n=>{let[t,e]=n.split("|");return{name:t,host:e,url:"https://"+e}});function xd(n){if(!/^https?:\/\//.test(n))return;let t=(k.get("webHist",[])||[]).filter(e=>e.url!==n);t.unshift({url:n,t:Date.now()}),k.set("webHist",t.slice(0,40))}var yd=n=>{try{return new URL(n).host.replace(/^www\./,"")}catch{return n}};function _d(n,t=7){if(n=(n||"").trim().toLowerCase(),!n||n.startsWith("omni:"))return[];let e=[],i=new Set,s=l=>{i.has(l.address)||(i.add(l.address),e.push(l))};/^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(n)&&s({type:"site",title:n.replace(/^https?:\/\//,""),icon:"\u{1F310}",address:/^https?:/.test(n)?n:"https://"+n,sub:n});let o=(l,c)=>{let d=l.toLowerCase(),h=c.toLowerCase();return d.startsWith(n)||h.startsWith(n)||h.replace(/^www\./,"").startsWith(n)?0:d.split(" ").some(p=>p.startsWith(n))?1:n.length>=2&&(d.includes(n)||h.includes(n))?2:9};return[...(k.get("webHist",[])||[]).map(l=>({name:yd(l.url),host:yd(l.url),url:l.url,hist:!0})),...Yf].map(l=>({s:l,k:o(l.name,l.host)})).filter(l=>l.k<9).sort((l,c)=>l.k-c.k).forEach(({s:l})=>s({type:"site",title:l.name===l.host?l.host:l.name+"  \xB7  "+l.host,icon:l.hist?"\u{1F558}":"\u{1F310}",address:l.url})),e.slice(0,t)}function Md(n){return n=(n||"").trim(),!n||n.startsWith("omni:")?null:{type:"web",title:x("Search the web for")+" "+n,icon:"\u{1F50E}",address:"https://duckduckgo.com/?q="+encodeURIComponent(n)}}ne();ee();ne();Fs();var Kf="https://omniverse-api.aethongroup.workers.dev";var OMNI_SAFE={"&":"\uFF06","<":"\u2039",">":"\u203A","\"":"\u201D","'":"\u2019","`":"\u02CB"};function omniClean(v){if(typeof v=="string")return v.replace(/[&<>"'`]/g,c=>OMNI_SAFE[c]);if(Array.isArray(v))return v.map(omniClean);if(v&&typeof v=="object"){let o={};for(let k in v)o[k]=k==="key"?v[k]:omniClean(v[k]);return o}return v}function omniEsc(v){return String(v==null?"":v).replace(/[&<>"'`]/g,c=>"&#"+c.charCodeAt(0)+";")}async function gi(n,t={}){try{return omniClean(await(await fetch(Kf+n,{method:t.method||"GET",headers:t.body?{"Content-Type":"application/json"}:void 0,body:t.body?JSON.stringify(t.body):void 0})).json())}catch{return{ok:!1,error:"offline"}}}function Be(){return k.get("netkey",null)}async function va(n,t){let e=await gi("/identity/register",{method:"POST",body:{name:n,handle:t}});return e.ok&&e.key?(k.set("netkey",{handle:e.identity.handle,key:e.key}),qn({app:"OMNI NETWORK",icon:"\u{1FAAA}",titleKey:"Identity registered",bodyKey:"Your handle now resolves on the OMNI NETWORK."})):e.error==="handle_taken"&&qn({app:"OMNI NETWORK",icon:"\u{1FAAA}",titleKey:"Handle already taken",bodyKey:"This handle is registered on the network; your identity stays local."}),e}var _r=new Map;async function fn(n){let t=Be();if(!t)return{ok:!1,error:"no_network_identity"};let e=n.address||"";if(_r.has(e))return _r.get(e);let i=e.split("/").pop(),s=(async()=>{let r=await gi("/worlds/publish",{method:"POST",body:{handle:t.handle,key:t.key,world:{name:n.name,slug:i,kind:n.kind||"community",desc:n.desc||""}}});return r.ok?qn({app:"OMNI NETWORK",icon:"\u{1F30D}",titleKey:"Space published",bodyKey:"Your space is listed in the shared OMNI NETWORK directory."}):qn({app:"OMNI NETWORK",icon:"\u{1F30D}",titleKey:"Publish pending",bodyKey:"Saved on this device; the network was unreachable. It will retry on the next edit."}),r})();return _r.set(e,s),s.finally(()=>setTimeout(()=>_r.delete(e),3e3)),s}async function Bs(n){let t=Be();if(!t)return{ok:!1,error:"no_network_identity"};let e=await gi("/worlds/delete",{method:"POST",body:{handle:t.handle,key:t.key,address:n}});return e.ok&&qn({app:"OMNI NETWORK",icon:"\u{1F5D1}",titleKey:"Space removed",bodyKey:"Your space was removed from the shared directory."}),e}async function Gi(){let n=await gi("/worlds");return n.ok?n.worlds:null}async function Ad(n,t){let e=await gi(`/worlds/${n}/${t}`);return e.ok?e.world:null}async function Td(n){let t=await gi(`/identity/${n}`);return t.ok?t:null}async function Cd(n){let t=await gi("/worlds/visit",{method:"POST",body:{address:n}});return t.ok?t.visits:null}var Zf=[{id:"plaza",name:"Genesis Plaza",kind:"community",address:"omni://world/aethon/genesis-plaza",descKey:"The first public square of OMNIVERSE. A starting point for explorers.",demo:!0},{id:"campus",name:"AETHON Campus",kind:"education",address:"omni://world/aethon/campus",descKey:"Education world demo: lecture halls and labs will live here.",demo:!0},{id:"souk",name:"Digital Souk",kind:"commerce",address:"omni://world/aethon/digital-souk",descKey:"Commerce world demo: storefronts and market stalls. Trading is not enabled.",demo:!0}];function Xn(){return[...Zf,...k.get("worlds",[])]}function Jf(n){return(n||"world").toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/gi,"-").replace(/^-+|-+$/g,"").slice(0,40)||"world"}function Mr({name:n,template:t,desc:e}){let i=k.get("identity",null),s=i?i.handle:"guest",r=k.get("worlds",[]),o={id:"w"+Date.now().toString(36),name:n,template:t,kind:t,desc:e||"",address:`omni://world/${s}/${Jf(n)}`,created:Date.now(),local:!0,layout:[]};return r.push(o),k.set("worlds",r),i&&fn(o),o}function Rd(n){let t=k.get("worlds",[]).find(e=>e.id===n);k.set("worlds",k.get("worlds",[]).filter(e=>e.id!==n)),k.set("recentWorlds",k.get("recentWorlds",[]).filter(e=>e!==n)),t&&Bs(t.address)}function ya(n){return Xn().find(t=>t.id===n)||null}function xa(n,t){let e=k.get("worlds",[]),i=e.findIndex(s=>s.id===n);return i===-1?null:(e[i]={...e[i],...t},k.set("worlds",e),k.get("identity",null)&&fn(e[i]),e[i])}function Id(){let n=k.get("recentWorlds",[]),t=Xn();return n.map(e=>t.find(i=>i.id===e)).filter(Boolean).slice(0,6)}function wr(n){let t=k.get("recentWorlds",[]).filter(i=>i!==n);t.unshift(n),k.set("recentWorlds",t.slice(0,10));let e=ya(n);if(e){let i=k.get("visits",{});i[e.address]=(i[e.address]||0)+1,k.set("visits",i)}}function Pd(n){return(k.get("visits",{})||{})[n]||0}function zs(n){if(!n||!n.startsWith("omni://"))return null;let e=n.slice(7).split("/").filter(Boolean);if(!e.length||e[0]==="home"||e[0]==="start")return{type:"home"};if(e[0]==="app"&&e[1])return{type:"app",app:e[1]};if(e[0]==="world"){let i=Xn().find(s=>s.address===n);return i?{type:"world",world:i}:{type:"missing",address:n}}if(e[0]==="user"){let i=k.get("identity",null);return i&&e[1]===i.handle?{type:"user",user:i}:{type:"user-missing",address:n}}return{type:"missing",address:n}}function Qe(n){if(n=(n||"").trim().toLowerCase(),!n)return[];let t=[],{APPS:e}=window.__omni||{};if(e)for(let[r,o]of Object.entries(e)){let a=x(o.nameKey);(a.toLowerCase().includes(n)||o.nameKey.toLowerCase().includes(n))&&t.push({type:"app",id:r,title:a,icon:o.icon,address:`omni://app/${r}`})}for(let r of Xn())(r.name.toLowerCase().includes(n)||r.address.includes(n))&&t.push({type:"world",id:r.id,title:r.name,icon:"\u{1F30D}",address:r.address});for(let r of k.get("files",[])||[])(r.name.toLowerCase().includes(n)||(r.content||"").toLowerCase().includes(n))&&t.push({type:"file",id:r.id,title:r.name,icon:r.folder?"\u{1F4C1}":"\u{1F4C4}",address:"omni://app/files"});if("omni://".startsWith(n)||n.startsWith("omni:")){let r=zs(n.startsWith("omni://")?n:null);r&&r.type!=="missing"&&t.unshift({type:"address",title:n,icon:"\u{1F517}",address:n})}let i=_d(n,6),s=Md(n);return[...t.filter(r=>r.type==="address"),...t.filter(r=>r.type!=="address").slice(0,10),...i,...s?[s]:[]].slice(0,22)}ee();ne();var Yn=[],Ld=!1;function tn(){let n=window.OmniNative;return!!(n&&typeof n.listApps=="function")}function Nd(n){return n?/^(data:|https?:|blob:)/.test(n)?n:"data:image/png;base64,"+n:""}async function Dd(){if(!tn())return Yn=[],Ld=!0,Yn;try{let n=window.OmniNative.listApps();n&&typeof n.then=="function"&&(n=await n),typeof n=="string"&&(n=JSON.parse(n)),Yn=(Array.isArray(n)?n:[]).map(t=>({pkg:String(t&&(t.package||t.pkg)||""),label:String(t&&t.label||t&&(t.package||t.pkg)||""),icon:Nd(t&&t.icon),system:!!(t&&t.system)})).filter(t=>t.pkg&&t.pkg!=="com.aethon.omniverse").sort((t,e)=>t.label.localeCompare(e.label))}catch{Yn=[]}return Ld=!0,Yn}function Rn(){return Yn}function pn(n){try{let t=JSON.parse(localStorage.getItem("omni.recentApps")||"[]").filter(e=>e.id!=="pkg:"+n);t.unshift({id:"pkg:"+n,kind:"pkg",ref:n,t:Date.now()}),localStorage.setItem("omni.recentApps",JSON.stringify(t.slice(0,8)))}catch{}try{window.OmniNative.launch(n)}catch{}}var br=new Map;function jf(n){if(br.has(n))return br.get(n);let t="";try{t=Nd(window.OmniNative.getIcon(n,128))}catch{}return br.set(n,t),t}function Qf(n){try{window.OmniNative.uninstall(n)}catch{}}function Ud(){try{return window.OmniNative.openHomeSettings()}catch{return!1}}function Od(){try{return!!window.OmniNative.isLauncher()}catch{return!1}}function tp(n){try{window.OmniNative.appInfo(n)}catch{}}function Er(n){let t=n.trim().toLowerCase();return t?Yn.filter(e=>e.label.toLowerCase().includes(t)||e.pkg.toLowerCase().includes(t)).slice(0,12):[]}function Hs(){try{let n=JSON.parse(localStorage.getItem("omni:pinned")||"[]");return Array.isArray(n)?n:[]}catch{return[]}}function ep(n){try{localStorage.setItem("omni:pinned",JSON.stringify(n))}catch{}document.dispatchEvent(new CustomEvent("omni:pins"))}function vi(n){let t=`<span class="nt-fallback">${n.label.slice(0,1).toUpperCase().replace(/[<>&"]/g,"")}</span>`;return`<button class="app-icon native" data-pkg="${n.pkg}"><span class="itile nt">${t}</span><span class="ai-name"></span></button>`}var Sr=null;function np(n,t){let e=n.querySelector(".itile"),i=()=>{let s=t.icon||jf(t.pkg);s&&(e.innerHTML=`<img src="${s}" alt="" decoding="async">`)};if(t.icon||br.has(t.pkg)||!("IntersectionObserver"in window))return i();Sr||(Sr=new IntersectionObserver(s=>s.forEach(r=>{r.isIntersecting&&(Sr.unobserve(r.target),r.target.__apply&&r.target.__apply())}),{rootMargin:"200px"})),n.__apply=i,Sr.observe(n)}function qi(n,t,e){let i=e&&e.custom;n.querySelectorAll(".app-icon.native").forEach(s=>{let r=Yn.find(d=>d.pkg===s.dataset.pkg);if(!r||(s.querySelector(".ai-name").textContent=r.label,np(s,r),i&&s.closest(i)))return;let o=null,a=!1,l=()=>{a=!1,o=setTimeout(()=>{a=!0,_a(r)},550)},c=()=>clearTimeout(o);s.addEventListener("pointerdown",l),s.addEventListener("pointerup",c),s.addEventListener("pointerleave",c),s.addEventListener("pointercancel",c),s.addEventListener("contextmenu",d=>{d.preventDefault()}),s.addEventListener("click",()=>{a||pn(r.pkg)})})}function _a(n){document.querySelector(".nt-sheet")?.remove();let t=document.createElement("div");t.className="nt-sheet glass",t.innerHTML='<b class="nt-title"></b><div class="row"><button class="cta small" data-a="open"></button><button class="ghost small" data-a="pin"></button><button class="ghost small" data-a="info"></button><button class="danger small" data-a="un"></button><button class="ghost small" data-a="x"></button></div>',t.querySelector(".nt-title").textContent=n.label;let{t:e}=window.__omni;t.querySelector("[data-a=open]").textContent=e("Open");let i=Hs().includes(n.pkg);t.querySelector("[data-a=pin]").textContent=e(i?"Remove from home":"Add to home"),t.querySelector("[data-a=info]").textContent=e("App info"),t.querySelector("[data-a=un]").textContent=e("Uninstall"),t.querySelector("[data-a=x]").textContent=e("Close"),t.onclick=s=>{let r=s.target.dataset&&s.target.dataset.a;r==="open"&&pn(n.pkg),r==="pin"&&ep(i?Hs().filter(o=>o!==n.pkg):[...Hs(),n.pkg]),r==="info"&&tp(n.pkg),r==="un"&&Qf(n.pkg),r&&t.remove()},document.getElementById("root").appendChild(t)}function Ma(){let n=window.OmniNative;return!!(n&&typeof n.listDir=="function")}function kd(){try{return!!window.OmniNative.hasAllFilesAccess()}catch{return!1}}function Fd(){try{return window.OmniNative.requestAllFilesAccess()}catch{return!1}}function Bd(){try{return window.OmniNative.storageRoot()||"/storage/emulated/0"}catch{return"/storage/emulated/0"}}function zd(n){try{let t=window.OmniNative.listDir(n||"");if(!t)return null;let e=typeof t=="string"?JSON.parse(t):t;return Array.isArray(e)?e:null}catch{return null}}ne();ne();var ip="omni-walls",wa="photos",Kn=new Map,Ar=null,sp=()=>new Promise((n,t)=>{if(Ar)return n(Ar);let e=indexedDB.open(ip,1);e.onupgradeneeded=()=>e.result.createObjectStore(wa,{keyPath:"id"}),e.onsuccess=()=>{Ar=e.result,n(Ar)},e.onerror=()=>t(e.error)}),Tr=async(n,t)=>{let e=await sp();return new Promise((i,s)=>{let r=e.transaction(wa,n),o=t(r.objectStore(wa));r.oncomplete=()=>i(o&&o.result),r.onerror=()=>s(r.error)})},Hd=n=>{Kn.set(n.id,{...n,url:URL.createObjectURL(n.blob)})},Vd=n=>({id:n.id,blob:n.blob,fit:n.fit,zoom:n.zoom,x:n.x,y:n.y,w:n.w,h:n.h}),rp=async n=>(await fetch(n)).blob();async function $d(){try{(await Tr("readonly",e=>e.getAll())||[]).forEach(Hd);let t=k.get("myWalls",null);if(t&&t.length){let e={};for(let s=0;s<t.length;s++){let r=await rp(t[s]),o=await Gd(r);e["my:"+s]="my:"+o.id}k.set("myWalls",[]);let i=k.get("wallpaper","");e[i]&&k.set("wallpaper",e[i])}}catch{}}var yi=()=>[...Kn.values()].sort((n,t)=>n.id-t.id),Vs=n=>Kn.get(+n);async function Wd(n,t=1600){let e=await(window.createImageBitmap?createImageBitmap(n).catch(()=>null):null),i,s,r;e?(i=e.width,s=e.height,r=e):(r=await new Promise((c,d)=>{let h=new Image,p=URL.createObjectURL(n);h.onload=()=>{URL.revokeObjectURL(p),c(h)},h.onerror=d,h.src=p}),i=r.naturalWidth,s=r.naturalHeight);let o=Math.min(1,t/Math.max(i,s)),a=document.createElement("canvas");return a.width=Math.max(1,Math.round(i*o)),a.height=Math.max(1,Math.round(s*o)),a.getContext("2d").drawImage(r,0,0,a.width,a.height),{blob:await new Promise(c=>a.toBlob(c,"image/jpeg",.85)),w:a.width,h:a.height}}async function Gd(n,t){let e=t&&t.w,i=t&&t.h;if(!e){let o=await Wd(n);n=o.blob,e=o.w,i=o.h}let s=yi().reduce((o,a)=>Math.max(o,a.id),0)+1,r={id:s,blob:n,fit:"cover",zoom:100,x:50,y:50,w:e,h:i};return await Tr("readwrite",o=>o.put(Vd(r))),Hd(r),Kn.get(s)}async function qd(n){let t=await Wd(n);return Gd(t.blob,t)}async function Sa(n,t){let e=Kn.get(+n);e&&(Object.assign(e,t),await Tr("readwrite",i=>i.put(Vd(e))))}async function ba(n){let t=Kn.get(+n);if(!t)return;URL.revokeObjectURL(t.url),Kn.delete(+n),await Tr("readwrite",s=>s.delete(+n));let e="my:"+n;k.get("wallpaper","")===e&&k.set("wallpaper","aurora");let i=k.get("pageWallMap",{})||{};Object.keys(i).forEach(s=>{i[s]===e&&delete i[s]}),k.set("pageWallMap",i)}async function Xd(){for(let n of yi())await ba(n.id)}function Cr(n,t,e){let i=Kn.get(+n);if(!i)return"";t=t||window.innerWidth,e=e||window.innerHeight;let s=`${i.x}% ${i.y}%`;if(i.fit==="contain")return`url("${i.url}") ${s}/contain no-repeat, #05070f`;let r=Math.max(t/i.w,e/i.h)*(i.zoom/100);return`url("${i.url}") ${s}/${Math.round(i.w*r)}px ${Math.round(i.h*r)}px no-repeat, #05070f`}var mn=(n,t,e)=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${n} ${t}' preserveAspectRatio='xMidYMid slice'>${e}</svg>`)}") center/cover no-repeat`;function Rr(n){let t=n;return()=>(t=t*16807%2147483647)/2147483647}var Zn=(n,t,e,i=0,s=1)=>`<linearGradient id='${n}' x1='0' y1='0' x2='${i}' y2='${s}'><stop offset='0' stop-color='${t}'/><stop offset='1' stop-color='${e}'/></linearGradient>`;function Ea(n,t,e){let i=Rr(e),s=360,r=640,o=7,a=12,l=[];for(let d=0;d<=a;d++){l.push([]);for(let h=0;h<=o;h++)l[d].push([h*s/o+(h&&h<o?(i()-.5)*40:0),d*r/a+(d&&d<a?(i()-.5)*40:0)])}let c=`<defs>${Zn("g",n,t,1,1)}</defs><rect width='${s}' height='${r}' fill='url(#g)'/>`;for(let d=0;d<a;d++)for(let h=0;h<o;h++){let p=l[d][h],m=l[d][h+1],v=l[d+1][h],y=l[d+1][h+1];c+=`<polygon points='${p} ${m} ${v}' fill='#fff' fill-opacity='${(i()*.14).toFixed(3)}'/><polygon points='${m} ${y} ${v}' fill='#000' fill-opacity='${(i()*.16).toFixed(3)}'/>`}return mn(s,r,c)}function Yd(n,t,e){let i=`<defs>${Zn("g",n,t)}</defs><rect width='360' height='640' fill='url(#g)'/>`;for(let s=0;s<6;s++){let r=300+s*55;i+=`<path d='M0 ${r} C 90 ${r-50} 180 ${r+50} 270 ${r-10} S 340 ${r-30} 360 ${r} V640 H0Z' fill='${e}' fill-opacity='${(.12+s*.08).toFixed(2)}'/>`}return mn(360,640,i)}function Aa(n,t,e,i){let s=`<defs>${Zn("g",n,t)}</defs><rect width='360' height='640' fill='url(#g)'/><circle cx='250' cy='250' r='30' fill='${i}' fill-opacity='.75'/>`,r=[e[0],e[1],e[2]],o=Rr(7);return r.forEach((a,l)=>{let c=`M0 640 L0 ${380+l*70}`,d=0;for(;d<360;)d+=40+o()*40,c+=` L${d.toFixed(0)} ${(330+l*70+o()*90-40).toFixed(0)}`;c+=" L360 640Z",s+=`<path d='${c}' fill='${a}'/>`}),mn(360,640,s)}function Kd(n,t,e,i){let s=Rr(11),r=`<defs>${Zn("g",n,t)}</defs><rect width='360' height='640' fill='url(#g)'/>`;for(let a=0;a<40;a++)r+=`<circle cx='${s()*360}' cy='${s()*300}' r='${(s()*1.3).toFixed(1)}' fill='#fff' fill-opacity='${(.3+s()*.6).toFixed(2)}'/>`;let o=0;for(;o<360;){let a=22+s()*34,l=120+s()*260;r+=`<rect x='${o}' y='${640-l}' width='${a}' height='${l}' fill='${e}'/>`;for(let c=640-l+10;c<630;c+=14)for(let d=o+5;d<o+a-6;d+=9)s()>.55&&(r+=`<rect x='${d}' y='${c}' width='4' height='6' fill='${i}' fill-opacity='.85'/>`);o+=a+2}return mn(360,640,r)}function Zd(n,t,e){let i=`<defs>${Zn("g",n,t,1,1)}</defs><rect width='360' height='640' fill='url(#g)'/>`,s=34,r=s*Math.sqrt(3);for(let o=-1;o<22;o++)for(let a=-1;a<9;a++){let l=a*s*1.5,d=o*r/2+(a%2?r/2:0)*0+(a%2?r/2:0);i+=`<polygon points='${[0,1,2,3,4,5].map(h=>(l+s*.92*Math.cos(h*Math.PI/3)).toFixed(1)+","+(d+o*r/2*0+s*.92*Math.sin(h*Math.PI/3)).toFixed(1)).join(" ")}' fill='none' stroke='${e}' stroke-opacity='.18'/>`}return mn(360,640,i)}function op(){let n=`<defs>${Zn("g","#0d5a2a","#063d1c")}<radialGradient id='f' cx='.5' cy='0' r='.9'><stop offset='0' stop-color='#fff' stop-opacity='.35'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;for(let t=0;t<12;t++)t%2&&(n+=`<rect y='${t*53.3}' width='360' height='53.3' fill='#fff' fill-opacity='.05'/>`);return n+="<g fill='none' stroke='#fff' stroke-opacity='.55' stroke-width='2'><rect x='24' y='40' width='312' height='560'/><path d='M24 320H336'/><circle cx='180' cy='320' r='54'/><rect x='95' y='40' width='170' height='70'/><rect x='95' y='530' width='170' height='70'/></g><rect width='360' height='640' fill='url(#f)'/>",mn(360,640,n)}function ap(){let n=`<defs>${Zn("g","#12040a","#3a0a18")}<linearGradient id='b' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#ff2d55'/><stop offset='1' stop-color='#9b0f2b'/></linearGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;n+="<polygon points='0,120 360,0 360,140 0,260' fill='url(#b)' fill-opacity='.9'/><polygon points='0,300 360,180 360,230 0,350' fill='#fff' fill-opacity='.9'/><polygon points='0,380 360,260 360,420 0,540' fill='url(#b)' fill-opacity='.55'/>";for(let t=0;t<5;t++)n+=`<polygon points='${40+t*70},0 ${t*70},640 ${80+t*70},640' fill='#fff' fill-opacity='.03'/>`;return mn(360,640,n)}function Jd(n,t,e){let i=`<defs><radialGradient id='g' cx='.5' cy='.35' r='.9'><stop offset='0' stop-color='${n}'/><stop offset='1' stop-color='${t}'/></radialGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;for(let s=0;s<18;s++){let r=s*Math.PI/9,o=r+.1;i+=`<polygon points='180,224 ${180+900*Math.cos(r)},${224+900*Math.sin(r)} ${180+900*Math.cos(o)},${224+900*Math.sin(o)}' fill='${e}' fill-opacity='.1'/>`}return mn(360,640,i)}function jd(n,t){let e=Rr(5),i=`<defs><radialGradient id='n1' cx='.3' cy='.3' r='.6'><stop offset='0' stop-color='${n}' stop-opacity='.7'/><stop offset='1' stop-color='${n}' stop-opacity='0'/></radialGradient><radialGradient id='n2' cx='.75' cy='.7' r='.6'><stop offset='0' stop-color='${t}' stop-opacity='.6'/><stop offset='1' stop-color='${t}' stop-opacity='0'/></radialGradient></defs><rect width='360' height='640' fill='#05030f'/><rect width='360' height='640' fill='url(#n1)'/><rect width='360' height='640' fill='url(#n2)'/>`;for(let s=0;s<110;s++)i+=`<circle cx='${(e()*360).toFixed(0)}' cy='${(e()*640).toFixed(0)}' r='${(e()*1.4+.2).toFixed(1)}' fill='#fff' fill-opacity='${(.3+e()*.7).toFixed(2)}'/>`;return mn(360,640,i)}function lp(){let n=`<defs>${Zn("g","#1a0638","#ff2e93")}</defs><rect width='360' height='640' fill='url(#g)'/><circle cx='180' cy='330' r='90' fill='#ffd25b' fill-opacity='.9'/><rect y='400' width='360' height='240' fill='#12031f'/>`;for(let t=0;t<14;t++)n+=`<path d='M${180+(t-7)*8} 400 L${180+(t-7)*90} 640' stroke='#ff5bd1' stroke-opacity='.7'/>`;for(let t=1;t<9;t++)n+=`<path d='M0 ${400+t*t*3.7} H360' stroke='#ff5bd1' stroke-opacity='.6'/>`;return mn(360,640,n)}var Xi=(n,t,e,i)=>`radial-gradient(60% 45% at 15% 10%, ${n}, transparent 70%), radial-gradient(55% 40% at 90% 25%, ${t}, transparent 70%), radial-gradient(60% 45% at 20% 95%, ${e}, transparent 70%), radial-gradient(50% 40% at 95% 90%, ${i}, transparent 70%), #0a0a14`,xi=[["mesh-sunrise","Sunrise mesh","Gradients",Xi("#ff9a5b","#ff4f81","#6a3cff","#ffd25b")],["mesh-lagoon","Lagoon mesh","Gradients",Xi("#00d4ff","#2a6bff","#00c9a7","#7a4bff")],["mesh-orchid","Orchid mesh","Gradients",Xi("#c04bff","#ff6fa8","#3c3cff","#00d4ff")],["mesh-ember","Ember mesh","Gradients",Xi("#ff3d00","#ffb300","#8e0e2c","#ff6f00")],["mesh-mint","Mint mesh","Gradients",Xi("#2fe0b4","#9bff7a","#0b8fd6","#00b894")],["mesh-night","Night mesh","Gradients",Xi("#1f2a7a","#5b2a86","#0b4d6b","#2a1a5e")],["poly-blue","Low poly blue","Geometric",Ea("#0a3a8a","#14c8b4",3)],["poly-rose","Low poly rose","Geometric",Ea("#8a0a4a","#ff7a45",9)],["poly-violet","Low poly violet","Geometric",Ea("#2a0a6a","#c04bff",21)],["hex-cyan","Hex grid","Geometric",Zd("#04152e","#0a6cff","#7fdcff")],["hex-gold","Hex gold","Geometric",Zd("#1a1205","#8a5a00","#ffd25b")],["waves-blue","Waves","Geometric",Yd("#0a2a6a","#14c8b4","#fff")],["waves-sunset","Sunset waves","Geometric",Yd("#4a0a5a","#ff7a45","#fff")],["mount-dusk","Mountains dusk","Landscapes",Aa("#2a1a5e","#ff7a8a",["#4a2a6a","#2a1a4a","#150a2a"],"#ffd9a0")],["mount-ice","Mountains ice","Landscapes",Aa("#0a2a5a","#9fd8ff",["#5a86b8","#2e5a8a","#12304f"],"#fff")],["dunes","Desert","Landscapes",Aa("#3a1a0a","#ffb347",["#c8742a","#8a4a1a","#4a2a0a"],"#fff2c0")],["city-night","City night","Landscapes",Kd("#0a0a2a","#3a1a6a","#0a0a1a","#ffd25b")],["city-cyan","City neon","Landscapes",Kd("#02121f","#0a4a6a","#03080f","#7fffff")],["pitch","Match night pitch","Sports",op()],["arena","Arena (red and white)","Sports",ap()],["victory","Victory rays","Sports",Jd("#ffcf4d","#4a2a00","#fff")],["rays-blue","Blue rays","Sports",Jd("#4aa8ff","#031a3a","#fff")],["nebula","Nebula","Space",jd("#7a4bff","#ff4f81")],["nebula-blue","Deep nebula","Space",jd("#0a6cff","#00d4ff")],["galaxy","Galaxy","Space","conic-gradient(from 200deg at 50% 45%, #05030f, #3a1a8a, #ff4f81, #05030f 40%, #0a6cff, #05030f)"],["synth","Synthwave","Retro",lp()],["stripes","Diagonal stripes","Retro","repeating-linear-gradient(135deg, #14c8b4 0 40px, #0a6cff 40px 80px, #7a4bff 80px 120px)"]];function Qd(){return[...xi.map(n=>n[0]),...yi().map(n=>"my:"+n.id)]}function gn(n){if(typeof n=="string"&&n.startsWith("my:"))return Cr(n.slice(3));let t=xi.find(e=>e[0]===n);return t?t[3]:""}var Ke={name:"Cairo",country:"Egypt",lat:30.0444,lon:31.2357},cp=n=>n===0?"Clear":n<=3?"Partly cloudy":n<=48?"Fog":n<=67?"Rain":n<=77?"Snow":n<=82?"Showers":"Storm";function Ta(){try{return[vr()]}catch{return[]}}async function Ra(n,t,e,i){try{let o=JSON.parse(localStorage.getItem(n)||"null");if(o&&Date.now()-o.t<t)return o.v}catch{}let s=await fetch(e);if(!s.ok)throw 0;let r=i(await s.json());try{localStorage.setItem(n,JSON.stringify({t:Date.now(),v:r}))}catch{}return r}var Ca=[{k:"tv",g:"linear-gradient(120deg,#3b0a2a,#b51f66 60%,#ff5b7a)",h:"OMNI TV",s:"Play your own playlist and zap with the remote.",b:"Open OMNI TV",app:"tv"},{k:"world",g:"linear-gradient(120deg,#3a0f5c,#a3194b 60%,#ff7a45)",h:"Enter the 3D World",s:"Walk through shared spaces built by people.",b:"Open OMNI WORLD",app:"world"},{k:"identity",g:"linear-gradient(120deg,#06214a,#0a6cff 65%,#00d4ff)",h:"Your OMNI identity",s:"One handle that works across OMNIVERSE.",b:"Open OMNI IDENTITY",app:"identity"},{k:"creator",g:"linear-gradient(120deg,#0b3b2c,#1f8a5b 60%,#c6f56a)",h:"Create your own space",s:"Build and publish a world from this screen.",b:"Open OMNI CREATOR",app:"creator"}];function th(n){let{APPS:t}=window.__omni,e=new Date,i=["tv","browser","world","files","creator","market","identity","store","settings"].filter(v=>t[v]),s=[["prayer","Prayer times","moon"],["play",tn()?"Google Play":"OMNI STORE","store"],["browser","Internet browser","browser"],["look","Appearance","settings"],["help","Help","about"]];n.innerHTML=`<div class="tvh">
    <div class="tv-top">
      <div class="tv-brand">AETHON <b>OMNIVERSE</b></div>
      <nav class="tv-nav">
        <button class="tv-pill cur" data-go="home">${x("Home")}</button>
        <button class="tv-pill" data-go="apps">${x("Apps")}</button>
        <button class="tv-pill" data-go="net">${x("Internet")}</button>
        <button class="tv-pill" data-go="settings">${x("Settings")}</button>
        <button class="tv-pill" data-go="lang"><b class="lang-glyph">A<small>\u6587</small></b></button>
      </nav>
      <div class="tv-clock"><div class="tv-time" id="tv-time">${e.toLocaleTimeString(Ta(),{hour:"2-digit",minute:"2-digit"})}</div>
        <div class="tv-date">${e.toLocaleDateString(Ta(),{weekday:"long",day:"numeric",month:"long"})}</div>
        <div class="tv-wx muted" id="tv-wx">${Ke.name}</div></div>
    </div>
    <div class="tv-rail">${s.map(([v,y,u])=>`<button class="tv-short" data-sc="${v}">${Zt(u,"mini")}<span>${x(y)}</span></button>`).join("")}</div>
    <div class="tv-hero" id="tv-hero"></div>
    <div class="tv-side">
      <div class="tv-card" id="tv-prayer"><span class="wd-k">${x("Next prayer")}</span><b>\u2026</b><span class="muted small">${Ke.name}</span></div>
      <div class="tv-card tv-recent"><span class="wd-k">${x("Recently used")}</span><div id="tv-recents"></div></div>
    </div>
    <div class="tv-apps-h"><span>${x("Apps")}</span><button class="tv-more" id="tv-all">${x("All apps")}</button></div>
    <div class="tv-apps" id="tv-apps">
      ${i.map(v=>`<button class="app-icon tv-app" data-app="${v}">${Zt(v)}<span class="ai-name">${x(t[v].nameKey)}</span></button>`).join("")}
      ${tn()?Rn().map(vi).join(""):""}
    </div>
  </div>`;let r=v=>n.querySelector(v),o=0,a=r("#tv-hero"),l=()=>{let v=Ca[o],y=k.get("heroStyle","gradient");a.style.background=y!=="gradient"&&gn(y)?gn(y):v.g,a.classList.toggle("img",y!=="gradient"),a.innerHTML=`<div class="tv-hero-in"><h1>${x(v.h)}</h1><p>${x(v.s)}</p><button class="tv-cta" data-hero="${v.app}">${x(v.b)}</button><div class="tv-dots">${Ca.map((u,g)=>`<i class="${g===o?"on":""}"></i>`).join("")}</div></div>`,a.querySelector("[data-hero]").onclick=()=>Ft(v.app)};l();let c=setInterval(()=>{if(!a.isConnected)return clearInterval(c);document.activeElement&&a.contains(document.activeElement)||(o=(o+1)%Ca.length,l())},9e3);qi(n,null),n.querySelectorAll("[data-app]").forEach(v=>v.onclick=()=>Ft(v.dataset.app));let d=()=>document.dispatchEvent(new CustomEvent("omni:start"));r("#tv-all").onclick=d,n.querySelectorAll("[data-go]").forEach(v=>v.onclick=()=>{let y=v.dataset.go;y==="apps"?d():y==="net"?Ft("browser"):y==="settings"?Ft("settings"):y==="lang"&&(document.getElementById("lang-modal").hidden=!1)}),n.querySelectorAll("[data-sc]").forEach(v=>v.onclick=()=>{let y=v.dataset.sc;y==="prayer"?(r("#tv-prayer").scrollIntoView({block:"nearest"}),Ft("about",{params:{view:"apps"}})):y==="play"?tn()?pn("com.android.vending"):Ft("store"):y==="browser"?Ft("browser"):y==="look"?Ft("settings"):Ft("about")}),n.querySelector("[data-sc=prayer]").onclick=()=>dp();let h=JSON.parse(localStorage.getItem("omni.recentApps")||"[]").slice(0,4),p=r("#tv-recents");h.length||(p.innerHTML=`<p class="muted small">${x("Apps you open appear here.")}</p>`),h.forEach(v=>{let y=document.createElement("button");if(y.className="tv-rec",v.kind==="app"&&t[v.ref])y.innerHTML=`${Zt(v.ref,"mini")}<span></span>`,y.querySelector("span").textContent=x(t[v.ref].nameKey),y.onclick=()=>Ft(v.ref);else if(v.kind==="pkg"){let u=Rn().find(g=>g.pkg===v.ref);if(!u)return;y.innerHTML='<span class="nt-mini"></span><span></span>',y.querySelector("span:last-child").textContent=u.label,y.onclick=()=>pn(v.ref)}else return;p.appendChild(y)});let m=setInterval(()=>{let v=r("#tv-time");if(!v)return clearInterval(m);v.textContent=new Date().toLocaleTimeString(Ta(),{hour:"2-digit",minute:"2-digit"})},15e3);Ra("omni.tvwx",30*6e4,`https://api.open-meteo.com/v1/forecast?latitude=${Ke.lat}&longitude=${Ke.lon}&current=temperature_2m,weather_code`,v=>({c:Math.round(v.current.temperature_2m),w:v.current.weather_code})).then(v=>{let y=r("#tv-wx");y&&(y.textContent=`${Ke.name} \xB7 ${v.c}\xB0C \xB7 ${x(cp(v.w))}`)}).catch(()=>{let v=r("#tv-wx");v&&(v.textContent=`${Ke.name} \xB7 ${x("Weather needs internet")}`)}),Ia().then(v=>{let y=r("#tv-prayer");if(!y)return;let u=new Date,g=["Fajr","Dhuhr","Asr","Maghrib","Isha"],_=null;for(let M of g){let[f,S]=v[M].split(":"),A=new Date;if(A.setHours(+f,+S,0,0),A>u){_=[M,v[M]];break}}_||(_=["Fajr",v.Fajr]),y.innerHTML=`<span class="wd-k">${x("Next prayer")}</span><b>${x(_[0])} ${_[1]}</b><span class="muted small">${Ke.name}</span>`}).catch(()=>{let v=r("#tv-prayer");v&&(v.querySelector("b").textContent=x("Needs internet"))}),setTimeout($i,250)}function eh(){Ra("omni.tvwx",30*6e4,`https://api.open-meteo.com/v1/forecast?latitude=${Ke.lat}&longitude=${Ke.lon}&current=temperature_2m,weather_code`,n=>({c:Math.round(n.current.temperature_2m),w:n.current.weather_code})).catch(()=>{}),Ia().catch(()=>{})}function Ia(){let n="omni.tvpray."+new Date().toISOString().slice(0,10);return Ra(n,12*36e5,`https://api.aladhan.com/v1/timingsByCity?city=${Ke.name}&country=${Ke.country}&method=5`,t=>{let e=t.data.timings;return{Fajr:e.Fajr,Sunrise:e.Sunrise,Dhuhr:e.Dhuhr,Asr:e.Asr,Maghrib:e.Maghrib,Isha:e.Isha}})}function dp(){document.querySelector(".tv-dialog")?.remove();let n=document.createElement("div");n.className="tv-dialog glass",n.innerHTML=`<h2>${x("Prayer times")} \xB7 ${Ke.name}</h2><div class="tv-pt"></div><button class="cta" id="tvd-x">${x("Close")}</button>`,document.getElementById("root").appendChild(n),n.querySelector("#tvd-x").onclick=()=>{n.remove(),$i()},Ia().then(t=>{n.querySelector(".tv-pt").innerHTML=Object.entries(t).map(([e,i])=>`<div><span>${x(e)}</span><b>${i}</b></div>`).join("")}).catch(()=>{n.querySelector(".tv-pt").textContent=x("Needs internet")}),setTimeout(()=>n.querySelector("#tvd-x").focus(),50)}ne();ee();var vn=()=>k.get("pinSites",[])||[],sh=n=>{if(n=(n||"").trim(),!n)return"";if(!/^https?:\/\//i.test(n)){if(!/^[^\s/]+\.[a-z]{2,}/i.test(n))return"";n="https://"+n}try{return new URL(n).href}catch{return""}},Pa=n=>{try{return new URL(n).host.replace(/^www\./,"")}catch{return n}};function _i(n,t){let e=sh(n);if(!e)return!1;let i=vn();return i.some(s=>s.url===e)||(i.push({url:e,name:(t||"").trim().slice(0,40)||Pa(e)}),k.set("pinSites",i.slice(0,200)),document.dispatchEvent(new CustomEvent("omni:sitepins"))),!0}function Ir(n){k.set("pinSites",vn().filter(t=>t.url!==n)),document.dispatchEvent(new CustomEvent("omni:sitepins"))}var La=n=>vn().some(t=>t.url===sh(n));function Na(n){let t=0,e=/<a\s[^>]*href\s*=\s*"([^"]+)"[^>]*>([^<]*)<\/a>/gi,i,s=!1;for(;i=e.exec(n);)s=!0,/^https?:/i.test(i[1])&&_i(i[1],i[2].replace(/&amp;/g,"&"))&&t++;return s||n.split(/[\s,]+/).forEach(r=>{/^https?:\/\/|^[^\s/]+\.[a-z]{2,}/i.test(r)&&_i(r)&&t++}),t}var hp=n=>{let t=0;for(let e of n)t=(t*31+e.charCodeAt(0))%360;return t};function Da(n,t){let e=hp(Pa(n.url)),i=document.createElement("button");i.className="app-icon site-pin",i.dataset.site=n.url;let s=document.createElement("span");s.className="itile"+(t?" dock":""),s.style.cssText=`--g1:hsl(${e} 80% 62%);--g2:hsl(${(e+40)%360} 75% 42%);display:grid;place-items:center;font-weight:800;font-size:22px;color:#fff`,s.textContent=(n.name||Pa(n.url))[0].toUpperCase();let r=document.createElement("span");return r.className="ai-name",r.textContent=n.name,i.append(s,r),i.onclick=()=>window.__omni.wm.openApp("browser",{params:{address:n.url}}),i}function nh(n){let t=document.createElement("div");t.textContent=n,t.style.cssText="position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9999;padding:10px 18px;border-radius:99px;background:rgba(20,26,50,.92);border:1px solid rgba(255,255,255,.2);color:#fff;font-size:13px;max-width:86vw;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.5)",document.body.appendChild(t),setTimeout(()=>{t.style.transition="opacity .4s",t.style.opacity=0,setTimeout(()=>t.remove(),450)},2600)}function ih(n){let t=n||{},e=t.url||"";if(!/^https?:\/\//i.test(e)){let i=String(t.text||"").match(/https?:\/\/[^\s]+/i);e=i?i[0]:""}if(!e||!_i(e,t.title&&t.title.length<40?t.title:"")){nh(x("That share did not contain a link"));return}nh(x("Pinned to your home screen"))}function rh(){if(window.addEventListener("omni-share",n=>ih(n.detail)),window.__omniSharePending){let n=window.__omniSharePending;try{delete window.__omniSharePending}catch{window.__omniSharePending=null}setTimeout(()=>ih(n),600)}}ee();ne();var oh=[["slide","Slide"],["cube","Cube"],["fade","Fade"],["zoom","Zoom"],["cards","Cards"],["wave","Wave"]],Pr=null,Ua=()=>document.documentElement.dir==="rtl";function $s(n,t){let e=document.getElementById("wp");if(!e)return;let i=document.getElementById("wp2");i||(i=document.createElement("div"),i.id="wp2",i.style.cssText="position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:0;transition:opacity .8s",e.after(i));let s=gn(n);if(s){if(document.body.classList.add("has-wp"),e.hidden=!1,t){e.style.background=s,i.style.opacity=0;return}i.style.background=s,i.style.opacity=1,setTimeout(()=>{e.style.background=s,i.style.opacity=0},850)}}function up(){let n=document.getElementById("wp2");n&&n.remove(),document.dispatchEvent(new CustomEvent("omni:wallpaper"))}function ah(n){Pr&&(Pr(),Pr=null);let t=n.querySelector(".home.os");if(!t||k.get("homeScroll","vertical")!=="pages"||document.body.dataset.ui==="tv")return;let e=k.get("pageEffect","slide"),i=k.get("pageWall","same"),s=[...t.querySelectorAll(".os-grid .app-icon")].filter(b=>!b.closest(".os-dock")),r=t.querySelector(".os-widgets");[".os-sec",".os-worlds",".home-foot",".pins-empty",".os-grid"].forEach(b=>t.querySelectorAll(b).forEach(w=>{w.closest(".os-dock")||w.remove()})),t.classList.add("pg-mode"),t.dataset.fx=e;let o=document.createElement("div");o.className="pg-wrap";let a=document.createElement("div");a.className="pg-track";let l=document.createElement("div");l.className="pg-dots",o.append(a,l);let c=t.querySelector(".os-dock");t.insertBefore(o,c);let d=0,h=()=>d=o.clientHeight||420,p={s:[42,70,10],m:[50,80,11],l:[60,100,11.5]},m=Math.min(6,Math.max(3,+k.get("pgCols",4)||4)),v=p[k.get("pgSize","m")]||p.m;o.style.setProperty("--pcols",m),o.style.setProperty("--tile",v[0]+"px"),o.style.setProperty("--pitch",v[1]+"px"),o.style.setProperty("--pfont",v[2]+"px");let y=[];function u(){a.innerHTML="",y=[];let b=k.get("pgRows","auto"),w=h()-12,R=v[1];if(b!=="auto"){let V=Math.max(2,Math.min(10,+b||6));R=Math.max(56,Math.min(v[1],Math.floor(w/V)))}o.style.setProperty("--pitch",R+"px"),o.style.setProperty("--tile",Math.min(v[0],R-26)+"px");let D=V=>b==="auto"?Math.max(2,Math.min(10,Math.floor((w-V)/R))):Math.max(2,Math.min(10,Math.min(+b||6,Math.floor((w-V)/R)))),N=r?(r.offsetHeight||118)+10:0,H=0,G=0;for(;H<s.length||G===0;){let V=document.createElement("section");V.className="pg-page";let Y=document.createElement("div");Y.className="pg-in",V.appendChild(Y),G===0&&r&&Y.appendChild(r);let U=document.createElement("div");U.className="app-grid os-grid";let j=m*D(G===0?N:0);if(s.slice(H,H+j).forEach(nt=>U.appendChild(nt)),H+=j,Y.appendChild(U),a.appendChild(V),y.push(V),G++,H>=s.length)break}l.classList.toggle("many",y.length>6),l.innerHTML=y.length>6?"<b></b>":y.map((V,Y)=>`<i data-k="${Y}"></i>`).join(""),l.querySelectorAll("i").forEach(V=>V.onclick=()=>a.scrollTo({left:(Ua()?-1:1)*+V.dataset.k*a.clientWidth,behavior:"smooth"})),f()}let g=()=>{let b=Qd();return b.length?b:xi.map(w=>w[0])},_=0,M="";function f(){let b=a.clientWidth||1,R=Math.abs(a.scrollLeft)/b,D=Ua()?-1:1;y.forEach((G,V)=>{let Y=V-R,U=Math.min(1,Math.abs(Y)),j=G.firstChild.style;j.transform="",j.opacity="",j.zIndex="",j.transformOrigin="",e==="cube"?(j.transformOrigin=Y*D>0?"left center":"right center",j.transform=`perspective(900px) rotateY(${-Y*D*55}deg)`,j.opacity=1-U*.4):e==="fade"?(j.transform=`translateX(${-Y*b*D}px)`,j.opacity=1-U):e==="zoom"?(j.transform=`scale(${1-U*.35})`,j.opacity=1-U*.7):e==="cards"&&(Y<0?(j.transform=`translateX(${-Y*b*.55*D}px) scale(${1-U*.12})`,j.opacity=1-U,j.zIndex=1):j.zIndex=2),e==="wave"&&G.querySelectorAll(".app-icon").forEach((nt,ht)=>{let Z=ht%m,xt=Math.floor(ht/m);nt.style.transform=U>.001?`translateY(${Math.sin((Z+xt*.7)*.9+Y*3)*U*46}px) rotate(${Math.sin(Z+Y*4)*U*14}deg)`:""})});let N=Math.min(y.length-1,Math.round(R));l.querySelectorAll("i").forEach((G,V)=>G.classList.toggle("on",V===N));let H=l.querySelector("b");if(H&&(H.textContent=N+1+" / "+y.length),N!==_){if(_=N,i==="custom"){let G=(k.get("pageWallMap",{})||{})[N]||k.get("wallpaper","aurora");G!==M&&(M=G,$s(G))}else if(i==="perpage"){let G=g(),V=G[(k.get("pageWallOff",0)+N*3)%G.length];V!==M&&(M=V,$s(V))}}}a.addEventListener("scroll",()=>{o.isConnected&&f()},{passive:!0});let S=()=>{if(!o.isConnected)return;let b=_;u(),a.scrollLeft=(Ua()?-1:1)*b*a.clientWidth};window.addEventListener("resize",S);let A=null,T=g();if(i==="custom"&&(M=(k.get("pageWallMap",{})||{})[0]||k.get("wallpaper","aurora"),$s(M,!0)),i==="perpage"&&(M=T[k.get("pageWallOff",0)%T.length],$s(M,!0)),i==="auto"){let b=Math.max(0,T.indexOf(k.get("wallpaper","aurora")));A=setInterval(()=>{if(!o.isConnected)return P();b=(b+1)%g().length,$s(g()[b])},Math.max(5,k.get("pageWallSec",15))*1e3)}let P=()=>{clearInterval(A),window.removeEventListener("resize",S),i!=="same"&&up()};Pr=P,requestAnimationFrame(u),setTimeout(()=>{o.isConnected&&Math.abs(o.clientHeight-d)>20&&S()},600)}function en(n,t){t||un();let e=t?[...n.querySelectorAll(":scope > .window")]:[];if(e.forEach(f=>f.remove()),document.body.dataset.ui==="tv")return th(n);let{APPS:i}=window.__omni,s=k.get("favApps",["browser","world","files","creator","market","identity","store"]),r=Id(),o=k.get("appsLayout","all"),a=k.get("identity",null),l=Object.keys(i).filter(f=>f!=="home"),c=["browser","world","files","settings"].filter(f=>i[f]),d=l.filter(f=>!c.includes(f)),h=new Date,p=lh(h),m=h.toLocaleDateString(ch(),{weekday:"long",day:"numeric",month:"long"});n.innerHTML=`
  <div class="home os">
    <div class="os-orbs"></div>
    <div class="os-clock">
      <div class="os-time" id="os-time">${p}</div>
      <div class="os-date">${m}</div>
      <div class="os-brand">AETHON <b>OMNIVERSE</b></div>
    </div>
    <div class="home-search os-search">
      <input id="hs-input" placeholder="${x("Search apps, worlds, files, or type an omni:// address")}" autocomplete="off">
      <div id="hs-results" hidden></div>
    </div>
    <div class="os-widgets">
      <button class="glass widget" id="w-world"><span class="wd-k">${x("World")}</span><b>${x("Enter the 3D World")}</b><span class="wd-s">${r.length?r[0].name:x("No worlds visited yet. Enter OMNI WORLD to explore.")}</span></button>
      <button class="glass widget" data-app="identity"><span class="wd-k">${x("OMNI IDENTITY")}</span><b>${a?"@"+a.handle:x("Create your OMNI identity")}</b><span class="wd-s">${navigator.onLine?x("NETWORK"):x("OFFLINE")}</span></button>
    </div>
    <div class="app-grid os-grid">
      ${d.map(f=>`<button class="app-icon" data-app="${f}">
        ${Zt(f)}<span class="ai-name">${x(i[f].nameKey)}</span>
      </button>`).join("")}
    </div>
    ${tn()?`<h3 class="os-sec">${x("My apps")}</h3>
      <div class="app-grid os-grid" id="home-pins">${Hs().map(f=>Rn().find(S=>S.pkg===f)).filter(Boolean).map(vi).join("")||`<p class="muted small pins-empty">${x("Long-press a phone app and choose Add to home. Then hold it and drag to reorder.")}</p>`}</div>
      ${o==="all"?`<h3 class="os-sec">${x("Phone apps")}</h3>
      <div class="app-grid os-grid" id="home-native">${Rn().map(vi).join("")}</div>`:""}`:""}
    ${r.length?`<div class="world-row os-worlds" id="home-recents">${r.slice(0,4).map(f=>`
      <button class="world-card" data-address="${f.address}">
        <span class="wc-kind">${ze(f.kind)}</span><b>${f.name}</b>
        ${f.demo?`<span class="badge demo">${x("DEMO")}</span>`:`<span class="badge local">${x("LOCAL")}</span>`}
      </button>`).join("")}</div>`:""}
    <p class="home-foot muted">${x("Early build. Everything runs on this device; accounts, cloud sync and payments are not enabled.")}</p>
    <div class="os-dock">
      <button class="app-icon dock-icon" id="dock-drawer">${Zt("drawer","dock")}</button>
      ${c.map(f=>`<button class="app-icon dock-icon" data-app="${f}">${Zt(f,"dock")}</button>`).join("")}
    </div>
  </div>`,qi(n,null,{custom:"#home-pins"}),pp(n.querySelector("#home-pins"));let v=()=>{if(!n.querySelector("#home-pins"))return document.removeEventListener("omni:pins",v);en(n)};document.addEventListener("omni:pins",v),n.querySelector("#dock-drawer").onclick=()=>document.dispatchEvent(new CustomEvent("omni:start"));let y=setInterval(()=>{let f=n.querySelector("#os-time");if(!f){clearInterval(y);return}f.innerHTML=lh(new Date)},15e3);n.querySelectorAll("[data-app]").forEach(f=>{f.onclick=()=>f.dataset.app==="__all"?Ft("about",{params:{view:"apps"}}):Ft(f.dataset.app)}),n.querySelectorAll("[data-address]").forEach(f=>{f.onclick=()=>window.__omni.openAddress(f.dataset.address)}),n.querySelector("#w-world").onclick=()=>Ft("world");let u=n.querySelector("#hs-input"),g=n.querySelector("#hs-results");u.oninput=()=>{let f=u.value,S=Qe(f),A=Er(f);if(!f.trim()){g.hidden=!0;return}g.hidden=!1,g.innerHTML=A.map(T=>`<button class="sr native-sr" data-pkg2="${T.pkg}"><span class="nt-mini"></span><b></b><span class="sr-type">${x("Phone app")}</span></button>`).join("")+(S.length?S.map((T,P)=>`
      <button class="sr" data-i="${P}"><span>${T.icon}</span><b>${T.title}</b>
      <span class="sr-type">${x(fp(T.type))}</span></button>`).join(""):A.length?"":`<div class="sr none">${x("No results.")}</div>`),g.querySelectorAll("[data-pkg2]").forEach((T,P)=>{let b=A[P];T.querySelector("b").textContent=b.label,T.onclick=()=>pn(b.pkg)}),g.querySelectorAll(".sr[data-i]").forEach(T=>{T.onclick=()=>Lr(S[+T.dataset.i])})},u.onkeydown=f=>{if(f.key==="Enter"){let S=Qe(u.value);if(u.value.trim().startsWith("omni://")){window.__omni.openAddress(u.value.trim());return}S.length&&Lr(S[0])}};let _=n.querySelector(".home.os .os-grid");_&&vn().forEach(f=>_.appendChild(Da(f)));let M=()=>{let f=n.querySelector(".home.os");if(!f)return document.removeEventListener("omni:sitepins",M);if(f.classList.contains("pg-mode"))return;let S=f.querySelector(".os-grid");S&&(S.querySelectorAll(".site-pin").forEach(A=>A.remove()),vn().forEach(A=>S.appendChild(Da(A))))};document.addEventListener("omni:sitepins",M),ah(n),e.forEach(f=>n.appendChild(f))}function Lr(n){n.type==="app"?Ft(n.id):n.address&&window.__omni.openAddress(n.address)}function fp(n){return{app:"App",world:"World",file:"File",address:"Address",site:"Website",web:"Search the web"}[n]||n}function ze(n){return{community:"\u{1F3DB}",education:"\u{1F393}",commerce:"\u{1F6CD}",entertainment:"\u{1F3AE}",science:"\u{1F52C}"}[n]||"\u{1F30D}"}function ch(){try{return[vr()]}catch{return[]}}function pp(n){n&&n.querySelectorAll(".app-icon.native").forEach(t=>{let e=t.dataset.pkg,i=null,s=!1,r=0,o=0,a=!1,l=()=>[...n.querySelectorAll(".app-icon.native")],c=h=>{s&&h.preventDefault()};t.addEventListener("contextmenu",h=>h.preventDefault()),t.addEventListener("pointerdown",h=>{r=h.clientX,o=h.clientY,a=!1,s=!1,i=setTimeout(()=>{s=!0,t.classList.add("lifted");try{navigator.vibrate&&navigator.vibrate(15)}catch{}try{t.setPointerCapture(h.pointerId)}catch{}},380)}),t.addEventListener("pointermove",h=>{let p=h.clientX-r,m=h.clientY-o;if(!s){(Math.abs(p)>8||Math.abs(m)>8)&&clearTimeout(i);return}(Math.abs(p)>6||Math.abs(m)>6)&&(a=!0),t.style.transform=`translate(${p}px, ${m}px) scale(1.12)`,t.style.pointerEvents="none";let v=document.elementFromPoint(h.clientX,h.clientY);t.style.pointerEvents="";let y=v&&v.closest&&v.closest("#home-pins .app-icon.native");if(y&&y!==t){let u=l(),g=u.indexOf(t),_=u.indexOf(y),M=t.getBoundingClientRect();n.insertBefore(t,_>g?y.nextSibling:y);let f=t.getBoundingClientRect();r+=f.left-M.left,o+=f.top-M.top,t.style.transform=`translate(${h.clientX-r}px, ${h.clientY-o}px) scale(1.12)`}});let d=()=>{clearTimeout(i),s&&(s=!1,t.classList.remove("lifted"),t.style.transform="",a?mp(l().map(h=>h.dataset.pkg)):_a(Rn().find(h=>h.pkg===e)),t.__suppress=!0,setTimeout(()=>{t.__suppress=!1},50))};t.addEventListener("pointerup",d),t.addEventListener("pointercancel",d),t.addEventListener("touchmove",c,{passive:!1}),t.addEventListener("click",h=>{t.__suppress||pn(e)})})}function mp(n){try{localStorage.setItem("omni:pinned",JSON.stringify(n))}catch{}}function lh(n){try{let t=(ch()[0]||"en")+"-u-nu-latn";return new Intl.DateTimeFormat(t,{hour:"2-digit",minute:"2-digit"}).formatToParts(n).map(i=>i.type==="dayPeriod"?`<small class="os-ap">${i.value}</small>`:i.value).join("").replace(/\s+(<small)/,"$1")}catch{return n.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}}ee();ne();function dh(n,t={}){let e=t.address||"omni://home",i=null,s=()=>{n.innerHTML=`
    <div class="browser">
      <div class="b-bar">
        <button class="ghost small" id="b-home" title="${x("Start page")}">\u25EE</button>
        <input id="b-addr" value="${e}" spellcheck="false" autocomplete="off">
        <button class="ghost small" id="b-pin" title="${x("Pin to home screen")}">\u2606</button>
        <button class="cta small" id="b-go">${x("Go")}</button>
      </div>
      <div id="b-page" class="b-page"></div>
    </div>`;let a=n.querySelector("#b-addr"),l=()=>r(a.value.trim());n.querySelector("#b-go").onclick=l;let c=n.querySelector("#b-pin"),d=()=>{let u=/^https?:/.test(e);c.hidden=!u,c.textContent=La(e)?"\u2605":"\u2606"};c.onclick=()=>{La(e)?Ir(e):_i(e),d()},n.querySelector("#b-home").onclick=()=>r("omni://home");let h=document.createElement("div");h.className="b-sug glass",h.hidden=!0,n.querySelector(".b-bar").appendChild(h);let p=[],m=-1,v=u=>{h.hidden=!0,r(u.address)},y=()=>{let u=a.value.trim();if(!u||u===e){h.hidden=!0;return}p=Qe(u).filter(g=>g.type!=="file").slice(0,9),m=-1,h.hidden=!p.length,h.innerHTML=p.map((g,_)=>`<button class="sr" data-i="${_}"><span>${g.icon}</span><b></b><span class="sr-type">${x(g.type==="site"?"Website":g.type==="web"?"Search the web":g.type==="app"?"App":g.type==="world"?"World":"Address")}</span></button>`).join(""),h.querySelectorAll(".sr").forEach((g,_)=>{g.querySelector("b").textContent=p[_].title,g.onmousedown=M=>{M.preventDefault(),v(p[_])}})};a.oninput=y,a.onfocus=()=>{a.select()},a.onblur=()=>setTimeout(()=>{h.hidden=!0},120),a.onkeydown=u=>{if(u.key==="ArrowDown"||u.key==="ArrowUp"){if(h.hidden)return;u.preventDefault(),m=(m+(u.key==="ArrowDown"?1:-1)+p.length)%p.length,h.querySelectorAll(".sr").forEach((g,_)=>g.classList.toggle("sel",_===m));return}if(u.key==="Escape"){h.hidden=!0;return}u.key==="Enter"&&(!h.hidden&&m>=0?v(p[m]):(h.hidden=!0,l()))},i=r,window.__pinSync=d,o(e),d()},r=a=>{a&&(/^(omni|https?):\/\//.test(a)||(a.includes(".")&&!a.includes(" ")?a="https://"+a:a.includes(" ")?a="https://duckduckgo.com/?q="+encodeURIComponent(a):a="omni://"+a.replace(/^\/+/,"")),e=a,xd(a),window.__pinSync&&setTimeout(window.__pinSync,0),n.querySelector("#b-addr").value=a,o(a))},o=a=>{let l=n.querySelector("#b-page");a.startsWith("omni://")?vp(l,a,r):gp(l,a)};return s(),a=>{a&&a.address&&i&&i(a.address)}}function gp(n,t){let u;try{u=new URL(t);if(u.protocol!=="http:"&&u.protocol!=="https:")throw 0}catch{n.textContent="";let d=document.createElement("div");d.className="pad center";d.textContent=x("Address not found");n.appendChild(d);return}let inApp=!!window.OmniNative,w=document.createElement("div");w.className="web-note";let bd=document.createElement("span");bd.className="badge ext";bd.textContent=x("EXTERNAL WEB");let p=document.createElement("p");p.className="muted small";let nb=inApp&&typeof window.OmniNative.openBrowser=="function";p.textContent=inApp?x(nb?"This page is outside OMNIVERSE. It opens in a separate, sandboxed browser window.":"This page is outside OMNIVERSE. For your safety it opens in your browser, not inside the app."):x("This page is outside OMNIVERSE. Some sites refuse to open inside a frame; if the page below stays blank, open it externally.");let l=document.createElement("a");l.className="ghost small";l.href=u.href;l.target="_blank";l.rel="noopener";l.textContent=x("Open externally")+" \u2197";w.append(bd,p);if(nb){let ob=document.createElement("button");ob.type="button";ob.className="ghost";ob.textContent=x("Open in OMNI Browser");ob.addEventListener("click",()=>{try{window.OmniNative.openBrowser(u.href)}catch{}});w.appendChild(ob)}w.appendChild(l);n.textContent="";n.appendChild(w);if(!inApp){let f=document.createElement("iframe");f.className="web-frame";f.setAttribute("sandbox","allow-scripts allow-same-origin allow-forms allow-popups");f.src=u.href;n.appendChild(f)}}function vp(n,t,e){let i=zs(t);if(i&&i.type==="missing"&&t.startsWith("omni://world/"))return xp(n,t,e);if(!i||i.type==="missing"){n.innerHTML=`<div class="pad center">
      <h2>\u{1F6F0} ${x("Address not found")}</h2>
      <p class="mono">${omniEsc(t)}</p>
      <p class="muted">${x("No world, app or identity is registered at this address on this device.")}</p>
    </div>`;return}if(i.type==="home"){let s=Xn();n.innerHTML=`<div class="pad">
      <h1 class="b-logo">\u25EE AETHON <b>OMNIVERSE</b></h1>
      <p class="muted">${x("The start page of the omni:// network.")}</p>
      <h3>${x("Apps")}</h3>
      <div class="link-grid">${["browser","world","files","creator","market","identity","search","settings"].map(r=>`<button class="link-card" data-nav="omni://app/${r}">${window.__omni.APPS[r].icon} ${x(window.__omni.APPS[r].nameKey)}</button>`).join("")}</div>
      <h3>${x("Registered worlds")}</h3>
      <div class="link-grid">${s.map(r=>`
        <button class="link-card" data-nav="${r.address}">${ze(r.kind)} ${r.name}
        ${r.demo?`<span class="badge demo">${x("DEMO")}</span>`:`<span class="badge local">${x("LOCAL")}</span>`}</button>`).join("")}</div>
      <h3>${x("OMNI NETWORK directory")}</h3>
      <div class="link-grid" id="net-dir"><p class="muted small">${x("Loading the shared directory...")}</p></div>
      <p class="muted small">${x("The omni:// network is live: worlds people publish appear in the shared directory. Yours publish automatically once you create an identity.")}</p>
    </div>`,yp(n,e)}else if(i.type==="app"){window.__omni.openAddress(t),n.innerHTML=`<div class="pad center"><p class="muted">${x("Opening app\u2026")}</p></div>`;return}else if(i.type==="world"){wr(i.world.id);let s=i.world;n.innerHTML=`<div class="pad">
      <div class="wp-head"><span class="wp-icon">${ze(s.kind)}</span>
        <div><h2>${s.name}</h2><p class="mono small">${s.address}</p></div>
        ${s.demo?`<span class="badge demo">${x("DEMO WORLD")}</span>`:`<span class="badge local">${x("LOCAL \u2014 created on this device")}</span>`}
      </div>
      <p>${s.desc?s.desc:x(s.descKey||"A space in OMNIVERSE.")}</p>
      <p class="muted small">${Pd(s.address)} ${x("visits on this device")}</p>
      <div class="wp-stage">
        <div class="wp-scene" data-kind="${s.kind}"></div>
        <p class="muted small">${x("Preview scene. The full 3D version of this world arrives with OMNI WORLD milestones.")}</p>
      </div>
      ${s.demo?`<p class="muted small">${x("Demo world: content is a sample, not a live service.")}</p>`:""}
      <div class="row">
        <button class="cta small" id="wp-open3d">\u{1F30D} ${x("Open in 3D")}</button>
        ${s.demo?"":`<button class="ghost small" id="wp-edit">\u{1F6E0} ${x("Edit in Visual Studio")}</button>`}
      </div>
    </div>`;let r=n.querySelector("#wp-open3d");r&&(r.onclick=()=>{let{openApp:a}=window.__omni.wm;a("world",{params:{world:s.id}})});let o=n.querySelector("#wp-edit");o&&(o.onclick=()=>{let{openApp:a}=window.__omni.wm;a("creator",{params:{edit:s.id}})})}else if(i.type==="user"){let s=i.user;n.innerHTML=`<div class="pad center">
      <div class="id-card">
        <div class="id-avatar">${(s.name||"?")[0].toUpperCase()}</div>
        <h2>${s.name}</h2>
        <p class="mono small">${s.address||t}</p>
        ${(k.get("netkey",null)||{}).handle===s.handle?`<span class="badge net">${x("NETWORK IDENTITY - listed in the OMNI directory")}</span>
          <p class="muted small">${x("Your handle is registered in the early OMNI NETWORK directory. Sign-in across devices comes later.")}</p>`:`<span class="badge local">${x("LOCAL IDENTITY - this device")}</span>
          <p class="muted small">${x("Global identity and presence arrive with OMNI NETWORK.")}</p>`}
        <button class="ghost small" id="wp-id">\u{1FAAA} ${x("Open OMNI ID")}</button>
      </div>
    </div>`,n.querySelector("#wp-id").onclick=()=>window.__omni.wm.openApp("identity")}else if(i.type==="user-missing")return _p(n,t,e);n.querySelectorAll("[data-nav]").forEach(s=>s.onclick=()=>e(s.dataset.nav))}function yp(n,t){let e=n.querySelector("#net-dir");e&&Gi().then(i=>{if(e.isConnected){if(!i){e.innerHTML=`<p class="muted small">${x("The OMNI NETWORK is unreachable right now. Local worlds keep working.")}</p>`;return}if(!i.length){e.innerHTML=`<p class="muted small">${x("No published worlds yet. Create an identity and a space to be the first.")}</p>`;return}e.innerHTML=i.map(s=>`
      <button class="link-card" data-nav="${s.address}">${ze(s.kind)} ${s.name}
      <span class="badge net">${x("NETWORK")}</span>${s.visits?`<span class="np-time">${s.visits} ${x("visits")}</span>`:""}</button>`).join(""),e.querySelectorAll("[data-nav]").forEach(s=>s.onclick=()=>t(s.dataset.nav))}})}function xp(n,t,e){let i=t.slice(13).split("/").filter(Boolean);n.innerHTML=`<div class="pad center"><p class="muted">${x("Searching the OMNI NETWORK...")}</p><p class="mono small">${omniEsc(t)}</p></div>`,Ad(i[0]||"",i[1]||"").then(async s=>{if(!n.isConnected)return;if(!s){n.innerHTML=`<div class="pad center">
        <h2>\u{1F6F0} ${x("Address not found")}</h2>
        <p class="mono">${omniEsc(t)}</p>
        <p class="muted">${x("No world is registered at this address on this device or on the OMNI NETWORK.")}</p>
      </div>`;return}let r=await Cd(t);n.isConnected&&(n.innerHTML=`<div class="pad">
      <div class="wp-head"><span class="wp-icon">${ze(s.kind)}</span>
        <div><h2>${s.name}</h2><p class="mono small">${s.address}</p></div>
        <span class="badge net">${x("NETWORK WORLD")}</span>
      </div>
      <p>${s.desc||x("A space in OMNIVERSE.")}</p>
      <div class="wp-stage">
        <div class="wp-scene" data-kind="${s.kind}"></div>
        <p class="muted small">${x("Preview scene. The full 3D version of this world arrives with OMNI WORLD milestones.")}</p>
      </div>
      <p class="muted small">${x("Published by")} <b>@${s.owner}</b> \xB7 ${r===null?"":r+" "+x("network visits")+" \xB7 "}${x("Read-only in this build: visiting inside shared 3D spaces comes with OMNI WORLD milestones.")}</p>
    </div>`)})}function _p(n,t,e){let i=t.slice(12).split("/").filter(Boolean)[0]||"";n.innerHTML=`<div class="pad center"><p class="muted">${x("Searching the OMNI NETWORK...")}</p><p class="mono small">${omniEsc(t)}</p></div>`,Td(i).then(s=>{if(!n.isConnected)return;if(!s){n.innerHTML=`<div class="pad center">
        <h2>\u{1FAAA} ${x("No identity at this address")}</h2>
        <p class="mono">${omniEsc(t)}</p>
        <p class="muted">${x("This handle is not registered on the OMNI NETWORK yet.")}</p>
        <button class="cta small" id="mk-id">${x("Create your OMNI identity")}</button>
      </div>`;let o=n.querySelector("#mk-id");o&&(o.onclick=()=>window.__omni.wm.openApp("identity"));return}let r=s.identity;n.innerHTML=`<div class="pad center">
      <div class="id-card">
        <div class="id-avatar">${(r.name||"?")[0].toUpperCase()}</div>
        <h2>${r.name}</h2>
        <p class="mono small">${r.address}</p>
        <span class="badge net">${x("NETWORK IDENTITY")}</span>
      </div>
      ${s.worlds&&s.worlds.length?`<h3>${x("Published worlds")}</h3>
      <div class="link-grid">${s.worlds.map(o=>`
        <button class="link-card" data-nav="${o.address}">${ze(o.kind)} ${o.name}</button>`).join("")}</div>`:""}
    </div>`,n.querySelectorAll("[data-nav]").forEach(o=>o.onclick=()=>e(o.dataset.nav))})}ee();ne();var He="/",Yi="omni",In="";function Mp(){return k.get("files",[{id:"root",name:"/",folder:!0,parent:null}])}function Ws(n){k.set("files",n)}function wp(n,t){return n.filter(e=>e.parent===t)}function hh(){return Ma()?`<div class="row f-tabs"><button class="chip ${Yi==="omni"?"cur":""}" data-mode="omni">${x("OMNI files")}</button><button class="chip ${Yi==="device"?"cur":""}" data-mode="device">${x("Device storage")}</button></div>`:""}function Sp(n){return n==null?"":n<1024?n+" B":n<1048576?(n/1024).toFixed(0)+" KB":(n/1048576).toFixed(1)+" MB"}function bp(n,t){let e=Bd(),i=kd(),s=null;i&&(s=zd(In));let r=In||e,o=In?In.split("/").filter(Boolean):[];n.innerHTML=`<div class="files">
    <div class="f-bar">${hh()}</div>
    ${i?`<div class="f-bar"><span class="f-crumbs mono small"></span></div>
      <div class="f-list">${In?'<button class="f-row" id="f-up">\u21A9 ..</button>':""}
        ${s?s.map((d,h)=>`<button class="f-row" data-i="${h}"><span class="f-ico">${d.dir?"\u25B8":"\xB7"}</span><b></b><span class="muted small f-size"></span></button>`).join("")||`<p class="muted pad">${x("Empty folder.")}</p>`:`<p class="muted pad">${x("Could not read this folder.")}</p>`}
      </div>
      <p class="muted small pad">${x("Read-only browser of device storage. Opening, copying and editing files comes in a later build.")}</p>`:`<div class="pad"><h3>${x("Access to all files")}</h3>
      <p class="muted">${x("To browse your phone storage, OMNIVERSE needs the Android All files access permission. You grant it in Android settings, and you can remove it there at any time.")}</p>
      <button class="cta" id="f-grant">${x("Allow access to all files")}</button></div>`}
  </div>`,n.querySelectorAll("[data-mode]").forEach(d=>d.onclick=()=>{Yi=d.dataset.mode,t()});let a=n.querySelector("#f-grant");a&&(a.onclick=()=>Fd());let l=n.querySelector(".f-crumbs");l&&(l.textContent=r),s&&n.querySelectorAll(".f-row[data-i]").forEach(d=>{let h=s[+d.dataset.i];d.querySelector("b").textContent=h.name,d.querySelector(".f-size").textContent=h.dir?"":Sp(h.size),d.onclick=()=>{h.dir&&(In=(In||e).replace(/\/$/,"")+"/"+h.name,t())}});let c=n.querySelector("#f-up");c&&(c.onclick=()=>{let d=In.split("/").filter(Boolean);d.pop();let h="/"+d.join("/");In=h.length<=e.length?"":h,t()})}function uh(n){let t=()=>{if(Yi==="device"&&Ma())return bp(n,t);let i=Mp(),s=wp(i,He),r=He==="/"?["/"]:["/",...He.split("/").filter(Boolean)];n.innerHTML=`
    <div class="files">
      ${hh()}
      <div class="f-bar">
        <span class="f-crumbs">${r.map((a,l)=>`<button class="crumb" data-i="${l}">${a==="/"?"\u{1F3E0} "+x("Home"):a}</button>`).join(" <i>\u203A</i> ")}</span>
        <span class="f-actions">
          <button class="ghost small" id="f-new-folder">\u{1F4C1} ${x("New folder")}</button>
          <button class="ghost small" id="f-new-note">\u{1F4C4} ${x("New note")}</button>
          <label class="ghost small f-import">\u2B06 ${x("Import")}<input type="file" id="f-import" hidden></label>
        </span>
      </div>
      <div class="f-list">
        ${He!=="/"?'<button class="f-row" id="f-up">\u21A9 ..</button>':""}
        ${s.map(a=>`<button class="f-row" data-id="${a.id}">
          <span>${a.folder?"\u{1F4C1}":"\u{1F4C4}"}</span><b>${a.name}</b>
          <span class="muted small">${a.folder?"":(a.content||"").slice(0,40)}</span>
        </button>`).join("")||`<p class="muted pad">${x("Empty folder.")}</p>`}
      </div>
      <p class="muted small pad">${x("Stored locally in this browser. OMNI CLOUD sync is a later milestone.")}</p>
    </div>`,n.querySelectorAll("[data-mode]").forEach(a=>a.onclick=()=>{Yi=a.dataset.mode,t()}),n.querySelectorAll(".crumb").forEach(a=>a.onclick=()=>{let l=+a.dataset.i;He=l===0?"/":"/"+r.slice(1,l+1).join("/"),t()});let o=n.querySelector("#f-up");o&&(o.onclick=()=>{let a=He.split("/").filter(Boolean);a.pop(),He=a.length?"/"+a.join("/"):"/",t()}),n.querySelector("#f-new-folder").onclick=()=>{let a=prompt(x("Folder name"));a&&(i.push({id:"f"+Date.now().toString(36),name:a,folder:!0,parent:He}),Ws(i),t())},n.querySelector("#f-new-note").onclick=()=>{let a=prompt(x("Note name"));a&&(i.push({id:"f"+Date.now().toString(36),name:a.endsWith(".txt")?a:a+".txt",folder:!1,parent:He,content:""}),Ws(i),t())},n.querySelector("#f-import").onchange=a=>{let l=a.target.files[0];if(!l)return;let c=new FileReader;c.onload=()=>{i.push({id:"f"+Date.now().toString(36),name:l.name,folder:!1,parent:He,content:String(c.result).slice(0,2e5)}),Ws(i),t()},c.readAsText(l)},n.querySelectorAll(".f-row[data-id]").forEach(a=>a.onclick=()=>{let l=i.find(c=>c.id===a.dataset.id);l.folder?(He=He==="/"?"/"+l.name:He+"/"+l.name,t()):Ep(l,i,t,n)})};t();let e=()=>{Yi==="device"&&n.isConnected&&t()};return document.addEventListener("visibilitychange",()=>{document.hidden||e()}),window.addEventListener("focus",e),t}function Ep(n,t,e,i){i.innerHTML=`
  <div class="files">
    <div class="f-bar">
      <b>\u{1F4C4} ${n.name}</b>
      <span class="f-actions">
        <button class="ghost small" id="n-save">${x("Save")}</button>
        <button class="ghost small" id="n-dl">${x("Download")}</button>
        <button class="danger small" id="n-del">${x("Delete")}</button>
        <button class="ghost small" id="n-back">${x("Back")}</button>
      </span>
    </div>
    <textarea id="n-text" class="n-text" placeholder="${x("Write here")}">${n.content||""}</textarea>
  </div>`,i.querySelector("#n-back").onclick=e,i.querySelector("#n-save").onclick=()=>{n.content=i.querySelector("#n-text").value,Ws(t),i.querySelector("#n-save").textContent=x("Saved")},i.querySelector("#n-dl").onclick=()=>{let s=new Blob([i.querySelector("#n-text").value],{type:"text/plain"}),r=document.createElement("a");r.href=URL.createObjectURL(s),r.download=n.name,r.click()},i.querySelector("#n-del").onclick=()=>{Ws(t.filter(s=>s.id!==n.id)),e()}}ee();var Nr={time:0,list:null};async function Ap(){if(Date.now()-Nr.time<6e4&&Nr.list)return Nr.list;let n=await Gi();return Nr={time:Date.now(),list:n},n}function fh(n){n.innerHTML=`
  <div class="pad">
    <div class="home-search wide">
      <input id="os-input" placeholder="${x("Search this device and the OMNI NETWORK")}" autocomplete="off">
    </div>
    <div id="os-results"></div>
    <div id="os-net"></div>
    <p class="muted small">${x("Local results come from this device; NETWORK results come from the shared directory.")}</p>
  </div>`;let t=n.querySelector("#os-input"),e=n.querySelector("#os-results"),i=n.querySelector("#os-net"),s=0,r=()=>{let o=t.value.trim().toLowerCase(),a=++s,l=Qe(t.value);e.innerHTML=l.map((c,d)=>`
      <button class="sr block" data-i="${d}"><span>${c.icon}</span><b>${c.title}</b>
      <span class="mono small">${c.address}</span></button>`).join("")||(o?`<p class="muted">${x("No local results.")}</p>`:""),e.querySelectorAll("[data-i]").forEach(c=>c.onclick=()=>Lr(l[+c.dataset.i])),i.innerHTML="",o.length>=2&&Ap().then(c=>{if(a!==s||!c)return;let d=c.filter(h=>h.name.toLowerCase().includes(o)||h.address.includes(o)||(h.desc||"").toLowerCase().includes(o)).slice(0,10);d.length&&(i.innerHTML=`<h3>${x("On the OMNI NETWORK")}</h3>`+d.map(h=>`
          <button class="sr block" data-nav="${h.address}"><span>${ze(h.kind)}</span><b>${h.name}</b>
          <span class="badge net">${x("NETWORK")}</span>
          <span class="mono small">${h.address}</span></button>`).join(""),i.querySelectorAll("[data-nav]").forEach(h=>h.onclick=()=>window.__omni.openAddress(h.dataset.nav)))})};t.oninput=r,t.onkeydown=o=>{o.key==="Enter"&&t.value.trim().startsWith("omni://")&&window.__omni.openAddress(t.value.trim())},setTimeout(()=>t.focus(),50)}ee();var Tc="166";var Tp=0,ph=1,Cp=2;var wu=1,Rp=2,On=3,ai=0,Ue=1,on=2,si=0,ys=1,mh=2,gh=3,vh=4,Ip=5,Ci=100,Pp=101,Lp=102,Np=103,Dp=104,Up=200,Op=201,kp=202,Fp=203,fl=204,pl=205,Bp=206,zp=207,Hp=208,Vp=209,$p=210,Wp=211,Gp=212,qp=213,Xp=214,Yp=0,Kp=1,Zp=2,go=3,Jp=4,jp=5,Qp=6,tm=7,Su=0,em=1,nm=2,ri=0,im=1,sm=2,rm=3,om=4,am=5,lm=6,cm=7;var bu=300,ws=301,Ss=302,ml=303,gl=304,Zo=306,vl=1e3,Ii=1001,yl=1002,Je=1003,dm=1004;var Dr=1005;var an=1006,Oa=1007;var Pi=1008;var zn=1009,Eu=1010,Au=1011,er=1012,Cc=1013,Ni=1014,Fn=1015,dr=1016,Rc=1017,Ic=1018,bs=1020,Tu=35902,Cu=1021,Ru=1022,ln=1023,Iu=1024,Pu=1025,xs=1026,Es=1027,Lu=1028,Pc=1029,Nu=1030,Lc=1031;var Nc=1033,ho=33776,uo=33777,fo=33778,po=33779,xl=35840,_l=35841,Ml=35842,wl=35843,Sl=36196,bl=37492,El=37496,Al=37808,Tl=37809,Cl=37810,Rl=37811,Il=37812,Pl=37813,Ll=37814,Nl=37815,Dl=37816,Ul=37817,Ol=37818,kl=37819,Fl=37820,Bl=37821,mo=36492,zl=36494,Hl=36495,Du=36283,Vl=36284,$l=36285,Wl=36286;var vo=2300,Gl=2301,ka=2302,yh=2400,xh=2401,_h=2402;var hm=3200,um=3201,Uu=0,fm=1,ii="",yn="srgb",di="srgb-linear",Dc="display-p3",Jo="display-p3-linear",yo="linear",ie="srgb",xo="rec709",_o="p3";var Ki=7680;var Mh=519,pm=512,mm=513,gm=514,Ou=515,vm=516,ym=517,xm=518,_m=519,ql=35044;var wh="300 es",Bn=2e3,Mo=2001,li=class{addEventListener(t,e){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[t]===void 0&&(i[t]=[]),i[t].indexOf(e)===-1&&i[t].push(e)}hasEventListener(t,e){if(this._listeners===void 0)return!1;let i=this._listeners;return i[t]!==void 0&&i[t].indexOf(e)!==-1}removeEventListener(t,e){if(this._listeners===void 0)return;let s=this._listeners[t];if(s!==void 0){let r=s.indexOf(e);r!==-1&&s.splice(r,1)}}dispatchEvent(t){if(this._listeners===void 0)return;let i=this._listeners[t.type];if(i!==void 0){t.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,t);t.target=null}}},Ce=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"];var Fa=Math.PI/180,Xl=180/Math.PI;function oi(){let n=Math.random()*4294967295|0,t=Math.random()*4294967295|0,e=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(Ce[n&255]+Ce[n>>8&255]+Ce[n>>16&255]+Ce[n>>24&255]+"-"+Ce[t&255]+Ce[t>>8&255]+"-"+Ce[t>>16&15|64]+Ce[t>>24&255]+"-"+Ce[e&63|128]+Ce[e>>8&255]+"-"+Ce[e>>16&255]+Ce[e>>24&255]+Ce[i&255]+Ce[i>>8&255]+Ce[i>>16&255]+Ce[i>>24&255]).toLowerCase()}function De(n,t,e){return Math.max(t,Math.min(e,n))}function Mm(n,t){return(n%t+t)%t}function Ba(n,t,e){return(1-e)*n+e*t}function _n(n,t){switch(t.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function te(n,t){switch(t.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var Pt=class n{constructor(t=0,e=0){n.prototype.isVector2=!0,this.x=t,this.y=e}get width(){return this.x}set width(t){this.x=t}get height(){return this.y}set height(t){this.y=t}set(t,e){return this.x=t,this.y=e,this}setScalar(t){return this.x=t,this.y=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;default:throw new Error("index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y)}copy(t){return this.x=t.x,this.y=t.y,this}add(t){return this.x+=t.x,this.y+=t.y,this}addScalar(t){return this.x+=t,this.y+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this}subScalar(t){return this.x-=t,this.y-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this}multiply(t){return this.x*=t.x,this.y*=t.y,this}multiplyScalar(t){return this.x*=t,this.y*=t,this}divide(t){return this.x/=t.x,this.y/=t.y,this}divideScalar(t){return this.multiplyScalar(1/t)}applyMatrix3(t){let e=this.x,i=this.y,s=t.elements;return this.x=s[0]*e+s[3]*i+s[6],this.y=s[1]*e+s[4]*i+s[7],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this}clamp(t,e){return this.x=Math.max(t.x,Math.min(e.x,this.x)),this.y=Math.max(t.y,Math.min(e.y,this.y)),this}clampScalar(t,e){return this.x=Math.max(t,Math.min(e,this.x)),this.y=Math.max(t,Math.min(e,this.y)),this}clampLength(t,e){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(t,Math.min(e,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(t){return this.x*t.x+this.y*t.y}cross(t){return this.x*t.y-this.y*t.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let i=this.dot(t)/e;return Math.acos(De(i,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,i=this.y-t.y;return e*e+i*i}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this}lerpVectors(t,e,i){return this.x=t.x+(e.x-t.x)*i,this.y=t.y+(e.y-t.y)*i,this}equals(t){return t.x===this.x&&t.y===this.y}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this}rotateAround(t,e){let i=Math.cos(e),s=Math.sin(e),r=this.x-t.x,o=this.y-t.y;return this.x=r*i-o*s+t.x,this.y=r*s+o*i+t.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},kt=class n{constructor(t,e,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],t!==void 0&&this.set(t,e,i,s,r,o,a,l,c)}set(t,e,i,s,r,o,a,l,c){let d=this.elements;return d[0]=t,d[1]=s,d[2]=a,d[3]=e,d[4]=r,d[5]=l,d[6]=i,d[7]=o,d[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(t){let e=this.elements,i=t.elements;return e[0]=i[0],e[1]=i[1],e[2]=i[2],e[3]=i[3],e[4]=i[4],e[5]=i[5],e[6]=i[6],e[7]=i[7],e[8]=i[8],this}extractBasis(t,e,i){return t.setFromMatrix3Column(this,0),e.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(t){let e=t.elements;return this.set(e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]),this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let i=t.elements,s=e.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],d=i[4],h=i[7],p=i[2],m=i[5],v=i[8],y=s[0],u=s[3],g=s[6],_=s[1],M=s[4],f=s[7],S=s[2],A=s[5],T=s[8];return r[0]=o*y+a*_+l*S,r[3]=o*u+a*M+l*A,r[6]=o*g+a*f+l*T,r[1]=c*y+d*_+h*S,r[4]=c*u+d*M+h*A,r[7]=c*g+d*f+h*T,r[2]=p*y+m*_+v*S,r[5]=p*u+m*M+v*A,r[8]=p*g+m*f+v*T,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[3]*=t,e[6]*=t,e[1]*=t,e[4]*=t,e[7]*=t,e[2]*=t,e[5]*=t,e[8]*=t,this}determinant(){let t=this.elements,e=t[0],i=t[1],s=t[2],r=t[3],o=t[4],a=t[5],l=t[6],c=t[7],d=t[8];return e*o*d-e*a*c-i*r*d+i*a*l+s*r*c-s*o*l}invert(){let t=this.elements,e=t[0],i=t[1],s=t[2],r=t[3],o=t[4],a=t[5],l=t[6],c=t[7],d=t[8],h=d*o-a*c,p=a*l-d*r,m=c*r-o*l,v=e*h+i*p+s*m;if(v===0)return this.set(0,0,0,0,0,0,0,0,0);let y=1/v;return t[0]=h*y,t[1]=(s*c-d*i)*y,t[2]=(a*i-s*o)*y,t[3]=p*y,t[4]=(d*e-s*l)*y,t[5]=(s*r-a*e)*y,t[6]=m*y,t[7]=(i*l-c*e)*y,t[8]=(o*e-i*r)*y,this}transpose(){let t,e=this.elements;return t=e[1],e[1]=e[3],e[3]=t,t=e[2],e[2]=e[6],e[6]=t,t=e[5],e[5]=e[7],e[7]=t,this}getNormalMatrix(t){return this.setFromMatrix4(t).invert().transpose()}transposeIntoArray(t){let e=this.elements;return t[0]=e[0],t[1]=e[3],t[2]=e[6],t[3]=e[1],t[4]=e[4],t[5]=e[7],t[6]=e[2],t[7]=e[5],t[8]=e[8],this}setUvTransform(t,e,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+t,-s*c,s*l,-s*(-c*o+l*a)+a+e,0,0,1),this}scale(t,e){return this.premultiply(za.makeScale(t,e)),this}rotate(t){return this.premultiply(za.makeRotation(-t)),this}translate(t,e){return this.premultiply(za.makeTranslation(t,e)),this}makeTranslation(t,e){return t.isVector2?this.set(1,0,t.x,0,1,t.y,0,0,1):this.set(1,0,t,0,1,e,0,0,1),this}makeRotation(t){let e=Math.cos(t),i=Math.sin(t);return this.set(e,-i,0,i,e,0,0,0,1),this}makeScale(t,e){return this.set(t,0,0,0,e,0,0,0,1),this}equals(t){let e=this.elements,i=t.elements;for(let s=0;s<9;s++)if(e[s]!==i[s])return!1;return!0}fromArray(t,e=0){for(let i=0;i<9;i++)this.elements[i]=t[i+e];return this}toArray(t=[],e=0){let i=this.elements;return t[e]=i[0],t[e+1]=i[1],t[e+2]=i[2],t[e+3]=i[3],t[e+4]=i[4],t[e+5]=i[5],t[e+6]=i[6],t[e+7]=i[7],t[e+8]=i[8],t}clone(){return new this.constructor().fromArray(this.elements)}},za=new kt;function ku(n){for(let t=n.length-1;t>=0;--t)if(n[t]>=65535)return!0;return!1}function wo(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function wm(){let n=wo("canvas");return n.style.display="block",n}var Sh={};function Uc(n){n in Sh||(Sh[n]=!0,console.warn(n))}function Sm(n,t,e){return new Promise(function(i,s){function r(){switch(n.clientWaitSync(t,n.SYNC_FLUSH_COMMANDS_BIT,0)){case n.WAIT_FAILED:s();break;case n.TIMEOUT_EXPIRED:setTimeout(r,e);break;default:i()}}setTimeout(r,e)})}var bh=new kt().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),Eh=new kt().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),Ur={[di]:{transfer:yo,primaries:xo,toReference:n=>n,fromReference:n=>n},[yn]:{transfer:ie,primaries:xo,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[Jo]:{transfer:yo,primaries:_o,toReference:n=>n.applyMatrix3(Eh),fromReference:n=>n.applyMatrix3(bh)},[Dc]:{transfer:ie,primaries:_o,toReference:n=>n.convertSRGBToLinear().applyMatrix3(Eh),fromReference:n=>n.applyMatrix3(bh).convertLinearToSRGB()}},bm=new Set([di,Jo]),Jt={enabled:!0,_workingColorSpace:di,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!bm.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,t,e){if(this.enabled===!1||t===e||!t||!e)return n;let i=Ur[t].toReference,s=Ur[e].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,t){return this.convert(n,this._workingColorSpace,t)},toWorkingColorSpace:function(n,t){return this.convert(n,t,this._workingColorSpace)},getPrimaries:function(n){return Ur[n].primaries},getTransfer:function(n){return n===ii?yo:Ur[n].transfer}};function _s(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function Ha(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var Zi,Yl=class{static getDataURL(t){if(/^data:/i.test(t.src)||typeof HTMLCanvasElement>"u")return t.src;let e;if(t instanceof HTMLCanvasElement)e=t;else{Zi===void 0&&(Zi=wo("canvas")),Zi.width=t.width,Zi.height=t.height;let i=Zi.getContext("2d");t instanceof ImageData?i.putImageData(t,0,0):i.drawImage(t,0,0,t.width,t.height),e=Zi}return e.width>2048||e.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",t),e.toDataURL("image/jpeg",.6)):e.toDataURL("image/png")}static sRGBToLinear(t){if(typeof HTMLImageElement<"u"&&t instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&t instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&t instanceof ImageBitmap){let e=wo("canvas");e.width=t.width,e.height=t.height;let i=e.getContext("2d");i.drawImage(t,0,0,t.width,t.height);let s=i.getImageData(0,0,t.width,t.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=_s(r[o]/255)*255;return i.putImageData(s,0,0),e}else if(t.data){let e=t.data.slice(0);for(let i=0;i<e.length;i++)e instanceof Uint8Array||e instanceof Uint8ClampedArray?e[i]=Math.floor(_s(e[i]/255)*255):e[i]=_s(e[i]);return{data:e,width:t.width,height:t.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),t}},Em=0,So=class{constructor(t=null){this.isSource=!0,Object.defineProperty(this,"id",{value:Em++}),this.uuid=oi(),this.data=t,this.dataReady=!0,this.version=0}set needsUpdate(t){t===!0&&this.version++}toJSON(t){let e=t===void 0||typeof t=="string";if(!e&&t.images[this.uuid]!==void 0)return t.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(Va(s[o].image)):r.push(Va(s[o]))}else r=Va(s);i.url=r}return e||(t.images[this.uuid]=i),i}};function Va(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?Yl.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var Am=0,Ge=class n extends li{constructor(t=n.DEFAULT_IMAGE,e=n.DEFAULT_MAPPING,i=Ii,s=Ii,r=an,o=Pi,a=ln,l=zn,c=n.DEFAULT_ANISOTROPY,d=ii){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Am++}),this.uuid=oi(),this.name="",this.source=new So(t),this.mipmaps=[],this.mapping=e,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new Pt(0,0),this.repeat=new Pt(1,1),this.center=new Pt(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new kt,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=d,this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.pmremVersion=0}get image(){return this.source.data}set image(t=null){this.source.data=t}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(t){return this.name=t.name,this.source=t.source,this.mipmaps=t.mipmaps.slice(0),this.mapping=t.mapping,this.channel=t.channel,this.wrapS=t.wrapS,this.wrapT=t.wrapT,this.magFilter=t.magFilter,this.minFilter=t.minFilter,this.anisotropy=t.anisotropy,this.format=t.format,this.internalFormat=t.internalFormat,this.type=t.type,this.offset.copy(t.offset),this.repeat.copy(t.repeat),this.center.copy(t.center),this.rotation=t.rotation,this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrix.copy(t.matrix),this.generateMipmaps=t.generateMipmaps,this.premultiplyAlpha=t.premultiplyAlpha,this.flipY=t.flipY,this.unpackAlignment=t.unpackAlignment,this.colorSpace=t.colorSpace,this.userData=JSON.parse(JSON.stringify(t.userData)),this.needsUpdate=!0,this}toJSON(t){let e=t===void 0||typeof t=="string";if(!e&&t.textures[this.uuid]!==void 0)return t.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(t).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),e||(t.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(t){if(this.mapping!==bu)return t;if(t.applyMatrix3(this.matrix),t.x<0||t.x>1)switch(this.wrapS){case vl:t.x=t.x-Math.floor(t.x);break;case Ii:t.x=t.x<0?0:1;break;case yl:Math.abs(Math.floor(t.x)%2)===1?t.x=Math.ceil(t.x)-t.x:t.x=t.x-Math.floor(t.x);break}if(t.y<0||t.y>1)switch(this.wrapT){case vl:t.y=t.y-Math.floor(t.y);break;case Ii:t.y=t.y<0?0:1;break;case yl:Math.abs(Math.floor(t.y)%2)===1?t.y=Math.ceil(t.y)-t.y:t.y=t.y-Math.floor(t.y);break}return this.flipY&&(t.y=1-t.y),t}set needsUpdate(t){t===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(t){t===!0&&this.pmremVersion++}};Ge.DEFAULT_IMAGE=null;Ge.DEFAULT_MAPPING=bu;Ge.DEFAULT_ANISOTROPY=1;var _e=class n{constructor(t=0,e=0,i=0,s=1){n.prototype.isVector4=!0,this.x=t,this.y=e,this.z=i,this.w=s}get width(){return this.z}set width(t){this.z=t}get height(){return this.w}set height(t){this.w=t}set(t,e,i,s){return this.x=t,this.y=e,this.z=i,this.w=s,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this.w=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setW(t){return this.w=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;case 3:this.w=e;break;default:throw new Error("index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this.w=t.w!==void 0?t.w:1,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this.w+=t.w,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this.w+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this.w=t.w+e.w,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this.w+=t.w*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this.w-=t.w,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this.w-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this.w=t.w-e.w,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this.w*=t.w,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this.w*=t,this}applyMatrix4(t){let e=this.x,i=this.y,s=this.z,r=this.w,o=t.elements;return this.x=o[0]*e+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*e+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*e+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*e+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(t){return this.multiplyScalar(1/t)}setAxisAngleFromQuaternion(t){this.w=2*Math.acos(t.w);let e=Math.sqrt(1-t.w*t.w);return e<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=t.x/e,this.y=t.y/e,this.z=t.z/e),this}setAxisAngleFromRotationMatrix(t){let e,i,s,r,l=t.elements,c=l[0],d=l[4],h=l[8],p=l[1],m=l[5],v=l[9],y=l[2],u=l[6],g=l[10];if(Math.abs(d-p)<.01&&Math.abs(h-y)<.01&&Math.abs(v-u)<.01){if(Math.abs(d+p)<.1&&Math.abs(h+y)<.1&&Math.abs(v+u)<.1&&Math.abs(c+m+g-3)<.1)return this.set(1,0,0,0),this;e=Math.PI;let M=(c+1)/2,f=(m+1)/2,S=(g+1)/2,A=(d+p)/4,T=(h+y)/4,P=(v+u)/4;return M>f&&M>S?M<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(M),s=A/i,r=T/i):f>S?f<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(f),i=A/s,r=P/s):S<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(S),i=T/r,s=P/r),this.set(i,s,r,e),this}let _=Math.sqrt((u-v)*(u-v)+(h-y)*(h-y)+(p-d)*(p-d));return Math.abs(_)<.001&&(_=1),this.x=(u-v)/_,this.y=(h-y)/_,this.z=(p-d)/_,this.w=Math.acos((c+m+g-1)/2),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this.w=e[15],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this.w=Math.min(this.w,t.w),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this.w=Math.max(this.w,t.w),this}clamp(t,e){return this.x=Math.max(t.x,Math.min(e.x,this.x)),this.y=Math.max(t.y,Math.min(e.y,this.y)),this.z=Math.max(t.z,Math.min(e.z,this.z)),this.w=Math.max(t.w,Math.min(e.w,this.w)),this}clampScalar(t,e){return this.x=Math.max(t,Math.min(e,this.x)),this.y=Math.max(t,Math.min(e,this.y)),this.z=Math.max(t,Math.min(e,this.z)),this.w=Math.max(t,Math.min(e,this.w)),this}clampLength(t,e){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(t,Math.min(e,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z+this.w*t.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this.w+=(t.w-this.w)*e,this}lerpVectors(t,e,i){return this.x=t.x+(e.x-t.x)*i,this.y=t.y+(e.y-t.y)*i,this.z=t.z+(e.z-t.z)*i,this.w=t.w+(e.w-t.w)*i,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z&&t.w===this.w}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this.w=t[e+3],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t[e+3]=this.w,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this.w=t.getW(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},Kl=class extends li{constructor(t=1,e=1,i={}){super(),this.isRenderTarget=!0,this.width=t,this.height=e,this.depth=1,this.scissor=new _e(0,0,t,e),this.scissorTest=!1,this.viewport=new _e(0,0,t,e);let s={width:t,height:e,depth:1};i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:an,depthBuffer:!0,stencilBuffer:!1,resolveDepthBuffer:!0,resolveStencilBuffer:!0,depthTexture:null,samples:0,count:1},i);let r=new Ge(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace);r.flipY=!1,r.generateMipmaps=i.generateMipmaps,r.internalFormat=i.internalFormat,this.textures=[];let o=i.count;for(let a=0;a<o;a++)this.textures[a]=r.clone(),this.textures[a].isRenderTargetTexture=!0;this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.resolveDepthBuffer=i.resolveDepthBuffer,this.resolveStencilBuffer=i.resolveStencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}get texture(){return this.textures[0]}set texture(t){this.textures[0]=t}setSize(t,e,i=1){if(this.width!==t||this.height!==e||this.depth!==i){this.width=t,this.height=e,this.depth=i;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=t,this.textures[s].image.height=e,this.textures[s].image.depth=i;this.dispose()}this.viewport.set(0,0,t,e),this.scissor.set(0,0,t,e)}clone(){return new this.constructor().copy(this)}copy(t){this.width=t.width,this.height=t.height,this.depth=t.depth,this.scissor.copy(t.scissor),this.scissorTest=t.scissorTest,this.viewport.copy(t.viewport),this.textures.length=0;for(let i=0,s=t.textures.length;i<s;i++)this.textures[i]=t.textures[i].clone(),this.textures[i].isRenderTargetTexture=!0;let e=Object.assign({},t.texture.image);return this.texture.source=new So(e),this.depthBuffer=t.depthBuffer,this.stencilBuffer=t.stencilBuffer,this.resolveDepthBuffer=t.resolveDepthBuffer,this.resolveStencilBuffer=t.resolveStencilBuffer,t.depthTexture!==null&&(this.depthTexture=t.depthTexture.clone()),this.samples=t.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},Hn=class extends Kl{constructor(t=1,e=1,i={}){super(t,e,i),this.isWebGLRenderTarget=!0}},bo=class extends Ge{constructor(t=null,e=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:t,width:e,height:i,depth:s},this.magFilter=Je,this.minFilter=Je,this.wrapR=Ii,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}addLayerUpdate(t){this.layerUpdates.add(t)}clearLayerUpdates(){this.layerUpdates.clear()}};var Zl=class extends Ge{constructor(t=null,e=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:t,width:e,height:i,depth:s},this.magFilter=Je,this.minFilter=Je,this.wrapR=Ii,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var ci=class{constructor(t=0,e=0,i=0,s=1){this.isQuaternion=!0,this._x=t,this._y=e,this._z=i,this._w=s}static slerpFlat(t,e,i,s,r,o,a){let l=i[s+0],c=i[s+1],d=i[s+2],h=i[s+3],p=r[o+0],m=r[o+1],v=r[o+2],y=r[o+3];if(a===0){t[e+0]=l,t[e+1]=c,t[e+2]=d,t[e+3]=h;return}if(a===1){t[e+0]=p,t[e+1]=m,t[e+2]=v,t[e+3]=y;return}if(h!==y||l!==p||c!==m||d!==v){let u=1-a,g=l*p+c*m+d*v+h*y,_=g>=0?1:-1,M=1-g*g;if(M>Number.EPSILON){let S=Math.sqrt(M),A=Math.atan2(S,g*_);u=Math.sin(u*A)/S,a=Math.sin(a*A)/S}let f=a*_;if(l=l*u+p*f,c=c*u+m*f,d=d*u+v*f,h=h*u+y*f,u===1-a){let S=1/Math.sqrt(l*l+c*c+d*d+h*h);l*=S,c*=S,d*=S,h*=S}}t[e]=l,t[e+1]=c,t[e+2]=d,t[e+3]=h}static multiplyQuaternionsFlat(t,e,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],d=i[s+3],h=r[o],p=r[o+1],m=r[o+2],v=r[o+3];return t[e]=a*v+d*h+l*m-c*p,t[e+1]=l*v+d*p+c*h-a*m,t[e+2]=c*v+d*m+a*p-l*h,t[e+3]=d*v-a*h-l*p-c*m,t}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get w(){return this._w}set w(t){this._w=t,this._onChangeCallback()}set(t,e,i,s){return this._x=t,this._y=e,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(t){return this._x=t.x,this._y=t.y,this._z=t.z,this._w=t.w,this._onChangeCallback(),this}setFromEuler(t,e=!0){let i=t._x,s=t._y,r=t._z,o=t._order,a=Math.cos,l=Math.sin,c=a(i/2),d=a(s/2),h=a(r/2),p=l(i/2),m=l(s/2),v=l(r/2);switch(o){case"XYZ":this._x=p*d*h+c*m*v,this._y=c*m*h-p*d*v,this._z=c*d*v+p*m*h,this._w=c*d*h-p*m*v;break;case"YXZ":this._x=p*d*h+c*m*v,this._y=c*m*h-p*d*v,this._z=c*d*v-p*m*h,this._w=c*d*h+p*m*v;break;case"ZXY":this._x=p*d*h-c*m*v,this._y=c*m*h+p*d*v,this._z=c*d*v+p*m*h,this._w=c*d*h-p*m*v;break;case"ZYX":this._x=p*d*h-c*m*v,this._y=c*m*h+p*d*v,this._z=c*d*v-p*m*h,this._w=c*d*h+p*m*v;break;case"YZX":this._x=p*d*h+c*m*v,this._y=c*m*h+p*d*v,this._z=c*d*v-p*m*h,this._w=c*d*h-p*m*v;break;case"XZY":this._x=p*d*h-c*m*v,this._y=c*m*h-p*d*v,this._z=c*d*v+p*m*h,this._w=c*d*h+p*m*v;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return e===!0&&this._onChangeCallback(),this}setFromAxisAngle(t,e){let i=e/2,s=Math.sin(i);return this._x=t.x*s,this._y=t.y*s,this._z=t.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(t){let e=t.elements,i=e[0],s=e[4],r=e[8],o=e[1],a=e[5],l=e[9],c=e[2],d=e[6],h=e[10],p=i+a+h;if(p>0){let m=.5/Math.sqrt(p+1);this._w=.25/m,this._x=(d-l)*m,this._y=(r-c)*m,this._z=(o-s)*m}else if(i>a&&i>h){let m=2*Math.sqrt(1+i-a-h);this._w=(d-l)/m,this._x=.25*m,this._y=(s+o)/m,this._z=(r+c)/m}else if(a>h){let m=2*Math.sqrt(1+a-i-h);this._w=(r-c)/m,this._x=(s+o)/m,this._y=.25*m,this._z=(l+d)/m}else{let m=2*Math.sqrt(1+h-i-a);this._w=(o-s)/m,this._x=(r+c)/m,this._y=(l+d)/m,this._z=.25*m}return this._onChangeCallback(),this}setFromUnitVectors(t,e){let i=t.dot(e)+1;return i<Number.EPSILON?(i=0,Math.abs(t.x)>Math.abs(t.z)?(this._x=-t.y,this._y=t.x,this._z=0,this._w=i):(this._x=0,this._y=-t.z,this._z=t.y,this._w=i)):(this._x=t.y*e.z-t.z*e.y,this._y=t.z*e.x-t.x*e.z,this._z=t.x*e.y-t.y*e.x,this._w=i),this.normalize()}angleTo(t){return 2*Math.acos(Math.abs(De(this.dot(t),-1,1)))}rotateTowards(t,e){let i=this.angleTo(t);if(i===0)return this;let s=Math.min(1,e/i);return this.slerp(t,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(t){return this._x*t._x+this._y*t._y+this._z*t._z+this._w*t._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let t=this.length();return t===0?(this._x=0,this._y=0,this._z=0,this._w=1):(t=1/t,this._x=this._x*t,this._y=this._y*t,this._z=this._z*t,this._w=this._w*t),this._onChangeCallback(),this}multiply(t){return this.multiplyQuaternions(this,t)}premultiply(t){return this.multiplyQuaternions(t,this)}multiplyQuaternions(t,e){let i=t._x,s=t._y,r=t._z,o=t._w,a=e._x,l=e._y,c=e._z,d=e._w;return this._x=i*d+o*a+s*c-r*l,this._y=s*d+o*l+r*a-i*c,this._z=r*d+o*c+i*l-s*a,this._w=o*d-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(t,e){if(e===0)return this;if(e===1)return this.copy(t);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*t._w+i*t._x+s*t._y+r*t._z;if(a<0?(this._w=-t._w,this._x=-t._x,this._y=-t._y,this._z=-t._z,a=-a):this.copy(t),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let m=1-e;return this._w=m*o+e*this._w,this._x=m*i+e*this._x,this._y=m*s+e*this._y,this._z=m*r+e*this._z,this.normalize(),this}let c=Math.sqrt(l),d=Math.atan2(c,a),h=Math.sin((1-e)*d)/c,p=Math.sin(e*d)/c;return this._w=o*h+this._w*p,this._x=i*h+this._x*p,this._y=s*h+this._y*p,this._z=r*h+this._z*p,this._onChangeCallback(),this}slerpQuaternions(t,e,i){return this.copy(t).slerp(e,i)}random(){let t=2*Math.PI*Math.random(),e=2*Math.PI*Math.random(),i=Math.random(),s=Math.sqrt(1-i),r=Math.sqrt(i);return this.set(s*Math.sin(t),s*Math.cos(t),r*Math.sin(e),r*Math.cos(e))}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._w===this._w}fromArray(t,e=0){return this._x=t[e],this._y=t[e+1],this._z=t[e+2],this._w=t[e+3],this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._w,t}fromBufferAttribute(t,e){return this._x=t.getX(e),this._y=t.getY(e),this._z=t.getZ(e),this._w=t.getW(e),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},B=class n{constructor(t=0,e=0,i=0){n.prototype.isVector3=!0,this.x=t,this.y=e,this.z=i}set(t,e,i){return i===void 0&&(i=this.z),this.x=t,this.y=e,this.z=i,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;default:throw new Error("index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this}multiplyVectors(t,e){return this.x=t.x*e.x,this.y=t.y*e.y,this.z=t.z*e.z,this}applyEuler(t){return this.applyQuaternion(Ah.setFromEuler(t))}applyAxisAngle(t,e){return this.applyQuaternion(Ah.setFromAxisAngle(t,e))}applyMatrix3(t){let e=this.x,i=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[3]*i+r[6]*s,this.y=r[1]*e+r[4]*i+r[7]*s,this.z=r[2]*e+r[5]*i+r[8]*s,this}applyNormalMatrix(t){return this.applyMatrix3(t).normalize()}applyMatrix4(t){let e=this.x,i=this.y,s=this.z,r=t.elements,o=1/(r[3]*e+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*e+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*e+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*e+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(t){let e=this.x,i=this.y,s=this.z,r=t.x,o=t.y,a=t.z,l=t.w,c=2*(o*s-a*i),d=2*(a*e-r*s),h=2*(r*i-o*e);return this.x=e+l*c+o*h-a*d,this.y=i+l*d+a*c-r*h,this.z=s+l*h+r*d-o*c,this}project(t){return this.applyMatrix4(t.matrixWorldInverse).applyMatrix4(t.projectionMatrix)}unproject(t){return this.applyMatrix4(t.projectionMatrixInverse).applyMatrix4(t.matrixWorld)}transformDirection(t){let e=this.x,i=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[4]*i+r[8]*s,this.y=r[1]*e+r[5]*i+r[9]*s,this.z=r[2]*e+r[6]*i+r[10]*s,this.normalize()}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this}divideScalar(t){return this.multiplyScalar(1/t)}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this}clamp(t,e){return this.x=Math.max(t.x,Math.min(e.x,this.x)),this.y=Math.max(t.y,Math.min(e.y,this.y)),this.z=Math.max(t.z,Math.min(e.z,this.z)),this}clampScalar(t,e){return this.x=Math.max(t,Math.min(e,this.x)),this.y=Math.max(t,Math.min(e,this.y)),this.z=Math.max(t,Math.min(e,this.z)),this}clampLength(t,e){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(t,Math.min(e,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this}lerpVectors(t,e,i){return this.x=t.x+(e.x-t.x)*i,this.y=t.y+(e.y-t.y)*i,this.z=t.z+(e.z-t.z)*i,this}cross(t){return this.crossVectors(this,t)}crossVectors(t,e){let i=t.x,s=t.y,r=t.z,o=e.x,a=e.y,l=e.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(t){let e=t.lengthSq();if(e===0)return this.set(0,0,0);let i=t.dot(this)/e;return this.copy(t).multiplyScalar(i)}projectOnPlane(t){return $a.copy(this).projectOnVector(t),this.sub($a)}reflect(t){return this.sub($a.copy(t).multiplyScalar(2*this.dot(t)))}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let i=this.dot(t)/e;return Math.acos(De(i,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,i=this.y-t.y,s=this.z-t.z;return e*e+i*i+s*s}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)+Math.abs(this.z-t.z)}setFromSpherical(t){return this.setFromSphericalCoords(t.radius,t.phi,t.theta)}setFromSphericalCoords(t,e,i){let s=Math.sin(e)*t;return this.x=s*Math.sin(i),this.y=Math.cos(e)*t,this.z=s*Math.cos(i),this}setFromCylindrical(t){return this.setFromCylindricalCoords(t.radius,t.theta,t.y)}setFromCylindricalCoords(t,e,i){return this.x=t*Math.sin(e),this.y=i,this.z=t*Math.cos(e),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this}setFromMatrixScale(t){let e=this.setFromMatrixColumn(t,0).length(),i=this.setFromMatrixColumn(t,1).length(),s=this.setFromMatrixColumn(t,2).length();return this.x=e,this.y=i,this.z=s,this}setFromMatrixColumn(t,e){return this.fromArray(t.elements,e*4)}setFromMatrix3Column(t,e){return this.fromArray(t.elements,e*3)}setFromEuler(t){return this.x=t._x,this.y=t._y,this.z=t._z,this}setFromColor(t){return this.x=t.r,this.y=t.g,this.z=t.b,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let t=Math.random()*Math.PI*2,e=Math.random()*2-1,i=Math.sqrt(1-e*e);return this.x=i*Math.cos(t),this.y=e,this.z=i*Math.sin(t),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},$a=new B,Ah=new ci,Di=class{constructor(t=new B(1/0,1/0,1/0),e=new B(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=t,this.max=e}set(t,e){return this.min.copy(t),this.max.copy(e),this}setFromArray(t){this.makeEmpty();for(let e=0,i=t.length;e<i;e+=3)this.expandByPoint(nn.fromArray(t,e));return this}setFromBufferAttribute(t){this.makeEmpty();for(let e=0,i=t.count;e<i;e++)this.expandByPoint(nn.fromBufferAttribute(t,e));return this}setFromPoints(t){this.makeEmpty();for(let e=0,i=t.length;e<i;e++)this.expandByPoint(t[e]);return this}setFromCenterAndSize(t,e){let i=nn.copy(e).multiplyScalar(.5);return this.min.copy(t).sub(i),this.max.copy(t).add(i),this}setFromObject(t,e=!1){return this.makeEmpty(),this.expandByObject(t,e)}clone(){return new this.constructor().copy(this)}copy(t){return this.min.copy(t.min),this.max.copy(t.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(t){return this.isEmpty()?t.set(0,0,0):t.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(t){return this.isEmpty()?t.set(0,0,0):t.subVectors(this.max,this.min)}expandByPoint(t){return this.min.min(t),this.max.max(t),this}expandByVector(t){return this.min.sub(t),this.max.add(t),this}expandByScalar(t){return this.min.addScalar(-t),this.max.addScalar(t),this}expandByObject(t,e=!1){t.updateWorldMatrix(!1,!1);let i=t.geometry;if(i!==void 0){let r=i.getAttribute("position");if(e===!0&&r!==void 0&&t.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)t.isMesh===!0?t.getVertexPosition(o,nn):nn.fromBufferAttribute(r,o),nn.applyMatrix4(t.matrixWorld),this.expandByPoint(nn);else t.boundingBox!==void 0?(t.boundingBox===null&&t.computeBoundingBox(),Or.copy(t.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),Or.copy(i.boundingBox)),Or.applyMatrix4(t.matrixWorld),this.union(Or)}let s=t.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],e);return this}containsPoint(t){return!(t.x<this.min.x||t.x>this.max.x||t.y<this.min.y||t.y>this.max.y||t.z<this.min.z||t.z>this.max.z)}containsBox(t){return this.min.x<=t.min.x&&t.max.x<=this.max.x&&this.min.y<=t.min.y&&t.max.y<=this.max.y&&this.min.z<=t.min.z&&t.max.z<=this.max.z}getParameter(t,e){return e.set((t.x-this.min.x)/(this.max.x-this.min.x),(t.y-this.min.y)/(this.max.y-this.min.y),(t.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(t){return!(t.max.x<this.min.x||t.min.x>this.max.x||t.max.y<this.min.y||t.min.y>this.max.y||t.max.z<this.min.z||t.min.z>this.max.z)}intersectsSphere(t){return this.clampPoint(t.center,nn),nn.distanceToSquared(t.center)<=t.radius*t.radius}intersectsPlane(t){let e,i;return t.normal.x>0?(e=t.normal.x*this.min.x,i=t.normal.x*this.max.x):(e=t.normal.x*this.max.x,i=t.normal.x*this.min.x),t.normal.y>0?(e+=t.normal.y*this.min.y,i+=t.normal.y*this.max.y):(e+=t.normal.y*this.max.y,i+=t.normal.y*this.min.y),t.normal.z>0?(e+=t.normal.z*this.min.z,i+=t.normal.z*this.max.z):(e+=t.normal.z*this.max.z,i+=t.normal.z*this.min.z),e<=-t.constant&&i>=-t.constant}intersectsTriangle(t){if(this.isEmpty())return!1;this.getCenter(Gs),kr.subVectors(this.max,Gs),Ji.subVectors(t.a,Gs),ji.subVectors(t.b,Gs),Qi.subVectors(t.c,Gs),Jn.subVectors(ji,Ji),jn.subVectors(Qi,ji),Mi.subVectors(Ji,Qi);let e=[0,-Jn.z,Jn.y,0,-jn.z,jn.y,0,-Mi.z,Mi.y,Jn.z,0,-Jn.x,jn.z,0,-jn.x,Mi.z,0,-Mi.x,-Jn.y,Jn.x,0,-jn.y,jn.x,0,-Mi.y,Mi.x,0];return!Wa(e,Ji,ji,Qi,kr)||(e=[1,0,0,0,1,0,0,0,1],!Wa(e,Ji,ji,Qi,kr))?!1:(Fr.crossVectors(Jn,jn),e=[Fr.x,Fr.y,Fr.z],Wa(e,Ji,ji,Qi,kr))}clampPoint(t,e){return e.copy(t).clamp(this.min,this.max)}distanceToPoint(t){return this.clampPoint(t,nn).distanceTo(t)}getBoundingSphere(t){return this.isEmpty()?t.makeEmpty():(this.getCenter(t.center),t.radius=this.getSize(nn).length()*.5),t}intersect(t){return this.min.max(t.min),this.max.min(t.max),this.isEmpty()&&this.makeEmpty(),this}union(t){return this.min.min(t.min),this.max.max(t.max),this}applyMatrix4(t){return this.isEmpty()?this:(Pn[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(t),Pn[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(t),Pn[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(t),Pn[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(t),Pn[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(t),Pn[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(t),Pn[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(t),Pn[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(t),this.setFromPoints(Pn),this)}translate(t){return this.min.add(t),this.max.add(t),this}equals(t){return t.min.equals(this.min)&&t.max.equals(this.max)}},Pn=[new B,new B,new B,new B,new B,new B,new B,new B],nn=new B,Or=new Di,Ji=new B,ji=new B,Qi=new B,Jn=new B,jn=new B,Mi=new B,Gs=new B,kr=new B,Fr=new B,wi=new B;function Wa(n,t,e,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){wi.fromArray(n,r);let a=s.x*Math.abs(wi.x)+s.y*Math.abs(wi.y)+s.z*Math.abs(wi.z),l=t.dot(wi),c=e.dot(wi),d=i.dot(wi);if(Math.max(-Math.max(l,c,d),Math.min(l,c,d))>a)return!1}return!0}var Tm=new Di,qs=new B,Ga=new B,Ui=class{constructor(t=new B,e=-1){this.isSphere=!0,this.center=t,this.radius=e}set(t,e){return this.center.copy(t),this.radius=e,this}setFromPoints(t,e){let i=this.center;e!==void 0?i.copy(e):Tm.setFromPoints(t).getCenter(i);let s=0;for(let r=0,o=t.length;r<o;r++)s=Math.max(s,i.distanceToSquared(t[r]));return this.radius=Math.sqrt(s),this}copy(t){return this.center.copy(t.center),this.radius=t.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(t){return t.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(t){return t.distanceTo(this.center)-this.radius}intersectsSphere(t){let e=this.radius+t.radius;return t.center.distanceToSquared(this.center)<=e*e}intersectsBox(t){return t.intersectsSphere(this)}intersectsPlane(t){return Math.abs(t.distanceToPoint(this.center))<=this.radius}clampPoint(t,e){let i=this.center.distanceToSquared(t);return e.copy(t),i>this.radius*this.radius&&(e.sub(this.center).normalize(),e.multiplyScalar(this.radius).add(this.center)),e}getBoundingBox(t){return this.isEmpty()?(t.makeEmpty(),t):(t.set(this.center,this.center),t.expandByScalar(this.radius),t)}applyMatrix4(t){return this.center.applyMatrix4(t),this.radius=this.radius*t.getMaxScaleOnAxis(),this}translate(t){return this.center.add(t),this}expandByPoint(t){if(this.isEmpty())return this.center.copy(t),this.radius=0,this;qs.subVectors(t,this.center);let e=qs.lengthSq();if(e>this.radius*this.radius){let i=Math.sqrt(e),s=(i-this.radius)*.5;this.center.addScaledVector(qs,s/i),this.radius+=s}return this}union(t){return t.isEmpty()?this:this.isEmpty()?(this.copy(t),this):(this.center.equals(t.center)===!0?this.radius=Math.max(this.radius,t.radius):(Ga.subVectors(t.center,this.center).setLength(t.radius),this.expandByPoint(qs.copy(t.center).add(Ga)),this.expandByPoint(qs.copy(t.center).sub(Ga))),this)}equals(t){return t.center.equals(this.center)&&t.radius===this.radius}clone(){return new this.constructor().copy(this)}},Ln=new B,qa=new B,Br=new B,Qn=new B,Xa=new B,zr=new B,Ya=new B,nr=class{constructor(t=new B,e=new B(0,0,-1)){this.origin=t,this.direction=e}set(t,e){return this.origin.copy(t),this.direction.copy(e),this}copy(t){return this.origin.copy(t.origin),this.direction.copy(t.direction),this}at(t,e){return e.copy(this.origin).addScaledVector(this.direction,t)}lookAt(t){return this.direction.copy(t).sub(this.origin).normalize(),this}recast(t){return this.origin.copy(this.at(t,Ln)),this}closestPointToPoint(t,e){e.subVectors(t,this.origin);let i=e.dot(this.direction);return i<0?e.copy(this.origin):e.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(t){return Math.sqrt(this.distanceSqToPoint(t))}distanceSqToPoint(t){let e=Ln.subVectors(t,this.origin).dot(this.direction);return e<0?this.origin.distanceToSquared(t):(Ln.copy(this.origin).addScaledVector(this.direction,e),Ln.distanceToSquared(t))}distanceSqToSegment(t,e,i,s){qa.copy(t).add(e).multiplyScalar(.5),Br.copy(e).sub(t).normalize(),Qn.copy(this.origin).sub(qa);let r=t.distanceTo(e)*.5,o=-this.direction.dot(Br),a=Qn.dot(this.direction),l=-Qn.dot(Br),c=Qn.lengthSq(),d=Math.abs(1-o*o),h,p,m,v;if(d>0)if(h=o*l-a,p=o*a-l,v=r*d,h>=0)if(p>=-v)if(p<=v){let y=1/d;h*=y,p*=y,m=h*(h+o*p+2*a)+p*(o*h+p+2*l)+c}else p=r,h=Math.max(0,-(o*p+a)),m=-h*h+p*(p+2*l)+c;else p=-r,h=Math.max(0,-(o*p+a)),m=-h*h+p*(p+2*l)+c;else p<=-v?(h=Math.max(0,-(-o*r+a)),p=h>0?-r:Math.min(Math.max(-r,-l),r),m=-h*h+p*(p+2*l)+c):p<=v?(h=0,p=Math.min(Math.max(-r,-l),r),m=p*(p+2*l)+c):(h=Math.max(0,-(o*r+a)),p=h>0?r:Math.min(Math.max(-r,-l),r),m=-h*h+p*(p+2*l)+c);else p=o>0?-r:r,h=Math.max(0,-(o*p+a)),m=-h*h+p*(p+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,h),s&&s.copy(qa).addScaledVector(Br,p),m}intersectSphere(t,e){Ln.subVectors(t.center,this.origin);let i=Ln.dot(this.direction),s=Ln.dot(Ln)-i*i,r=t.radius*t.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,e):this.at(a,e)}intersectsSphere(t){return this.distanceSqToPoint(t.center)<=t.radius*t.radius}distanceToPlane(t){let e=t.normal.dot(this.direction);if(e===0)return t.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(t.normal)+t.constant)/e;return i>=0?i:null}intersectPlane(t,e){let i=this.distanceToPlane(t);return i===null?null:this.at(i,e)}intersectsPlane(t){let e=t.distanceToPoint(this.origin);return e===0||t.normal.dot(this.direction)*e<0}intersectBox(t,e){let i,s,r,o,a,l,c=1/this.direction.x,d=1/this.direction.y,h=1/this.direction.z,p=this.origin;return c>=0?(i=(t.min.x-p.x)*c,s=(t.max.x-p.x)*c):(i=(t.max.x-p.x)*c,s=(t.min.x-p.x)*c),d>=0?(r=(t.min.y-p.y)*d,o=(t.max.y-p.y)*d):(r=(t.max.y-p.y)*d,o=(t.min.y-p.y)*d),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),h>=0?(a=(t.min.z-p.z)*h,l=(t.max.z-p.z)*h):(a=(t.max.z-p.z)*h,l=(t.min.z-p.z)*h),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,e)}intersectsBox(t){return this.intersectBox(t,Ln)!==null}intersectTriangle(t,e,i,s,r){Xa.subVectors(e,t),zr.subVectors(i,t),Ya.crossVectors(Xa,zr);let o=this.direction.dot(Ya),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Qn.subVectors(this.origin,t);let l=a*this.direction.dot(zr.crossVectors(Qn,zr));if(l<0)return null;let c=a*this.direction.dot(Xa.cross(Qn));if(c<0||l+c>o)return null;let d=-a*Qn.dot(Ya);return d<0?null:this.at(d/o,r)}applyMatrix4(t){return this.origin.applyMatrix4(t),this.direction.transformDirection(t),this}equals(t){return t.origin.equals(this.origin)&&t.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},ae=class n{constructor(t,e,i,s,r,o,a,l,c,d,h,p,m,v,y,u){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],t!==void 0&&this.set(t,e,i,s,r,o,a,l,c,d,h,p,m,v,y,u)}set(t,e,i,s,r,o,a,l,c,d,h,p,m,v,y,u){let g=this.elements;return g[0]=t,g[4]=e,g[8]=i,g[12]=s,g[1]=r,g[5]=o,g[9]=a,g[13]=l,g[2]=c,g[6]=d,g[10]=h,g[14]=p,g[3]=m,g[7]=v,g[11]=y,g[15]=u,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(t){let e=this.elements,i=t.elements;return e[0]=i[0],e[1]=i[1],e[2]=i[2],e[3]=i[3],e[4]=i[4],e[5]=i[5],e[6]=i[6],e[7]=i[7],e[8]=i[8],e[9]=i[9],e[10]=i[10],e[11]=i[11],e[12]=i[12],e[13]=i[13],e[14]=i[14],e[15]=i[15],this}copyPosition(t){let e=this.elements,i=t.elements;return e[12]=i[12],e[13]=i[13],e[14]=i[14],this}setFromMatrix3(t){let e=t.elements;return this.set(e[0],e[3],e[6],0,e[1],e[4],e[7],0,e[2],e[5],e[8],0,0,0,0,1),this}extractBasis(t,e,i){return t.setFromMatrixColumn(this,0),e.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(t,e,i){return this.set(t.x,e.x,i.x,0,t.y,e.y,i.y,0,t.z,e.z,i.z,0,0,0,0,1),this}extractRotation(t){let e=this.elements,i=t.elements,s=1/ts.setFromMatrixColumn(t,0).length(),r=1/ts.setFromMatrixColumn(t,1).length(),o=1/ts.setFromMatrixColumn(t,2).length();return e[0]=i[0]*s,e[1]=i[1]*s,e[2]=i[2]*s,e[3]=0,e[4]=i[4]*r,e[5]=i[5]*r,e[6]=i[6]*r,e[7]=0,e[8]=i[8]*o,e[9]=i[9]*o,e[10]=i[10]*o,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromEuler(t){let e=this.elements,i=t.x,s=t.y,r=t.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),d=Math.cos(r),h=Math.sin(r);if(t.order==="XYZ"){let p=o*d,m=o*h,v=a*d,y=a*h;e[0]=l*d,e[4]=-l*h,e[8]=c,e[1]=m+v*c,e[5]=p-y*c,e[9]=-a*l,e[2]=y-p*c,e[6]=v+m*c,e[10]=o*l}else if(t.order==="YXZ"){let p=l*d,m=l*h,v=c*d,y=c*h;e[0]=p+y*a,e[4]=v*a-m,e[8]=o*c,e[1]=o*h,e[5]=o*d,e[9]=-a,e[2]=m*a-v,e[6]=y+p*a,e[10]=o*l}else if(t.order==="ZXY"){let p=l*d,m=l*h,v=c*d,y=c*h;e[0]=p-y*a,e[4]=-o*h,e[8]=v+m*a,e[1]=m+v*a,e[5]=o*d,e[9]=y-p*a,e[2]=-o*c,e[6]=a,e[10]=o*l}else if(t.order==="ZYX"){let p=o*d,m=o*h,v=a*d,y=a*h;e[0]=l*d,e[4]=v*c-m,e[8]=p*c+y,e[1]=l*h,e[5]=y*c+p,e[9]=m*c-v,e[2]=-c,e[6]=a*l,e[10]=o*l}else if(t.order==="YZX"){let p=o*l,m=o*c,v=a*l,y=a*c;e[0]=l*d,e[4]=y-p*h,e[8]=v*h+m,e[1]=h,e[5]=o*d,e[9]=-a*d,e[2]=-c*d,e[6]=m*h+v,e[10]=p-y*h}else if(t.order==="XZY"){let p=o*l,m=o*c,v=a*l,y=a*c;e[0]=l*d,e[4]=-h,e[8]=c*d,e[1]=p*h+y,e[5]=o*d,e[9]=m*h-v,e[2]=v*h-m,e[6]=a*d,e[10]=y*h+p}return e[3]=0,e[7]=0,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromQuaternion(t){return this.compose(Cm,t,Rm)}lookAt(t,e,i){let s=this.elements;return Ve.subVectors(t,e),Ve.lengthSq()===0&&(Ve.z=1),Ve.normalize(),ti.crossVectors(i,Ve),ti.lengthSq()===0&&(Math.abs(i.z)===1?Ve.x+=1e-4:Ve.z+=1e-4,Ve.normalize(),ti.crossVectors(i,Ve)),ti.normalize(),Hr.crossVectors(Ve,ti),s[0]=ti.x,s[4]=Hr.x,s[8]=Ve.x,s[1]=ti.y,s[5]=Hr.y,s[9]=Ve.y,s[2]=ti.z,s[6]=Hr.z,s[10]=Ve.z,this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let i=t.elements,s=e.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],d=i[1],h=i[5],p=i[9],m=i[13],v=i[2],y=i[6],u=i[10],g=i[14],_=i[3],M=i[7],f=i[11],S=i[15],A=s[0],T=s[4],P=s[8],b=s[12],w=s[1],R=s[5],D=s[9],N=s[13],H=s[2],G=s[6],V=s[10],Y=s[14],U=s[3],j=s[7],nt=s[11],ht=s[15];return r[0]=o*A+a*w+l*H+c*U,r[4]=o*T+a*R+l*G+c*j,r[8]=o*P+a*D+l*V+c*nt,r[12]=o*b+a*N+l*Y+c*ht,r[1]=d*A+h*w+p*H+m*U,r[5]=d*T+h*R+p*G+m*j,r[9]=d*P+h*D+p*V+m*nt,r[13]=d*b+h*N+p*Y+m*ht,r[2]=v*A+y*w+u*H+g*U,r[6]=v*T+y*R+u*G+g*j,r[10]=v*P+y*D+u*V+g*nt,r[14]=v*b+y*N+u*Y+g*ht,r[3]=_*A+M*w+f*H+S*U,r[7]=_*T+M*R+f*G+S*j,r[11]=_*P+M*D+f*V+S*nt,r[15]=_*b+M*N+f*Y+S*ht,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[4]*=t,e[8]*=t,e[12]*=t,e[1]*=t,e[5]*=t,e[9]*=t,e[13]*=t,e[2]*=t,e[6]*=t,e[10]*=t,e[14]*=t,e[3]*=t,e[7]*=t,e[11]*=t,e[15]*=t,this}determinant(){let t=this.elements,e=t[0],i=t[4],s=t[8],r=t[12],o=t[1],a=t[5],l=t[9],c=t[13],d=t[2],h=t[6],p=t[10],m=t[14],v=t[3],y=t[7],u=t[11],g=t[15];return v*(+r*l*h-s*c*h-r*a*p+i*c*p+s*a*m-i*l*m)+y*(+e*l*m-e*c*p+r*o*p-s*o*m+s*c*d-r*l*d)+u*(+e*c*h-e*a*m-r*o*h+i*o*m+r*a*d-i*c*d)+g*(-s*a*d-e*l*h+e*a*p+s*o*h-i*o*p+i*l*d)}transpose(){let t=this.elements,e;return e=t[1],t[1]=t[4],t[4]=e,e=t[2],t[2]=t[8],t[8]=e,e=t[6],t[6]=t[9],t[9]=e,e=t[3],t[3]=t[12],t[12]=e,e=t[7],t[7]=t[13],t[13]=e,e=t[11],t[11]=t[14],t[14]=e,this}setPosition(t,e,i){let s=this.elements;return t.isVector3?(s[12]=t.x,s[13]=t.y,s[14]=t.z):(s[12]=t,s[13]=e,s[14]=i),this}invert(){let t=this.elements,e=t[0],i=t[1],s=t[2],r=t[3],o=t[4],a=t[5],l=t[6],c=t[7],d=t[8],h=t[9],p=t[10],m=t[11],v=t[12],y=t[13],u=t[14],g=t[15],_=h*u*c-y*p*c+y*l*m-a*u*m-h*l*g+a*p*g,M=v*p*c-d*u*c-v*l*m+o*u*m+d*l*g-o*p*g,f=d*y*c-v*h*c+v*a*m-o*y*m-d*a*g+o*h*g,S=v*h*l-d*y*l-v*a*p+o*y*p+d*a*u-o*h*u,A=e*_+i*M+s*f+r*S;if(A===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let T=1/A;return t[0]=_*T,t[1]=(y*p*r-h*u*r-y*s*m+i*u*m+h*s*g-i*p*g)*T,t[2]=(a*u*r-y*l*r+y*s*c-i*u*c-a*s*g+i*l*g)*T,t[3]=(h*l*r-a*p*r-h*s*c+i*p*c+a*s*m-i*l*m)*T,t[4]=M*T,t[5]=(d*u*r-v*p*r+v*s*m-e*u*m-d*s*g+e*p*g)*T,t[6]=(v*l*r-o*u*r-v*s*c+e*u*c+o*s*g-e*l*g)*T,t[7]=(o*p*r-d*l*r+d*s*c-e*p*c-o*s*m+e*l*m)*T,t[8]=f*T,t[9]=(v*h*r-d*y*r-v*i*m+e*y*m+d*i*g-e*h*g)*T,t[10]=(o*y*r-v*a*r+v*i*c-e*y*c-o*i*g+e*a*g)*T,t[11]=(d*a*r-o*h*r-d*i*c+e*h*c+o*i*m-e*a*m)*T,t[12]=S*T,t[13]=(d*y*s-v*h*s+v*i*p-e*y*p-d*i*u+e*h*u)*T,t[14]=(v*a*s-o*y*s-v*i*l+e*y*l+o*i*u-e*a*u)*T,t[15]=(o*h*s-d*a*s+d*i*l-e*h*l-o*i*p+e*a*p)*T,this}scale(t){let e=this.elements,i=t.x,s=t.y,r=t.z;return e[0]*=i,e[4]*=s,e[8]*=r,e[1]*=i,e[5]*=s,e[9]*=r,e[2]*=i,e[6]*=s,e[10]*=r,e[3]*=i,e[7]*=s,e[11]*=r,this}getMaxScaleOnAxis(){let t=this.elements,e=t[0]*t[0]+t[1]*t[1]+t[2]*t[2],i=t[4]*t[4]+t[5]*t[5]+t[6]*t[6],s=t[8]*t[8]+t[9]*t[9]+t[10]*t[10];return Math.sqrt(Math.max(e,i,s))}makeTranslation(t,e,i){return t.isVector3?this.set(1,0,0,t.x,0,1,0,t.y,0,0,1,t.z,0,0,0,1):this.set(1,0,0,t,0,1,0,e,0,0,1,i,0,0,0,1),this}makeRotationX(t){let e=Math.cos(t),i=Math.sin(t);return this.set(1,0,0,0,0,e,-i,0,0,i,e,0,0,0,0,1),this}makeRotationY(t){let e=Math.cos(t),i=Math.sin(t);return this.set(e,0,i,0,0,1,0,0,-i,0,e,0,0,0,0,1),this}makeRotationZ(t){let e=Math.cos(t),i=Math.sin(t);return this.set(e,-i,0,0,i,e,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(t,e){let i=Math.cos(e),s=Math.sin(e),r=1-i,o=t.x,a=t.y,l=t.z,c=r*o,d=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,d*a+i,d*l-s*o,0,c*l-s*a,d*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(t,e,i){return this.set(t,0,0,0,0,e,0,0,0,0,i,0,0,0,0,1),this}makeShear(t,e,i,s,r,o){return this.set(1,i,r,0,t,1,o,0,e,s,1,0,0,0,0,1),this}compose(t,e,i){let s=this.elements,r=e._x,o=e._y,a=e._z,l=e._w,c=r+r,d=o+o,h=a+a,p=r*c,m=r*d,v=r*h,y=o*d,u=o*h,g=a*h,_=l*c,M=l*d,f=l*h,S=i.x,A=i.y,T=i.z;return s[0]=(1-(y+g))*S,s[1]=(m+f)*S,s[2]=(v-M)*S,s[3]=0,s[4]=(m-f)*A,s[5]=(1-(p+g))*A,s[6]=(u+_)*A,s[7]=0,s[8]=(v+M)*T,s[9]=(u-_)*T,s[10]=(1-(p+y))*T,s[11]=0,s[12]=t.x,s[13]=t.y,s[14]=t.z,s[15]=1,this}decompose(t,e,i){let s=this.elements,r=ts.set(s[0],s[1],s[2]).length(),o=ts.set(s[4],s[5],s[6]).length(),a=ts.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),t.x=s[12],t.y=s[13],t.z=s[14],sn.copy(this);let c=1/r,d=1/o,h=1/a;return sn.elements[0]*=c,sn.elements[1]*=c,sn.elements[2]*=c,sn.elements[4]*=d,sn.elements[5]*=d,sn.elements[6]*=d,sn.elements[8]*=h,sn.elements[9]*=h,sn.elements[10]*=h,e.setFromRotationMatrix(sn),i.x=r,i.y=o,i.z=a,this}makePerspective(t,e,i,s,r,o,a=Bn){let l=this.elements,c=2*r/(e-t),d=2*r/(i-s),h=(e+t)/(e-t),p=(i+s)/(i-s),m,v;if(a===Bn)m=-(o+r)/(o-r),v=-2*o*r/(o-r);else if(a===Mo)m=-o/(o-r),v=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=h,l[12]=0,l[1]=0,l[5]=d,l[9]=p,l[13]=0,l[2]=0,l[6]=0,l[10]=m,l[14]=v,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(t,e,i,s,r,o,a=Bn){let l=this.elements,c=1/(e-t),d=1/(i-s),h=1/(o-r),p=(e+t)*c,m=(i+s)*d,v,y;if(a===Bn)v=(o+r)*h,y=-2*h;else if(a===Mo)v=r*h,y=-1*h;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-p,l[1]=0,l[5]=2*d,l[9]=0,l[13]=-m,l[2]=0,l[6]=0,l[10]=y,l[14]=-v,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(t){let e=this.elements,i=t.elements;for(let s=0;s<16;s++)if(e[s]!==i[s])return!1;return!0}fromArray(t,e=0){for(let i=0;i<16;i++)this.elements[i]=t[i+e];return this}toArray(t=[],e=0){let i=this.elements;return t[e]=i[0],t[e+1]=i[1],t[e+2]=i[2],t[e+3]=i[3],t[e+4]=i[4],t[e+5]=i[5],t[e+6]=i[6],t[e+7]=i[7],t[e+8]=i[8],t[e+9]=i[9],t[e+10]=i[10],t[e+11]=i[11],t[e+12]=i[12],t[e+13]=i[13],t[e+14]=i[14],t[e+15]=i[15],t}},ts=new B,sn=new ae,Cm=new B(0,0,0),Rm=new B(1,1,1),ti=new B,Hr=new B,Ve=new B,Th=new ae,Ch=new ci,Mn=class n{constructor(t=0,e=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=t,this._y=e,this._z=i,this._order=s}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get order(){return this._order}set order(t){this._order=t,this._onChangeCallback()}set(t,e,i,s=this._order){return this._x=t,this._y=e,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(t){return this._x=t._x,this._y=t._y,this._z=t._z,this._order=t._order,this._onChangeCallback(),this}setFromRotationMatrix(t,e=this._order,i=!0){let s=t.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],d=s[9],h=s[2],p=s[6],m=s[10];switch(e){case"XYZ":this._y=Math.asin(De(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-d,m),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(p,c),this._z=0);break;case"YXZ":this._x=Math.asin(-De(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(a,m),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-h,r),this._z=0);break;case"ZXY":this._x=Math.asin(De(p,-1,1)),Math.abs(p)<.9999999?(this._y=Math.atan2(-h,m),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-De(h,-1,1)),Math.abs(h)<.9999999?(this._x=Math.atan2(p,m),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(De(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-d,c),this._y=Math.atan2(-h,r)):(this._x=0,this._y=Math.atan2(a,m));break;case"XZY":this._z=Math.asin(-De(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(p,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-d,m),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+e)}return this._order=e,i===!0&&this._onChangeCallback(),this}setFromQuaternion(t,e,i){return Th.makeRotationFromQuaternion(t),this.setFromRotationMatrix(Th,e,i)}setFromVector3(t,e=this._order){return this.set(t.x,t.y,t.z,e)}reorder(t){return Ch.setFromEuler(this),this.setFromQuaternion(Ch,t)}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._order===this._order}fromArray(t){return this._x=t[0],this._y=t[1],this._z=t[2],t[3]!==void 0&&(this._order=t[3]),this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._order,t}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Mn.DEFAULT_ORDER="XYZ";var Eo=class{constructor(){this.mask=1}set(t){this.mask=(1<<t|0)>>>0}enable(t){this.mask|=1<<t|0}enableAll(){this.mask=-1}toggle(t){this.mask^=1<<t|0}disable(t){this.mask&=~(1<<t|0)}disableAll(){this.mask=0}test(t){return(this.mask&t.mask)!==0}isEnabled(t){return(this.mask&(1<<t|0))!==0}},Im=0,Rh=new B,es=new ci,Nn=new ae,Vr=new B,Xs=new B,Pm=new B,Lm=new ci,Ih=new B(1,0,0),Ph=new B(0,1,0),Lh=new B(0,0,1),Nh={type:"added"},Nm={type:"removed"},ns={type:"childadded",child:null},Ka={type:"childremoved",child:null},be=class n extends li{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Im++}),this.uuid=oi(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let t=new B,e=new Mn,i=new ci,s=new B(1,1,1);function r(){i.setFromEuler(e,!1)}function o(){e.setFromQuaternion(i,void 0,!1)}e._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:t},rotation:{configurable:!0,enumerable:!0,value:e},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new ae},normalMatrix:{value:new kt}}),this.matrix=new ae,this.matrixWorld=new ae,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Eo,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(t){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(t),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(t){return this.quaternion.premultiply(t),this}setRotationFromAxisAngle(t,e){this.quaternion.setFromAxisAngle(t,e)}setRotationFromEuler(t){this.quaternion.setFromEuler(t,!0)}setRotationFromMatrix(t){this.quaternion.setFromRotationMatrix(t)}setRotationFromQuaternion(t){this.quaternion.copy(t)}rotateOnAxis(t,e){return es.setFromAxisAngle(t,e),this.quaternion.multiply(es),this}rotateOnWorldAxis(t,e){return es.setFromAxisAngle(t,e),this.quaternion.premultiply(es),this}rotateX(t){return this.rotateOnAxis(Ih,t)}rotateY(t){return this.rotateOnAxis(Ph,t)}rotateZ(t){return this.rotateOnAxis(Lh,t)}translateOnAxis(t,e){return Rh.copy(t).applyQuaternion(this.quaternion),this.position.add(Rh.multiplyScalar(e)),this}translateX(t){return this.translateOnAxis(Ih,t)}translateY(t){return this.translateOnAxis(Ph,t)}translateZ(t){return this.translateOnAxis(Lh,t)}localToWorld(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(this.matrixWorld)}worldToLocal(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(Nn.copy(this.matrixWorld).invert())}lookAt(t,e,i){t.isVector3?Vr.copy(t):Vr.set(t,e,i);let s=this.parent;this.updateWorldMatrix(!0,!1),Xs.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Nn.lookAt(Xs,Vr,this.up):Nn.lookAt(Vr,Xs,this.up),this.quaternion.setFromRotationMatrix(Nn),s&&(Nn.extractRotation(s.matrixWorld),es.setFromRotationMatrix(Nn),this.quaternion.premultiply(es.invert()))}add(t){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.add(arguments[e]);return this}return t===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",t),this):(t&&t.isObject3D?(t.removeFromParent(),t.parent=this,this.children.push(t),t.dispatchEvent(Nh),ns.child=t,this.dispatchEvent(ns),ns.child=null):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",t),this)}remove(t){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let e=this.children.indexOf(t);return e!==-1&&(t.parent=null,this.children.splice(e,1),t.dispatchEvent(Nm),Ka.child=t,this.dispatchEvent(Ka),Ka.child=null),this}removeFromParent(){let t=this.parent;return t!==null&&t.remove(this),this}clear(){return this.remove(...this.children)}attach(t){return this.updateWorldMatrix(!0,!1),Nn.copy(this.matrixWorld).invert(),t.parent!==null&&(t.parent.updateWorldMatrix(!0,!1),Nn.multiply(t.parent.matrixWorld)),t.applyMatrix4(Nn),t.removeFromParent(),t.parent=this,this.children.push(t),t.updateWorldMatrix(!1,!0),t.dispatchEvent(Nh),ns.child=t,this.dispatchEvent(ns),ns.child=null,this}getObjectById(t){return this.getObjectByProperty("id",t)}getObjectByName(t){return this.getObjectByProperty("name",t)}getObjectByProperty(t,e){if(this[t]===e)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(t,e);if(o!==void 0)return o}}getObjectsByProperty(t,e,i=[]){this[t]===e&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(t,e,i);return i}getWorldPosition(t){return this.updateWorldMatrix(!0,!1),t.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Xs,t,Pm),t}getWorldScale(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Xs,Lm,t),t}getWorldDirection(t){this.updateWorldMatrix(!0,!1);let e=this.matrixWorld.elements;return t.set(e[8],e[9],e[10]).normalize()}raycast(){}traverse(t){t(this);let e=this.children;for(let i=0,s=e.length;i<s;i++)e[i].traverse(t)}traverseVisible(t){if(this.visible===!1)return;t(this);let e=this.children;for(let i=0,s=e.length;i<s;i++)e[i].traverseVisible(t)}traverseAncestors(t){let e=this.parent;e!==null&&(t(e),e.traverseAncestors(t))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(t){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||t)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,t=!0);let e=this.children;for(let i=0,s=e.length;i<s;i++)e[i].updateMatrixWorld(t)}updateWorldMatrix(t,e){let i=this.parent;if(t===!0&&i!==null&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),e===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].updateWorldMatrix(!1,!0)}}toJSON(t){let e=t===void 0||typeof t=="string",i={};e&&(t={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(t),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(t)),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(t)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(t).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(t).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(t.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,d=l.length;c<d;c++){let h=l[c];r(t.shapes,h)}else r(t.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(t.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(t.materials,this.material[l]));s.material=a}else s.material=r(t.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(t).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(t.animations,l))}}if(e){let a=o(t.geometries),l=o(t.materials),c=o(t.textures),d=o(t.images),h=o(t.shapes),p=o(t.skeletons),m=o(t.animations),v=o(t.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),d.length>0&&(i.images=d),h.length>0&&(i.shapes=h),p.length>0&&(i.skeletons=p),m.length>0&&(i.animations=m),v.length>0&&(i.nodes=v)}return i.object=s,i;function o(a){let l=[];for(let c in a){let d=a[c];delete d.metadata,l.push(d)}return l}}clone(t){return new this.constructor().copy(this,t)}copy(t,e=!0){if(this.name=t.name,this.up.copy(t.up),this.position.copy(t.position),this.rotation.order=t.rotation.order,this.quaternion.copy(t.quaternion),this.scale.copy(t.scale),this.matrix.copy(t.matrix),this.matrixWorld.copy(t.matrixWorld),this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrixWorldAutoUpdate=t.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=t.matrixWorldNeedsUpdate,this.layers.mask=t.layers.mask,this.visible=t.visible,this.castShadow=t.castShadow,this.receiveShadow=t.receiveShadow,this.frustumCulled=t.frustumCulled,this.renderOrder=t.renderOrder,this.animations=t.animations.slice(),this.userData=JSON.parse(JSON.stringify(t.userData)),e===!0)for(let i=0;i<t.children.length;i++){let s=t.children[i];this.add(s.clone())}return this}};be.DEFAULT_UP=new B(0,1,0);be.DEFAULT_MATRIX_AUTO_UPDATE=!0;be.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var rn=new B,Dn=new B,Za=new B,Un=new B,is=new B,ss=new B,Dh=new B,Ja=new B,ja=new B,Qa=new B,Li=class n{constructor(t=new B,e=new B,i=new B){this.a=t,this.b=e,this.c=i}static getNormal(t,e,i,s){s.subVectors(i,e),rn.subVectors(t,e),s.cross(rn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(t,e,i,s,r){rn.subVectors(s,e),Dn.subVectors(i,e),Za.subVectors(t,e);let o=rn.dot(rn),a=rn.dot(Dn),l=rn.dot(Za),c=Dn.dot(Dn),d=Dn.dot(Za),h=o*c-a*a;if(h===0)return r.set(0,0,0),null;let p=1/h,m=(c*l-a*d)*p,v=(o*d-a*l)*p;return r.set(1-m-v,v,m)}static containsPoint(t,e,i,s){return this.getBarycoord(t,e,i,s,Un)===null?!1:Un.x>=0&&Un.y>=0&&Un.x+Un.y<=1}static getInterpolation(t,e,i,s,r,o,a,l){return this.getBarycoord(t,e,i,s,Un)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,Un.x),l.addScaledVector(o,Un.y),l.addScaledVector(a,Un.z),l)}static isFrontFacing(t,e,i,s){return rn.subVectors(i,e),Dn.subVectors(t,e),rn.cross(Dn).dot(s)<0}set(t,e,i){return this.a.copy(t),this.b.copy(e),this.c.copy(i),this}setFromPointsAndIndices(t,e,i,s){return this.a.copy(t[e]),this.b.copy(t[i]),this.c.copy(t[s]),this}setFromAttributeAndIndices(t,e,i,s){return this.a.fromBufferAttribute(t,e),this.b.fromBufferAttribute(t,i),this.c.fromBufferAttribute(t,s),this}clone(){return new this.constructor().copy(this)}copy(t){return this.a.copy(t.a),this.b.copy(t.b),this.c.copy(t.c),this}getArea(){return rn.subVectors(this.c,this.b),Dn.subVectors(this.a,this.b),rn.cross(Dn).length()*.5}getMidpoint(t){return t.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(t){return n.getNormal(this.a,this.b,this.c,t)}getPlane(t){return t.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(t,e){return n.getBarycoord(t,this.a,this.b,this.c,e)}getInterpolation(t,e,i,s,r){return n.getInterpolation(t,this.a,this.b,this.c,e,i,s,r)}containsPoint(t){return n.containsPoint(t,this.a,this.b,this.c)}isFrontFacing(t){return n.isFrontFacing(this.a,this.b,this.c,t)}intersectsBox(t){return t.intersectsTriangle(this)}closestPointToPoint(t,e){let i=this.a,s=this.b,r=this.c,o,a;is.subVectors(s,i),ss.subVectors(r,i),Ja.subVectors(t,i);let l=is.dot(Ja),c=ss.dot(Ja);if(l<=0&&c<=0)return e.copy(i);ja.subVectors(t,s);let d=is.dot(ja),h=ss.dot(ja);if(d>=0&&h<=d)return e.copy(s);let p=l*h-d*c;if(p<=0&&l>=0&&d<=0)return o=l/(l-d),e.copy(i).addScaledVector(is,o);Qa.subVectors(t,r);let m=is.dot(Qa),v=ss.dot(Qa);if(v>=0&&m<=v)return e.copy(r);let y=m*c-l*v;if(y<=0&&c>=0&&v<=0)return a=c/(c-v),e.copy(i).addScaledVector(ss,a);let u=d*v-m*h;if(u<=0&&h-d>=0&&m-v>=0)return Dh.subVectors(r,s),a=(h-d)/(h-d+(m-v)),e.copy(s).addScaledVector(Dh,a);let g=1/(u+y+p);return o=y*g,a=p*g,e.copy(i).addScaledVector(is,o).addScaledVector(ss,a)}equals(t){return t.a.equals(this.a)&&t.b.equals(this.b)&&t.c.equals(this.c)}},Fu={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},ei={h:0,s:0,l:0},$r={h:0,s:0,l:0};function tl(n,t,e){return e<0&&(e+=1),e>1&&(e-=1),e<1/6?n+(t-n)*6*e:e<1/2?t:e<2/3?n+(t-n)*6*(2/3-e):n}var It=class{constructor(t,e,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(t,e,i)}set(t,e,i){if(e===void 0&&i===void 0){let s=t;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(t,e,i);return this}setScalar(t){return this.r=t,this.g=t,this.b=t,this}setHex(t,e=yn){return t=Math.floor(t),this.r=(t>>16&255)/255,this.g=(t>>8&255)/255,this.b=(t&255)/255,Jt.toWorkingColorSpace(this,e),this}setRGB(t,e,i,s=Jt.workingColorSpace){return this.r=t,this.g=e,this.b=i,Jt.toWorkingColorSpace(this,s),this}setHSL(t,e,i,s=Jt.workingColorSpace){if(t=Mm(t,1),e=De(e,0,1),i=De(i,0,1),e===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+e):i+e-i*e,o=2*i-r;this.r=tl(o,r,t+1/3),this.g=tl(o,r,t),this.b=tl(o,r,t-1/3)}return Jt.toWorkingColorSpace(this,s),this}setStyle(t,e=yn){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+t+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(t)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,e);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,e);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,e);break;default:console.warn("THREE.Color: Unknown color model "+t)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(t)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,e);if(o===6)return this.setHex(parseInt(r,16),e);console.warn("THREE.Color: Invalid hex color "+t)}else if(t&&t.length>0)return this.setColorName(t,e);return this}setColorName(t,e=yn){let i=Fu[t.toLowerCase()];return i!==void 0?this.setHex(i,e):console.warn("THREE.Color: Unknown color "+t),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(t){return this.r=t.r,this.g=t.g,this.b=t.b,this}copySRGBToLinear(t){return this.r=_s(t.r),this.g=_s(t.g),this.b=_s(t.b),this}copyLinearToSRGB(t){return this.r=Ha(t.r),this.g=Ha(t.g),this.b=Ha(t.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(t=yn){return Jt.fromWorkingColorSpace(Re.copy(this),t),Math.round(De(Re.r*255,0,255))*65536+Math.round(De(Re.g*255,0,255))*256+Math.round(De(Re.b*255,0,255))}getHexString(t=yn){return("000000"+this.getHex(t).toString(16)).slice(-6)}getHSL(t,e=Jt.workingColorSpace){Jt.fromWorkingColorSpace(Re.copy(this),e);let i=Re.r,s=Re.g,r=Re.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,d=(a+o)/2;if(a===o)l=0,c=0;else{let h=o-a;switch(c=d<=.5?h/(o+a):h/(2-o-a),o){case i:l=(s-r)/h+(s<r?6:0);break;case s:l=(r-i)/h+2;break;case r:l=(i-s)/h+4;break}l/=6}return t.h=l,t.s=c,t.l=d,t}getRGB(t,e=Jt.workingColorSpace){return Jt.fromWorkingColorSpace(Re.copy(this),e),t.r=Re.r,t.g=Re.g,t.b=Re.b,t}getStyle(t=yn){Jt.fromWorkingColorSpace(Re.copy(this),t);let e=Re.r,i=Re.g,s=Re.b;return t!==yn?`color(${t} ${e.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(e*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(t,e,i){return this.getHSL(ei),this.setHSL(ei.h+t,ei.s+e,ei.l+i)}add(t){return this.r+=t.r,this.g+=t.g,this.b+=t.b,this}addColors(t,e){return this.r=t.r+e.r,this.g=t.g+e.g,this.b=t.b+e.b,this}addScalar(t){return this.r+=t,this.g+=t,this.b+=t,this}sub(t){return this.r=Math.max(0,this.r-t.r),this.g=Math.max(0,this.g-t.g),this.b=Math.max(0,this.b-t.b),this}multiply(t){return this.r*=t.r,this.g*=t.g,this.b*=t.b,this}multiplyScalar(t){return this.r*=t,this.g*=t,this.b*=t,this}lerp(t,e){return this.r+=(t.r-this.r)*e,this.g+=(t.g-this.g)*e,this.b+=(t.b-this.b)*e,this}lerpColors(t,e,i){return this.r=t.r+(e.r-t.r)*i,this.g=t.g+(e.g-t.g)*i,this.b=t.b+(e.b-t.b)*i,this}lerpHSL(t,e){this.getHSL(ei),t.getHSL($r);let i=Ba(ei.h,$r.h,e),s=Ba(ei.s,$r.s,e),r=Ba(ei.l,$r.l,e);return this.setHSL(i,s,r),this}setFromVector3(t){return this.r=t.x,this.g=t.y,this.b=t.z,this}applyMatrix3(t){let e=this.r,i=this.g,s=this.b,r=t.elements;return this.r=r[0]*e+r[3]*i+r[6]*s,this.g=r[1]*e+r[4]*i+r[7]*s,this.b=r[2]*e+r[5]*i+r[8]*s,this}equals(t){return t.r===this.r&&t.g===this.g&&t.b===this.b}fromArray(t,e=0){return this.r=t[e],this.g=t[e+1],this.b=t[e+2],this}toArray(t=[],e=0){return t[e]=this.r,t[e+1]=this.g,t[e+2]=this.b,t}fromBufferAttribute(t,e){return this.r=t.getX(e),this.g=t.getY(e),this.b=t.getZ(e),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Re=new It;It.NAMES=Fu;var Dm=0,wn=class extends li{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:Dm++}),this.uuid=oi(),this.name="",this.type="Material",this.blending=ys,this.side=ai,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=fl,this.blendDst=pl,this.blendEquation=Ci,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new It(0,0,0),this.blendAlpha=0,this.depthFunc=go,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Mh,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=Ki,this.stencilZFail=Ki,this.stencilZPass=Ki,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(t){this._alphaTest>0!=t>0&&this.version++,this._alphaTest=t}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(t){if(t!==void 0)for(let e in t){let i=t[e];if(i===void 0){console.warn(`THREE.Material: parameter '${e}' has value of undefined.`);continue}let s=this[e];if(s===void 0){console.warn(`THREE.Material: '${e}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[e]=i}}toJSON(t){let e=t===void 0||typeof t=="string";e&&(t={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(t).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(t).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(t).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.dispersion!==void 0&&(i.dispersion=this.dispersion),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(t).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(t).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(t).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(t).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(t).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(t).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(t).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(t).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(t).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(t).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(t).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(t).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(t).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(t).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(t).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(t).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(t).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(t).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapRotation!==void 0&&(i.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(t).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(t).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(t).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==ys&&(i.blending=this.blending),this.side!==ai&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==fl&&(i.blendSrc=this.blendSrc),this.blendDst!==pl&&(i.blendDst=this.blendDst),this.blendEquation!==Ci&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==go&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Mh&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==Ki&&(i.stencilFail=this.stencilFail),this.stencilZFail!==Ki&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==Ki&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(e){let r=s(t.textures),o=s(t.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(t){this.name=t.name,this.blending=t.blending,this.side=t.side,this.vertexColors=t.vertexColors,this.opacity=t.opacity,this.transparent=t.transparent,this.blendSrc=t.blendSrc,this.blendDst=t.blendDst,this.blendEquation=t.blendEquation,this.blendSrcAlpha=t.blendSrcAlpha,this.blendDstAlpha=t.blendDstAlpha,this.blendEquationAlpha=t.blendEquationAlpha,this.blendColor.copy(t.blendColor),this.blendAlpha=t.blendAlpha,this.depthFunc=t.depthFunc,this.depthTest=t.depthTest,this.depthWrite=t.depthWrite,this.stencilWriteMask=t.stencilWriteMask,this.stencilFunc=t.stencilFunc,this.stencilRef=t.stencilRef,this.stencilFuncMask=t.stencilFuncMask,this.stencilFail=t.stencilFail,this.stencilZFail=t.stencilZFail,this.stencilZPass=t.stencilZPass,this.stencilWrite=t.stencilWrite;let e=t.clippingPlanes,i=null;if(e!==null){let s=e.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=e[r].clone()}return this.clippingPlanes=i,this.clipIntersection=t.clipIntersection,this.clipShadows=t.clipShadows,this.shadowSide=t.shadowSide,this.colorWrite=t.colorWrite,this.precision=t.precision,this.polygonOffset=t.polygonOffset,this.polygonOffsetFactor=t.polygonOffsetFactor,this.polygonOffsetUnits=t.polygonOffsetUnits,this.dithering=t.dithering,this.alphaTest=t.alphaTest,this.alphaHash=t.alphaHash,this.alphaToCoverage=t.alphaToCoverage,this.premultipliedAlpha=t.premultipliedAlpha,this.forceSinglePass=t.forceSinglePass,this.visible=t.visible,this.toneMapped=t.toneMapped,this.userData=JSON.parse(JSON.stringify(t.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(t){t===!0&&this.version++}onBuild(){console.warn("Material: onBuild() has been removed.")}onBeforeRender(){console.warn("Material: onBeforeRender() has been removed.")}},Ao=class extends wn{constructor(t){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new It(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Mn,this.combine=Su,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.specularMap=t.specularMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.combine=t.combine,this.reflectivity=t.reflectivity,this.refractionRatio=t.refractionRatio,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.fog=t.fog,this}};var ye=new B,Wr=new Pt,We=class{constructor(t,e,i=!1){if(Array.isArray(t))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=t,this.itemSize=e,this.count=t!==void 0?t.length/e:0,this.normalized=i,this.usage=ql,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=Fn,this.version=0}onUploadCallback(){}set needsUpdate(t){t===!0&&this.version++}get updateRange(){return Uc("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.name=t.name,this.array=new t.array.constructor(t.array),this.itemSize=t.itemSize,this.count=t.count,this.normalized=t.normalized,this.usage=t.usage,this.gpuType=t.gpuType,this}copyAt(t,e,i){t*=this.itemSize,i*=e.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[t+s]=e.array[i+s];return this}copyArray(t){return this.array.set(t),this}applyMatrix3(t){if(this.itemSize===2)for(let e=0,i=this.count;e<i;e++)Wr.fromBufferAttribute(this,e),Wr.applyMatrix3(t),this.setXY(e,Wr.x,Wr.y);else if(this.itemSize===3)for(let e=0,i=this.count;e<i;e++)ye.fromBufferAttribute(this,e),ye.applyMatrix3(t),this.setXYZ(e,ye.x,ye.y,ye.z);return this}applyMatrix4(t){for(let e=0,i=this.count;e<i;e++)ye.fromBufferAttribute(this,e),ye.applyMatrix4(t),this.setXYZ(e,ye.x,ye.y,ye.z);return this}applyNormalMatrix(t){for(let e=0,i=this.count;e<i;e++)ye.fromBufferAttribute(this,e),ye.applyNormalMatrix(t),this.setXYZ(e,ye.x,ye.y,ye.z);return this}transformDirection(t){for(let e=0,i=this.count;e<i;e++)ye.fromBufferAttribute(this,e),ye.transformDirection(t),this.setXYZ(e,ye.x,ye.y,ye.z);return this}set(t,e=0){return this.array.set(t,e),this}getComponent(t,e){let i=this.array[t*this.itemSize+e];return this.normalized&&(i=_n(i,this.array)),i}setComponent(t,e,i){return this.normalized&&(i=te(i,this.array)),this.array[t*this.itemSize+e]=i,this}getX(t){let e=this.array[t*this.itemSize];return this.normalized&&(e=_n(e,this.array)),e}setX(t,e){return this.normalized&&(e=te(e,this.array)),this.array[t*this.itemSize]=e,this}getY(t){let e=this.array[t*this.itemSize+1];return this.normalized&&(e=_n(e,this.array)),e}setY(t,e){return this.normalized&&(e=te(e,this.array)),this.array[t*this.itemSize+1]=e,this}getZ(t){let e=this.array[t*this.itemSize+2];return this.normalized&&(e=_n(e,this.array)),e}setZ(t,e){return this.normalized&&(e=te(e,this.array)),this.array[t*this.itemSize+2]=e,this}getW(t){let e=this.array[t*this.itemSize+3];return this.normalized&&(e=_n(e,this.array)),e}setW(t,e){return this.normalized&&(e=te(e,this.array)),this.array[t*this.itemSize+3]=e,this}setXY(t,e,i){return t*=this.itemSize,this.normalized&&(e=te(e,this.array),i=te(i,this.array)),this.array[t+0]=e,this.array[t+1]=i,this}setXYZ(t,e,i,s){return t*=this.itemSize,this.normalized&&(e=te(e,this.array),i=te(i,this.array),s=te(s,this.array)),this.array[t+0]=e,this.array[t+1]=i,this.array[t+2]=s,this}setXYZW(t,e,i,s,r){return t*=this.itemSize,this.normalized&&(e=te(e,this.array),i=te(i,this.array),s=te(s,this.array),r=te(r,this.array)),this.array[t+0]=e,this.array[t+1]=i,this.array[t+2]=s,this.array[t+3]=r,this}onUpload(t){return this.onUploadCallback=t,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let t={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(t.name=this.name),this.usage!==ql&&(t.usage=this.usage),t}};var To=class extends We{constructor(t,e,i){super(new Uint16Array(t),e,i)}};var Co=class extends We{constructor(t,e,i){super(new Uint32Array(t),e,i)}};var Yt=class extends We{constructor(t,e,i){super(new Float32Array(t),e,i)}},Um=0,Ze=new ae,el=new be,rs=new B,$e=new Di,Ys=new Di,Se=new B,Ee=class n extends li{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:Um++}),this.uuid=oi(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(t){return Array.isArray(t)?this.index=new(ku(t)?Co:To)(t,1):this.index=t,this}getAttribute(t){return this.attributes[t]}setAttribute(t,e){return this.attributes[t]=e,this}deleteAttribute(t){return delete this.attributes[t],this}hasAttribute(t){return this.attributes[t]!==void 0}addGroup(t,e,i=0){this.groups.push({start:t,count:e,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(t,e){this.drawRange.start=t,this.drawRange.count=e}applyMatrix4(t){let e=this.attributes.position;e!==void 0&&(e.applyMatrix4(t),e.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new kt().getNormalMatrix(t);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(t),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(t){return Ze.makeRotationFromQuaternion(t),this.applyMatrix4(Ze),this}rotateX(t){return Ze.makeRotationX(t),this.applyMatrix4(Ze),this}rotateY(t){return Ze.makeRotationY(t),this.applyMatrix4(Ze),this}rotateZ(t){return Ze.makeRotationZ(t),this.applyMatrix4(Ze),this}translate(t,e,i){return Ze.makeTranslation(t,e,i),this.applyMatrix4(Ze),this}scale(t,e,i){return Ze.makeScale(t,e,i),this.applyMatrix4(Ze),this}lookAt(t){return el.lookAt(t),el.updateMatrix(),this.applyMatrix4(el.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(rs).negate(),this.translate(rs.x,rs.y,rs.z),this}setFromPoints(t){let e=[];for(let i=0,s=t.length;i<s;i++){let r=t[i];e.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new Yt(e,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Di);let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new B(-1/0,-1/0,-1/0),new B(1/0,1/0,1/0));return}if(t!==void 0){if(this.boundingBox.setFromBufferAttribute(t),e)for(let i=0,s=e.length;i<s;i++){let r=e[i];$e.setFromBufferAttribute(r),this.morphTargetsRelative?(Se.addVectors(this.boundingBox.min,$e.min),this.boundingBox.expandByPoint(Se),Se.addVectors(this.boundingBox.max,$e.max),this.boundingBox.expandByPoint(Se)):(this.boundingBox.expandByPoint($e.min),this.boundingBox.expandByPoint($e.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Ui);let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new B,1/0);return}if(t){let i=this.boundingSphere.center;if($e.setFromBufferAttribute(t),e)for(let r=0,o=e.length;r<o;r++){let a=e[r];Ys.setFromBufferAttribute(a),this.morphTargetsRelative?(Se.addVectors($e.min,Ys.min),$e.expandByPoint(Se),Se.addVectors($e.max,Ys.max),$e.expandByPoint(Se)):($e.expandByPoint(Ys.min),$e.expandByPoint(Ys.max))}$e.getCenter(i);let s=0;for(let r=0,o=t.count;r<o;r++)Se.fromBufferAttribute(t,r),s=Math.max(s,i.distanceToSquared(Se));if(e)for(let r=0,o=e.length;r<o;r++){let a=e[r],l=this.morphTargetsRelative;for(let c=0,d=a.count;c<d;c++)Se.fromBufferAttribute(a,c),l&&(rs.fromBufferAttribute(t,c),Se.add(rs)),s=Math.max(s,i.distanceToSquared(Se))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let t=this.index,e=this.attributes;if(t===null||e.position===void 0||e.normal===void 0||e.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.position,s=e.normal,r=e.uv;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new We(new Float32Array(4*i.count),4));let o=this.getAttribute("tangent"),a=[],l=[];for(let P=0;P<i.count;P++)a[P]=new B,l[P]=new B;let c=new B,d=new B,h=new B,p=new Pt,m=new Pt,v=new Pt,y=new B,u=new B;function g(P,b,w){c.fromBufferAttribute(i,P),d.fromBufferAttribute(i,b),h.fromBufferAttribute(i,w),p.fromBufferAttribute(r,P),m.fromBufferAttribute(r,b),v.fromBufferAttribute(r,w),d.sub(c),h.sub(c),m.sub(p),v.sub(p);let R=1/(m.x*v.y-v.x*m.y);isFinite(R)&&(y.copy(d).multiplyScalar(v.y).addScaledVector(h,-m.y).multiplyScalar(R),u.copy(h).multiplyScalar(m.x).addScaledVector(d,-v.x).multiplyScalar(R),a[P].add(y),a[b].add(y),a[w].add(y),l[P].add(u),l[b].add(u),l[w].add(u))}let _=this.groups;_.length===0&&(_=[{start:0,count:t.count}]);for(let P=0,b=_.length;P<b;++P){let w=_[P],R=w.start,D=w.count;for(let N=R,H=R+D;N<H;N+=3)g(t.getX(N+0),t.getX(N+1),t.getX(N+2))}let M=new B,f=new B,S=new B,A=new B;function T(P){S.fromBufferAttribute(s,P),A.copy(S);let b=a[P];M.copy(b),M.sub(S.multiplyScalar(S.dot(b))).normalize(),f.crossVectors(A,b);let R=f.dot(l[P])<0?-1:1;o.setXYZW(P,M.x,M.y,M.z,R)}for(let P=0,b=_.length;P<b;++P){let w=_[P],R=w.start,D=w.count;for(let N=R,H=R+D;N<H;N+=3)T(t.getX(N+0)),T(t.getX(N+1)),T(t.getX(N+2))}}computeVertexNormals(){let t=this.index,e=this.getAttribute("position");if(e!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new We(new Float32Array(e.count*3),3),this.setAttribute("normal",i);else for(let p=0,m=i.count;p<m;p++)i.setXYZ(p,0,0,0);let s=new B,r=new B,o=new B,a=new B,l=new B,c=new B,d=new B,h=new B;if(t)for(let p=0,m=t.count;p<m;p+=3){let v=t.getX(p+0),y=t.getX(p+1),u=t.getX(p+2);s.fromBufferAttribute(e,v),r.fromBufferAttribute(e,y),o.fromBufferAttribute(e,u),d.subVectors(o,r),h.subVectors(s,r),d.cross(h),a.fromBufferAttribute(i,v),l.fromBufferAttribute(i,y),c.fromBufferAttribute(i,u),a.add(d),l.add(d),c.add(d),i.setXYZ(v,a.x,a.y,a.z),i.setXYZ(y,l.x,l.y,l.z),i.setXYZ(u,c.x,c.y,c.z)}else for(let p=0,m=e.count;p<m;p+=3)s.fromBufferAttribute(e,p+0),r.fromBufferAttribute(e,p+1),o.fromBufferAttribute(e,p+2),d.subVectors(o,r),h.subVectors(s,r),d.cross(h),i.setXYZ(p+0,d.x,d.y,d.z),i.setXYZ(p+1,d.x,d.y,d.z),i.setXYZ(p+2,d.x,d.y,d.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let t=this.attributes.normal;for(let e=0,i=t.count;e<i;e++)Se.fromBufferAttribute(t,e),Se.normalize(),t.setXYZ(e,Se.x,Se.y,Se.z)}toNonIndexed(){function t(a,l){let c=a.array,d=a.itemSize,h=a.normalized,p=new c.constructor(l.length*d),m=0,v=0;for(let y=0,u=l.length;y<u;y++){a.isInterleavedBufferAttribute?m=l[y]*a.data.stride+a.offset:m=l[y]*d;for(let g=0;g<d;g++)p[v++]=c[m++]}return new We(p,d,h)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let e=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=t(l,i);e.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let d=0,h=c.length;d<h;d++){let p=c[d],m=t(p,i);l.push(m)}e.morphAttributes[a]=l}e.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];e.addGroup(c.start,c.count,c.materialIndex)}return e}toJSON(){let t={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(t.uuid=this.uuid,t.type=this.type,this.name!==""&&(t.name=this.name),Object.keys(this.userData).length>0&&(t.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(t[c]=l[c]);return t}t.data={attributes:{}};let e=this.index;e!==null&&(t.data.index={type:e.array.constructor.name,array:Array.prototype.slice.call(e.array)});let i=this.attributes;for(let l in i){let c=i[l];t.data.attributes[l]=c.toJSON(t.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],d=[];for(let h=0,p=c.length;h<p;h++){let m=c[h];d.push(m.toJSON(t.data))}d.length>0&&(s[l]=d,r=!0)}r&&(t.data.morphAttributes=s,t.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(t.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(t.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),t}clone(){return new this.constructor().copy(this)}copy(t){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let e={};this.name=t.name;let i=t.index;i!==null&&this.setIndex(i.clone(e));let s=t.attributes;for(let c in s){let d=s[c];this.setAttribute(c,d.clone(e))}let r=t.morphAttributes;for(let c in r){let d=[],h=r[c];for(let p=0,m=h.length;p<m;p++)d.push(h[p].clone(e));this.morphAttributes[c]=d}this.morphTargetsRelative=t.morphTargetsRelative;let o=t.groups;for(let c=0,d=o.length;c<d;c++){let h=o[c];this.addGroup(h.start,h.count,h.materialIndex)}let a=t.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=t.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=t.drawRange.start,this.drawRange.count=t.drawRange.count,this.userData=t.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},Uh=new ae,Si=new nr,Gr=new Ui,Oh=new B,os=new B,as=new B,ls=new B,nl=new B,qr=new B,Xr=new Pt,Yr=new Pt,Kr=new Pt,kh=new B,Fh=new B,Bh=new B,Zr=new B,Jr=new B,jt=class extends be{constructor(t=new Ee,e=new Ao){super(),this.isMesh=!0,this.type="Mesh",this.geometry=t,this.material=e,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),t.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=t.morphTargetInfluences.slice()),t.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary)),this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}updateMorphTargets(){let e=this.geometry.morphAttributes,i=Object.keys(e);if(i.length>0){let s=e[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(t,e){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;e.fromBufferAttribute(s,t);let a=this.morphTargetInfluences;if(r&&a){qr.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let d=a[l],h=r[l];d!==0&&(nl.fromBufferAttribute(h,t),o?qr.addScaledVector(nl,d):qr.addScaledVector(nl.sub(e),d))}e.add(qr)}return e}raycast(t,e){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),Gr.copy(i.boundingSphere),Gr.applyMatrix4(r),Si.copy(t.ray).recast(t.near),!(Gr.containsPoint(Si.origin)===!1&&(Si.intersectSphere(Gr,Oh)===null||Si.origin.distanceToSquared(Oh)>(t.far-t.near)**2))&&(Uh.copy(r).invert(),Si.copy(t.ray).applyMatrix4(Uh),!(i.boundingBox!==null&&Si.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(t,e,Si)))}_computeIntersections(t,e,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,d=r.attributes.uv1,h=r.attributes.normal,p=r.groups,m=r.drawRange;if(a!==null)if(Array.isArray(o))for(let v=0,y=p.length;v<y;v++){let u=p[v],g=o[u.materialIndex],_=Math.max(u.start,m.start),M=Math.min(a.count,Math.min(u.start+u.count,m.start+m.count));for(let f=_,S=M;f<S;f+=3){let A=a.getX(f),T=a.getX(f+1),P=a.getX(f+2);s=jr(this,g,t,i,c,d,h,A,T,P),s&&(s.faceIndex=Math.floor(f/3),s.face.materialIndex=u.materialIndex,e.push(s))}}else{let v=Math.max(0,m.start),y=Math.min(a.count,m.start+m.count);for(let u=v,g=y;u<g;u+=3){let _=a.getX(u),M=a.getX(u+1),f=a.getX(u+2);s=jr(this,o,t,i,c,d,h,_,M,f),s&&(s.faceIndex=Math.floor(u/3),e.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let v=0,y=p.length;v<y;v++){let u=p[v],g=o[u.materialIndex],_=Math.max(u.start,m.start),M=Math.min(l.count,Math.min(u.start+u.count,m.start+m.count));for(let f=_,S=M;f<S;f+=3){let A=f,T=f+1,P=f+2;s=jr(this,g,t,i,c,d,h,A,T,P),s&&(s.faceIndex=Math.floor(f/3),s.face.materialIndex=u.materialIndex,e.push(s))}}else{let v=Math.max(0,m.start),y=Math.min(l.count,m.start+m.count);for(let u=v,g=y;u<g;u+=3){let _=u,M=u+1,f=u+2;s=jr(this,o,t,i,c,d,h,_,M,f),s&&(s.faceIndex=Math.floor(u/3),e.push(s))}}}};function Om(n,t,e,i,s,r,o,a){let l;if(t.side===Ue?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,t.side===ai,a),l===null)return null;Jr.copy(a),Jr.applyMatrix4(n.matrixWorld);let c=e.ray.origin.distanceTo(Jr);return c<e.near||c>e.far?null:{distance:c,point:Jr.clone(),object:n}}function jr(n,t,e,i,s,r,o,a,l,c){n.getVertexPosition(a,os),n.getVertexPosition(l,as),n.getVertexPosition(c,ls);let d=Om(n,t,e,i,os,as,ls,Zr);if(d){s&&(Xr.fromBufferAttribute(s,a),Yr.fromBufferAttribute(s,l),Kr.fromBufferAttribute(s,c),d.uv=Li.getInterpolation(Zr,os,as,ls,Xr,Yr,Kr,new Pt)),r&&(Xr.fromBufferAttribute(r,a),Yr.fromBufferAttribute(r,l),Kr.fromBufferAttribute(r,c),d.uv1=Li.getInterpolation(Zr,os,as,ls,Xr,Yr,Kr,new Pt)),o&&(kh.fromBufferAttribute(o,a),Fh.fromBufferAttribute(o,l),Bh.fromBufferAttribute(o,c),d.normal=Li.getInterpolation(Zr,os,as,ls,kh,Fh,Bh,new B),d.normal.dot(i.direction)>0&&d.normal.multiplyScalar(-1));let h={a,b:l,c,normal:new B,materialIndex:0};Li.getNormal(os,as,ls,h.normal),d.face=h}return d}var Oi=class n extends Ee{constructor(t=1,e=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:t,height:e,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],d=[],h=[],p=0,m=0;v("z","y","x",-1,-1,i,e,t,o,r,0),v("z","y","x",1,-1,i,e,-t,o,r,1),v("x","z","y",1,1,t,i,e,s,o,2),v("x","z","y",1,-1,t,i,-e,s,o,3),v("x","y","z",1,-1,t,e,i,s,r,4),v("x","y","z",-1,-1,t,e,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new Yt(c,3)),this.setAttribute("normal",new Yt(d,3)),this.setAttribute("uv",new Yt(h,2));function v(y,u,g,_,M,f,S,A,T,P,b){let w=f/T,R=S/P,D=f/2,N=S/2,H=A/2,G=T+1,V=P+1,Y=0,U=0,j=new B;for(let nt=0;nt<V;nt++){let ht=nt*R-N;for(let Z=0;Z<G;Z++){let xt=Z*w-D;j[y]=xt*_,j[u]=ht*M,j[g]=H,c.push(j.x,j.y,j.z),j[y]=0,j[u]=0,j[g]=A>0?1:-1,d.push(j.x,j.y,j.z),h.push(Z/T),h.push(1-nt/P),Y+=1}}for(let nt=0;nt<P;nt++)for(let ht=0;ht<T;ht++){let Z=p+ht+G*nt,xt=p+ht+G*(nt+1),X=p+(ht+1)+G*(nt+1),et=p+(ht+1)+G*nt;l.push(Z,xt,et),l.push(xt,X,et),U+=6}a.addGroup(m,U,b),m+=U,p+=Y}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.width,t.height,t.depth,t.widthSegments,t.heightSegments,t.depthSegments)}};function As(n){let t={};for(let e in n){t[e]={};for(let i in n[e]){let s=n[e][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),t[e][i]=null):t[e][i]=s.clone():Array.isArray(s)?t[e][i]=s.slice():t[e][i]=s}}return t}function Le(n){let t={};for(let e=0;e<n.length;e++){let i=As(n[e]);for(let s in i)t[s]=i[s]}return t}function km(n){let t=[];for(let e=0;e<n.length;e++)t.push(n[e].clone());return t}function Bu(n){let t=n.getRenderTarget();return t===null?n.outputColorSpace:t.isXRRenderTarget===!0?t.texture.colorSpace:Jt.workingColorSpace}var Fm={clone:As,merge:Le},Bm=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,zm=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Sn=class extends wn{constructor(t){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Bm,this.fragmentShader=zm,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,t!==void 0&&this.setValues(t)}copy(t){return super.copy(t),this.fragmentShader=t.fragmentShader,this.vertexShader=t.vertexShader,this.uniforms=As(t.uniforms),this.uniformsGroups=km(t.uniformsGroups),this.defines=Object.assign({},t.defines),this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.fog=t.fog,this.lights=t.lights,this.clipping=t.clipping,this.extensions=Object.assign({},t.extensions),this.glslVersion=t.glslVersion,this}toJSON(t){let e=super.toJSON(t);e.glslVersion=this.glslVersion,e.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?e.uniforms[s]={type:"t",value:o.toJSON(t).uuid}:o&&o.isColor?e.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?e.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?e.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?e.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?e.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?e.uniforms[s]={type:"m4",value:o.toArray()}:e.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(e.defines=this.defines),e.vertexShader=this.vertexShader,e.fragmentShader=this.fragmentShader,e.lights=this.lights,e.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(e.extensions=i),e}},Ro=class extends be{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new ae,this.projectionMatrix=new ae,this.projectionMatrixInverse=new ae,this.coordinateSystem=Bn}copy(t,e){return super.copy(t,e),this.matrixWorldInverse.copy(t.matrixWorldInverse),this.projectionMatrix.copy(t.projectionMatrix),this.projectionMatrixInverse.copy(t.projectionMatrixInverse),this.coordinateSystem=t.coordinateSystem,this}getWorldDirection(t){return super.getWorldDirection(t).negate()}updateMatrixWorld(t){super.updateMatrixWorld(t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(t,e){super.updateWorldMatrix(t,e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},ni=new B,zh=new Pt,Hh=new Pt,Ne=class extends Ro{constructor(t=50,e=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=t,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=e,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.fov=t.fov,this.zoom=t.zoom,this.near=t.near,this.far=t.far,this.focus=t.focus,this.aspect=t.aspect,this.view=t.view===null?null:Object.assign({},t.view),this.filmGauge=t.filmGauge,this.filmOffset=t.filmOffset,this}setFocalLength(t){let e=.5*this.getFilmHeight()/t;this.fov=Xl*2*Math.atan(e),this.updateProjectionMatrix()}getFocalLength(){let t=Math.tan(Fa*.5*this.fov);return .5*this.getFilmHeight()/t}getEffectiveFOV(){return Xl*2*Math.atan(Math.tan(Fa*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(t,e,i){ni.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),e.set(ni.x,ni.y).multiplyScalar(-t/ni.z),ni.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),i.set(ni.x,ni.y).multiplyScalar(-t/ni.z)}getViewSize(t,e){return this.getViewBounds(t,zh,Hh),e.subVectors(Hh,zh)}setViewOffset(t,e,i,s,r,o){this.aspect=t/e,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let t=this.near,e=t*Math.tan(Fa*.5*this.fov)/this.zoom,i=2*e,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,e-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=t*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,e,e-i,t,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);return e.object.fov=this.fov,e.object.zoom=this.zoom,e.object.near=this.near,e.object.far=this.far,e.object.focus=this.focus,e.object.aspect=this.aspect,this.view!==null&&(e.object.view=Object.assign({},this.view)),e.object.filmGauge=this.filmGauge,e.object.filmOffset=this.filmOffset,e}},cs=-90,ds=1,Jl=class extends be{constructor(t,e,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new Ne(cs,ds,t,e);s.layers=this.layers,this.add(s);let r=new Ne(cs,ds,t,e);r.layers=this.layers,this.add(r);let o=new Ne(cs,ds,t,e);o.layers=this.layers,this.add(o);let a=new Ne(cs,ds,t,e);a.layers=this.layers,this.add(a);let l=new Ne(cs,ds,t,e);l.layers=this.layers,this.add(l);let c=new Ne(cs,ds,t,e);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let t=this.coordinateSystem,e=this.children.concat(),[i,s,r,o,a,l]=e;for(let c of e)this.remove(c);if(t===Bn)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(t===Mo)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+t);for(let c of e)this.add(c),c.updateMatrixWorld()}update(t,e){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==t.coordinateSystem&&(this.coordinateSystem=t.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,d]=this.children,h=t.getRenderTarget(),p=t.getActiveCubeFace(),m=t.getActiveMipmapLevel(),v=t.xr.enabled;t.xr.enabled=!1;let y=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,t.setRenderTarget(i,0,s),t.render(e,r),t.setRenderTarget(i,1,s),t.render(e,o),t.setRenderTarget(i,2,s),t.render(e,a),t.setRenderTarget(i,3,s),t.render(e,l),t.setRenderTarget(i,4,s),t.render(e,c),i.texture.generateMipmaps=y,t.setRenderTarget(i,5,s),t.render(e,d),t.setRenderTarget(h,p,m),t.xr.enabled=v,i.texture.needsPMREMUpdate=!0}},Io=class extends Ge{constructor(t,e,i,s,r,o,a,l,c,d){t=t!==void 0?t:[],e=e!==void 0?e:ws,super(t,e,i,s,r,o,a,l,c,d),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(t){this.image=t}},jl=class extends Hn{constructor(t=1,e={}){super(t,t,e),this.isWebGLCubeRenderTarget=!0;let i={width:t,height:t,depth:1},s=[i,i,i,i,i,i];this.texture=new Io(s,e.mapping,e.wrapS,e.wrapT,e.magFilter,e.minFilter,e.format,e.type,e.anisotropy,e.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=e.generateMipmaps!==void 0?e.generateMipmaps:!1,this.texture.minFilter=e.minFilter!==void 0?e.minFilter:an}fromEquirectangularTexture(t,e){this.texture.type=e.type,this.texture.colorSpace=e.colorSpace,this.texture.generateMipmaps=e.generateMipmaps,this.texture.minFilter=e.minFilter,this.texture.magFilter=e.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new Oi(5,5,5),r=new Sn({name:"CubemapFromEquirect",uniforms:As(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:Ue,blending:si});r.uniforms.tEquirect.value=e;let o=new jt(s,r),a=e.minFilter;return e.minFilter===Pi&&(e.minFilter=an),new Jl(1,10,this).update(t,o),e.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(t,e,i,s){let r=t.getRenderTarget();for(let o=0;o<6;o++)t.setRenderTarget(this,o),t.clear(e,i,s);t.setRenderTarget(r)}},il=new B,Hm=new B,Vm=new kt,kn=class{constructor(t=new B(1,0,0),e=0){this.isPlane=!0,this.normal=t,this.constant=e}set(t,e){return this.normal.copy(t),this.constant=e,this}setComponents(t,e,i,s){return this.normal.set(t,e,i),this.constant=s,this}setFromNormalAndCoplanarPoint(t,e){return this.normal.copy(t),this.constant=-e.dot(this.normal),this}setFromCoplanarPoints(t,e,i){let s=il.subVectors(i,e).cross(Hm.subVectors(t,e)).normalize();return this.setFromNormalAndCoplanarPoint(s,t),this}copy(t){return this.normal.copy(t.normal),this.constant=t.constant,this}normalize(){let t=1/this.normal.length();return this.normal.multiplyScalar(t),this.constant*=t,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(t){return this.normal.dot(t)+this.constant}distanceToSphere(t){return this.distanceToPoint(t.center)-t.radius}projectPoint(t,e){return e.copy(t).addScaledVector(this.normal,-this.distanceToPoint(t))}intersectLine(t,e){let i=t.delta(il),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(t.start)===0?e.copy(t.start):null;let r=-(t.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:e.copy(t.start).addScaledVector(i,r)}intersectsLine(t){let e=this.distanceToPoint(t.start),i=this.distanceToPoint(t.end);return e<0&&i>0||i<0&&e>0}intersectsBox(t){return t.intersectsPlane(this)}intersectsSphere(t){return t.intersectsPlane(this)}coplanarPoint(t){return t.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(t,e){let i=e||Vm.getNormalMatrix(t),s=this.coplanarPoint(il).applyMatrix4(t),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(t){return this.constant-=t.dot(this.normal),this}equals(t){return t.normal.equals(this.normal)&&t.constant===this.constant}clone(){return new this.constructor().copy(this)}},bi=new Ui,Qr=new B,ir=class{constructor(t=new kn,e=new kn,i=new kn,s=new kn,r=new kn,o=new kn){this.planes=[t,e,i,s,r,o]}set(t,e,i,s,r,o){let a=this.planes;return a[0].copy(t),a[1].copy(e),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(t){let e=this.planes;for(let i=0;i<6;i++)e[i].copy(t.planes[i]);return this}setFromProjectionMatrix(t,e=Bn){let i=this.planes,s=t.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],d=s[5],h=s[6],p=s[7],m=s[8],v=s[9],y=s[10],u=s[11],g=s[12],_=s[13],M=s[14],f=s[15];if(i[0].setComponents(l-r,p-c,u-m,f-g).normalize(),i[1].setComponents(l+r,p+c,u+m,f+g).normalize(),i[2].setComponents(l+o,p+d,u+v,f+_).normalize(),i[3].setComponents(l-o,p-d,u-v,f-_).normalize(),i[4].setComponents(l-a,p-h,u-y,f-M).normalize(),e===Bn)i[5].setComponents(l+a,p+h,u+y,f+M).normalize();else if(e===Mo)i[5].setComponents(a,h,y,M).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+e);return this}intersectsObject(t){if(t.boundingSphere!==void 0)t.boundingSphere===null&&t.computeBoundingSphere(),bi.copy(t.boundingSphere).applyMatrix4(t.matrixWorld);else{let e=t.geometry;e.boundingSphere===null&&e.computeBoundingSphere(),bi.copy(e.boundingSphere).applyMatrix4(t.matrixWorld)}return this.intersectsSphere(bi)}intersectsSprite(t){return bi.center.set(0,0,0),bi.radius=.7071067811865476,bi.applyMatrix4(t.matrixWorld),this.intersectsSphere(bi)}intersectsSphere(t){let e=this.planes,i=t.center,s=-t.radius;for(let r=0;r<6;r++)if(e[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(t){let e=this.planes;for(let i=0;i<6;i++){let s=e[i];if(Qr.x=s.normal.x>0?t.max.x:t.min.x,Qr.y=s.normal.y>0?t.max.y:t.min.y,Qr.z=s.normal.z>0?t.max.z:t.min.z,s.distanceToPoint(Qr)<0)return!1}return!0}containsPoint(t){let e=this.planes;for(let i=0;i<6;i++)if(e[i].distanceToPoint(t)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function zu(){let n=null,t=!1,e=null,i=null;function s(r,o){e(r,o),i=n.requestAnimationFrame(s)}return{start:function(){t!==!0&&e!==null&&(i=n.requestAnimationFrame(s),t=!0)},stop:function(){n.cancelAnimationFrame(i),t=!1},setAnimationLoop:function(r){e=r},setContext:function(r){n=r}}}function $m(n){let t=new WeakMap;function e(a,l){let c=a.array,d=a.usage,h=c.byteLength,p=n.createBuffer();n.bindBuffer(l,p),n.bufferData(l,c,d),a.onUploadCallback();let m;if(c instanceof Float32Array)m=n.FLOAT;else if(c instanceof Uint16Array)a.isFloat16BufferAttribute?m=n.HALF_FLOAT:m=n.UNSIGNED_SHORT;else if(c instanceof Int16Array)m=n.SHORT;else if(c instanceof Uint32Array)m=n.UNSIGNED_INT;else if(c instanceof Int32Array)m=n.INT;else if(c instanceof Int8Array)m=n.BYTE;else if(c instanceof Uint8Array)m=n.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)m=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:p,type:m,bytesPerElement:c.BYTES_PER_ELEMENT,version:a.version,size:h}}function i(a,l,c){let d=l.array,h=l._updateRange,p=l.updateRanges;if(n.bindBuffer(c,a),h.count===-1&&p.length===0&&n.bufferSubData(c,0,d),p.length!==0){for(let m=0,v=p.length;m<v;m++){let y=p[m];n.bufferSubData(c,y.start*d.BYTES_PER_ELEMENT,d,y.start,y.count)}l.clearUpdateRanges()}h.count!==-1&&(n.bufferSubData(c,h.offset*d.BYTES_PER_ELEMENT,d,h.offset,h.count),h.count=-1),l.onUploadCallback()}function s(a){return a.isInterleavedBufferAttribute&&(a=a.data),t.get(a)}function r(a){a.isInterleavedBufferAttribute&&(a=a.data);let l=t.get(a);l&&(n.deleteBuffer(l.buffer),t.delete(a))}function o(a,l){if(a.isGLBufferAttribute){let d=t.get(a);(!d||d.version<a.version)&&t.set(a,{buffer:a.buffer,type:a.type,bytesPerElement:a.elementSize,version:a.version});return}a.isInterleavedBufferAttribute&&(a=a.data);let c=t.get(a);if(c===void 0)t.set(a,e(a,l));else if(c.version<a.version){if(c.size!==a.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");i(c.buffer,a,l),c.version=a.version}}return{get:s,remove:r,update:o}}var Po=class n extends Ee{constructor(t=1,e=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:t,height:e,widthSegments:i,heightSegments:s};let r=t/2,o=e/2,a=Math.floor(i),l=Math.floor(s),c=a+1,d=l+1,h=t/a,p=e/l,m=[],v=[],y=[],u=[];for(let g=0;g<d;g++){let _=g*p-o;for(let M=0;M<c;M++){let f=M*h-r;v.push(f,-_,0),y.push(0,0,1),u.push(M/a),u.push(1-g/l)}}for(let g=0;g<l;g++)for(let _=0;_<a;_++){let M=_+c*g,f=_+c*(g+1),S=_+1+c*(g+1),A=_+1+c*g;m.push(M,f,A),m.push(f,S,A)}this.setIndex(m),this.setAttribute("position",new Yt(v,3)),this.setAttribute("normal",new Yt(y,3)),this.setAttribute("uv",new Yt(u,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.width,t.height,t.widthSegments,t.heightSegments)}},Wm=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Gm=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,qm=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,Xm=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Ym=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,Km=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Zm=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,Jm=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,jm=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec3 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 ).rgb;
	}
#endif`,Qm=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,tg=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,eg=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,ng=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,ig=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,sg=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,rg=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,og=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,ag=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,lg=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,cg=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,dg=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,hg=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec3 vColor;
#endif`,ug=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif
#ifdef USE_BATCHING_COLOR
	vec3 batchingColor = getBatchingColor( getIndirectIndex( gl_DrawID ) );
	vColor.xyz *= batchingColor.xyz;
#endif`,fg=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
vec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );
}
mat3 transposeMat3( const in mat3 m ) {
	mat3 tmp;
	tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );
	tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );
	tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );
	return tmp;
}
float luminance( const in vec3 rgb ) {
	const vec3 weights = vec3( 0.2126729, 0.7151522, 0.0721750 );
	return dot( weights, rgb );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,pg=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,mg=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
	#ifdef FLIP_SIDED
		transformedTangent = - transformedTangent;
	#endif
#endif`,gg=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,vg=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,yg=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,xg=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,_g="gl_FragColor = linearToOutputTexel( gl_FragColor );",Mg=`
const mat3 LINEAR_SRGB_TO_LINEAR_DISPLAY_P3 = mat3(
	vec3( 0.8224621, 0.177538, 0.0 ),
	vec3( 0.0331941, 0.9668058, 0.0 ),
	vec3( 0.0170827, 0.0723974, 0.9105199 )
);
const mat3 LINEAR_DISPLAY_P3_TO_LINEAR_SRGB = mat3(
	vec3( 1.2249401, - 0.2249404, 0.0 ),
	vec3( - 0.0420569, 1.0420571, 0.0 ),
	vec3( - 0.0196376, - 0.0786361, 1.0982735 )
);
vec4 LinearSRGBToLinearDisplayP3( in vec4 value ) {
	return vec4( value.rgb * LINEAR_SRGB_TO_LINEAR_DISPLAY_P3, value.a );
}
vec4 LinearDisplayP3ToLinearSRGB( in vec4 value ) {
	return vec4( value.rgb * LINEAR_DISPLAY_P3_TO_LINEAR_SRGB, value.a );
}
vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}
vec4 LinearToLinear( in vec4 value ) {
	return value;
}
vec4 LinearTosRGB( in vec4 value ) {
	return sRGBTransferOETF( value );
}`,wg=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * vec3( flipEnvMap * reflectVec.x, reflectVec.yz ) );
	#else
		vec4 envColor = vec4( 0.0 );
	#endif
	#ifdef ENVMAP_BLENDING_MULTIPLY
		outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_MIX )
		outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_ADD )
		outgoingLight += envColor.xyz * specularStrength * reflectivity;
	#endif
#endif`,Sg=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,bg=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,Eg=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Ag=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,Tg=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Cg=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Rg=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Ig=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Pg=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,Lg=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Ng=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Dg=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Ug=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif`,Og=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, roughness * roughness) );
			reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
#endif`,kg=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Fg=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Bg=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,zg=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,Hg=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = mix( min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.07, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,Vg=`struct PhysicalMaterial {
	vec3 diffuseColor;
	float roughness;
	vec3 specularColor;
	float specularF90;
	float dispersion;
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		float v = 0.5 / ( gv + gl );
		return saturate(v);
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColor;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transposeMat3( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float a = roughness < 0.25 ? -339.2 * r2 + 161.4 * roughness - 25.9 : -8.48 * r2 + 14.3 * roughness - 9.95;
	float b = roughness < 0.25 ? 44.0 * r2 - 23.7 * roughness + 3.26 : 1.97 * r2 - 3.27 * roughness + 0.72;
	float DG = exp( a * dotNV + b ) + ( roughness < 0.25 ? 0.0 : 0.1 * ( roughness - 0.25 ) );
	return saturate( DG * RECIPROCAL_PI );
}
vec2 DFGApprox( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	const vec4 c0 = vec4( - 1, - 0.0275, - 0.572, 0.022 );
	const vec4 c1 = vec4( 1, 0.0425, 1.04, - 0.04 );
	vec4 r = roughness * c0 + c1;
	float a004 = min( r.x * r.x, exp2( - 9.28 * dotNV ) ) * r.x + r.y;
	vec2 fab = vec2( - 1.04, 1.04 ) * a004 + r.zw;
	return fab;
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColor * t2.x + ( vec3( 1.0 ) - material.specularColor ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseColor * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
	#endif
	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
	#endif
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnel, material.roughness, singleScattering, multiScattering );
	#else
		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering );
	#endif
	vec3 totalScattering = singleScattering + multiScattering;
	vec3 diffuse = material.diffuseColor * ( 1.0 - max( max( totalScattering.r, totalScattering.g ), totalScattering.b ) );
	reflectedLight.indirectSpecular += radiance * singleScattering;
	reflectedLight.indirectSpecular += multiScattering * cosineWeightedIrradiance;
	reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,$g=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		material.iridescenceFresnel = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );
	}
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,Wg=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getIBLIrradiance( geometryNormal );
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,Gg=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,qg=`#if defined( USE_LOGDEPTHBUF )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Xg=`#if defined( USE_LOGDEPTHBUF )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Yg=`#ifdef USE_LOGDEPTHBUF
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Kg=`#ifdef USE_LOGDEPTHBUF
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Zg=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Jg=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,jg=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,Qg=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,t0=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,e0=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,n0=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,i0=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,s0=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,r0=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,o0=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,a0=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,l0=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,c0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,d0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,h0=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,u0=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,f0=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,p0=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,m0=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,g0=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,v0=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,y0=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;
const vec3 PackFactors = vec3( 256. * 256. * 256., 256. * 256., 256. );
const vec4 UnpackFactors = UnpackDownscale / vec4( PackFactors, 1. );
const float ShiftRight8 = 1. / 256.;
vec4 packDepthToRGBA( const in float v ) {
	vec4 r = vec4( fract( v * PackFactors ), v );
	r.yzw -= r.xyz * ShiftRight8;	return r * PackUpscale;
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors );
}
vec2 packDepthToRG( in highp float v ) {
	return packDepthToRGBA( v ).yx;
}
float unpackRGToDepth( const in highp vec2 v ) {
	return unpackRGBAToDepth( vec4( v.xy, 0.0, 0.0 ) );
}
vec4 pack2HalfToRGBA( vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return depth * ( near - far ) - near;
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return ( near * far ) / ( ( far - near ) * depth - far );
}`,x0=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,_0=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,M0=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,w0=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,S0=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,b0=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,E0=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform sampler2D pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	float texture2DCompare( sampler2D depths, vec2 uv, float compare ) {
		return step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) );
	}
	vec2 texture2DDistribution( sampler2D shadow, vec2 uv ) {
		return unpackRGBATo2Half( texture2D( shadow, uv ) );
	}
	float VSMShadow (sampler2D shadow, vec2 uv, float compare ){
		float occlusion = 1.0;
		vec2 distribution = texture2DDistribution( shadow, uv );
		float hard_shadow = step( compare , distribution.x );
		if (hard_shadow != 1.0 ) {
			float distance = compare - distribution.x ;
			float variance = max( 0.00000, distribution.y * distribution.y );
			float softness_probability = variance / (variance + distance * distance );			softness_probability = clamp( ( softness_probability - 0.3 ) / ( 0.95 - 0.3 ), 0.0, 1.0 );			occlusion = clamp( max( hard_shadow, softness_probability ), 0.0, 1.0 );
		}
		return occlusion;
	}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		if ( frustumTest ) {
		#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx0 = - texelSize.x * shadowRadius;
			float dy0 = - texelSize.y * shadowRadius;
			float dx1 = + texelSize.x * shadowRadius;
			float dy1 = + texelSize.y * shadowRadius;
			float dx2 = dx0 / 2.0;
			float dy2 = dy0 / 2.0;
			float dx3 = dx1 / 2.0;
			float dy3 = dy1 / 2.0;
			shadow = (
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy1 ), shadowCoord.z )
			) * ( 1.0 / 17.0 );
		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx = texelSize.x;
			float dy = texelSize.y;
			vec2 uv = shadowCoord.xy;
			vec2 f = fract( uv * shadowMapSize + 0.5 );
			uv -= f * texelSize;
			shadow = (
				texture2DCompare( shadowMap, uv, shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, 0.0 ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 0.0 ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, dy ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 0.0, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( texture2DCompare( shadowMap, uv + vec2( dx, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( dx, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( mix( texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ),
						  f.x ),
					 mix( texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z ),
						  f.x ),
					 f.y )
			) * ( 1.0 / 9.0 );
		#elif defined( SHADOWMAP_TYPE_VSM )
			shadow = VSMShadow( shadowMap, shadowCoord.xy, shadowCoord.z );
		#else
			shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );
		#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	vec2 cubeToUV( vec3 v, float texelSizeY ) {
		vec3 absV = abs( v );
		float scaleToCube = 1.0 / max( absV.x, max( absV.y, absV.z ) );
		absV *= scaleToCube;
		v *= scaleToCube * ( 1.0 - 2.0 * texelSizeY );
		vec2 planar = v.xy;
		float almostATexel = 1.5 * texelSizeY;
		float almostOne = 1.0 - almostATexel;
		if ( absV.z >= almostOne ) {
			if ( v.z > 0.0 )
				planar.x = 4.0 - v.x;
		} else if ( absV.x >= almostOne ) {
			float signX = sign( v.x );
			planar.x = v.z * signX + 2.0 * signX;
		} else if ( absV.y >= almostOne ) {
			float signY = sign( v.y );
			planar.x = v.x + 2.0 * signY + 2.0;
			planar.y = v.z * signY - 2.0;
		}
		return vec2( 0.125, 0.25 ) * planar + vec2( 0.375, 0.75 );
	}
	float getPointShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		
		float lightToPositionLength = length( lightToPosition );
		if ( lightToPositionLength - shadowCameraFar <= 0.0 && lightToPositionLength - shadowCameraNear >= 0.0 ) {
			float dp = ( lightToPositionLength - shadowCameraNear ) / ( shadowCameraFar - shadowCameraNear );			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			vec2 texelSize = vec2( 1.0 ) / ( shadowMapSize * vec2( 4.0, 2.0 ) );
			#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT ) || defined( SHADOWMAP_TYPE_VSM )
				vec2 offset = vec2( - 1, 1 ) * shadowRadius * texelSize.y;
				shadow = (
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxx, texelSize.y ), dp )
				) * ( 1.0 / 9.0 );
			#else
				shadow = texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp );
			#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
#endif`,A0=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,T0=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,C0=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,R0=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,I0=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,P0=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,L0=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,N0=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,D0=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,U0=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,O0=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 OptimizedCineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,k0=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = inverseTransformDirection( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseColor, material.specularColor, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,F0=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
		
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
		
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		
		#else
		
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,B0=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,z0=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,H0=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,V0=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,$0=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,W0=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,G0=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,q0=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float flipEnvMap;
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,X0=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Y0=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,K0=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,Z0=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#endif
}`,J0=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,j0=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main () {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = packDepthToRGBA( dist );
}`,Q0=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,tv=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,ev=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,nv=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,iv=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,sv=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,rv=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,ov=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,av=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,lv=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,cv=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,dv=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <packing>
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( packNormalToRGB( normal ), diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,hv=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,uv=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,fv=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,pv=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
		float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );
		outgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;
	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,mv=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,gv=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,vv=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,yv=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,xv=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,_v=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,Mv=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
	vec2 scale;
	scale.x = length( vec3( modelMatrix[ 0 ].x, modelMatrix[ 0 ].y, modelMatrix[ 0 ].z ) );
	scale.y = length( vec3( modelMatrix[ 1 ].x, modelMatrix[ 1 ].y, modelMatrix[ 1 ].z ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,wv=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,Ot={alphahash_fragment:Wm,alphahash_pars_fragment:Gm,alphamap_fragment:qm,alphamap_pars_fragment:Xm,alphatest_fragment:Ym,alphatest_pars_fragment:Km,aomap_fragment:Zm,aomap_pars_fragment:Jm,batching_pars_vertex:jm,batching_vertex:Qm,begin_vertex:tg,beginnormal_vertex:eg,bsdfs:ng,iridescence_fragment:ig,bumpmap_pars_fragment:sg,clipping_planes_fragment:rg,clipping_planes_pars_fragment:og,clipping_planes_pars_vertex:ag,clipping_planes_vertex:lg,color_fragment:cg,color_pars_fragment:dg,color_pars_vertex:hg,color_vertex:ug,common:fg,cube_uv_reflection_fragment:pg,defaultnormal_vertex:mg,displacementmap_pars_vertex:gg,displacementmap_vertex:vg,emissivemap_fragment:yg,emissivemap_pars_fragment:xg,colorspace_fragment:_g,colorspace_pars_fragment:Mg,envmap_fragment:wg,envmap_common_pars_fragment:Sg,envmap_pars_fragment:bg,envmap_pars_vertex:Eg,envmap_physical_pars_fragment:Og,envmap_vertex:Ag,fog_vertex:Tg,fog_pars_vertex:Cg,fog_fragment:Rg,fog_pars_fragment:Ig,gradientmap_pars_fragment:Pg,lightmap_pars_fragment:Lg,lights_lambert_fragment:Ng,lights_lambert_pars_fragment:Dg,lights_pars_begin:Ug,lights_toon_fragment:kg,lights_toon_pars_fragment:Fg,lights_phong_fragment:Bg,lights_phong_pars_fragment:zg,lights_physical_fragment:Hg,lights_physical_pars_fragment:Vg,lights_fragment_begin:$g,lights_fragment_maps:Wg,lights_fragment_end:Gg,logdepthbuf_fragment:qg,logdepthbuf_pars_fragment:Xg,logdepthbuf_pars_vertex:Yg,logdepthbuf_vertex:Kg,map_fragment:Zg,map_pars_fragment:Jg,map_particle_fragment:jg,map_particle_pars_fragment:Qg,metalnessmap_fragment:t0,metalnessmap_pars_fragment:e0,morphinstance_vertex:n0,morphcolor_vertex:i0,morphnormal_vertex:s0,morphtarget_pars_vertex:r0,morphtarget_vertex:o0,normal_fragment_begin:a0,normal_fragment_maps:l0,normal_pars_fragment:c0,normal_pars_vertex:d0,normal_vertex:h0,normalmap_pars_fragment:u0,clearcoat_normal_fragment_begin:f0,clearcoat_normal_fragment_maps:p0,clearcoat_pars_fragment:m0,iridescence_pars_fragment:g0,opaque_fragment:v0,packing:y0,premultiplied_alpha_fragment:x0,project_vertex:_0,dithering_fragment:M0,dithering_pars_fragment:w0,roughnessmap_fragment:S0,roughnessmap_pars_fragment:b0,shadowmap_pars_fragment:E0,shadowmap_pars_vertex:A0,shadowmap_vertex:T0,shadowmask_pars_fragment:C0,skinbase_vertex:R0,skinning_pars_vertex:I0,skinning_vertex:P0,skinnormal_vertex:L0,specularmap_fragment:N0,specularmap_pars_fragment:D0,tonemapping_fragment:U0,tonemapping_pars_fragment:O0,transmission_fragment:k0,transmission_pars_fragment:F0,uv_pars_fragment:B0,uv_pars_vertex:z0,uv_vertex:H0,worldpos_vertex:V0,background_vert:$0,background_frag:W0,backgroundCube_vert:G0,backgroundCube_frag:q0,cube_vert:X0,cube_frag:Y0,depth_vert:K0,depth_frag:Z0,distanceRGBA_vert:J0,distanceRGBA_frag:j0,equirect_vert:Q0,equirect_frag:tv,linedashed_vert:ev,linedashed_frag:nv,meshbasic_vert:iv,meshbasic_frag:sv,meshlambert_vert:rv,meshlambert_frag:ov,meshmatcap_vert:av,meshmatcap_frag:lv,meshnormal_vert:cv,meshnormal_frag:dv,meshphong_vert:hv,meshphong_frag:uv,meshphysical_vert:fv,meshphysical_frag:pv,meshtoon_vert:mv,meshtoon_frag:gv,points_vert:vv,points_frag:yv,shadow_vert:xv,shadow_frag:_v,sprite_vert:Mv,sprite_frag:wv},lt={common:{diffuse:{value:new It(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new kt},alphaMap:{value:null},alphaMapTransform:{value:new kt},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new kt}},envmap:{envMap:{value:null},envMapRotation:{value:new kt},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new kt}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new kt}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new kt},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new kt},normalScale:{value:new Pt(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new kt},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new kt}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new kt}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new kt}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new It(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new It(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new kt},alphaTest:{value:0},uvTransform:{value:new kt}},sprite:{diffuse:{value:new It(16777215)},opacity:{value:1},center:{value:new Pt(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new kt},alphaMap:{value:null},alphaMapTransform:{value:new kt},alphaTest:{value:0}}},xn={basic:{uniforms:Le([lt.common,lt.specularmap,lt.envmap,lt.aomap,lt.lightmap,lt.fog]),vertexShader:Ot.meshbasic_vert,fragmentShader:Ot.meshbasic_frag},lambert:{uniforms:Le([lt.common,lt.specularmap,lt.envmap,lt.aomap,lt.lightmap,lt.emissivemap,lt.bumpmap,lt.normalmap,lt.displacementmap,lt.fog,lt.lights,{emissive:{value:new It(0)}}]),vertexShader:Ot.meshlambert_vert,fragmentShader:Ot.meshlambert_frag},phong:{uniforms:Le([lt.common,lt.specularmap,lt.envmap,lt.aomap,lt.lightmap,lt.emissivemap,lt.bumpmap,lt.normalmap,lt.displacementmap,lt.fog,lt.lights,{emissive:{value:new It(0)},specular:{value:new It(1118481)},shininess:{value:30}}]),vertexShader:Ot.meshphong_vert,fragmentShader:Ot.meshphong_frag},standard:{uniforms:Le([lt.common,lt.envmap,lt.aomap,lt.lightmap,lt.emissivemap,lt.bumpmap,lt.normalmap,lt.displacementmap,lt.roughnessmap,lt.metalnessmap,lt.fog,lt.lights,{emissive:{value:new It(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:Ot.meshphysical_vert,fragmentShader:Ot.meshphysical_frag},toon:{uniforms:Le([lt.common,lt.aomap,lt.lightmap,lt.emissivemap,lt.bumpmap,lt.normalmap,lt.displacementmap,lt.gradientmap,lt.fog,lt.lights,{emissive:{value:new It(0)}}]),vertexShader:Ot.meshtoon_vert,fragmentShader:Ot.meshtoon_frag},matcap:{uniforms:Le([lt.common,lt.bumpmap,lt.normalmap,lt.displacementmap,lt.fog,{matcap:{value:null}}]),vertexShader:Ot.meshmatcap_vert,fragmentShader:Ot.meshmatcap_frag},points:{uniforms:Le([lt.points,lt.fog]),vertexShader:Ot.points_vert,fragmentShader:Ot.points_frag},dashed:{uniforms:Le([lt.common,lt.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:Ot.linedashed_vert,fragmentShader:Ot.linedashed_frag},depth:{uniforms:Le([lt.common,lt.displacementmap]),vertexShader:Ot.depth_vert,fragmentShader:Ot.depth_frag},normal:{uniforms:Le([lt.common,lt.bumpmap,lt.normalmap,lt.displacementmap,{opacity:{value:1}}]),vertexShader:Ot.meshnormal_vert,fragmentShader:Ot.meshnormal_frag},sprite:{uniforms:Le([lt.sprite,lt.fog]),vertexShader:Ot.sprite_vert,fragmentShader:Ot.sprite_frag},background:{uniforms:{uvTransform:{value:new kt},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:Ot.background_vert,fragmentShader:Ot.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new kt}},vertexShader:Ot.backgroundCube_vert,fragmentShader:Ot.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:Ot.cube_vert,fragmentShader:Ot.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:Ot.equirect_vert,fragmentShader:Ot.equirect_frag},distanceRGBA:{uniforms:Le([lt.common,lt.displacementmap,{referencePosition:{value:new B},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:Ot.distanceRGBA_vert,fragmentShader:Ot.distanceRGBA_frag},shadow:{uniforms:Le([lt.lights,lt.fog,{color:{value:new It(0)},opacity:{value:1}}]),vertexShader:Ot.shadow_vert,fragmentShader:Ot.shadow_frag}};xn.physical={uniforms:Le([xn.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new kt},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new kt},clearcoatNormalScale:{value:new Pt(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new kt},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new kt},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new kt},sheen:{value:0},sheenColor:{value:new It(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new kt},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new kt},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new kt},transmissionSamplerSize:{value:new Pt},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new kt},attenuationDistance:{value:0},attenuationColor:{value:new It(0)},specularColor:{value:new It(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new kt},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new kt},anisotropyVector:{value:new Pt},anisotropyMap:{value:null},anisotropyMapTransform:{value:new kt}}]),vertexShader:Ot.meshphysical_vert,fragmentShader:Ot.meshphysical_frag};var to={r:0,b:0,g:0},Ei=new Mn,Sv=new ae;function bv(n,t,e,i,s,r,o){let a=new It(0),l=r===!0?0:1,c,d,h=null,p=0,m=null;function v(_){let M=_.isScene===!0?_.background:null;return M&&M.isTexture&&(M=(_.backgroundBlurriness>0?e:t).get(M)),M}function y(_){let M=!1,f=v(_);f===null?g(a,l):f&&f.isColor&&(g(f,1),M=!0);let S=n.xr.getEnvironmentBlendMode();S==="additive"?i.buffers.color.setClear(0,0,0,1,o):S==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||M)&&(i.buffers.depth.setTest(!0),i.buffers.depth.setMask(!0),i.buffers.color.setMask(!0),n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil))}function u(_,M){let f=v(M);f&&(f.isCubeTexture||f.mapping===Zo)?(d===void 0&&(d=new jt(new Oi(1,1,1),new Sn({name:"BackgroundCubeMaterial",uniforms:As(xn.backgroundCube.uniforms),vertexShader:xn.backgroundCube.vertexShader,fragmentShader:xn.backgroundCube.fragmentShader,side:Ue,depthTest:!1,depthWrite:!1,fog:!1})),d.geometry.deleteAttribute("normal"),d.geometry.deleteAttribute("uv"),d.onBeforeRender=function(S,A,T){this.matrixWorld.copyPosition(T.matrixWorld)},Object.defineProperty(d.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(d)),Ei.copy(M.backgroundRotation),Ei.x*=-1,Ei.y*=-1,Ei.z*=-1,f.isCubeTexture&&f.isRenderTargetTexture===!1&&(Ei.y*=-1,Ei.z*=-1),d.material.uniforms.envMap.value=f,d.material.uniforms.flipEnvMap.value=f.isCubeTexture&&f.isRenderTargetTexture===!1?-1:1,d.material.uniforms.backgroundBlurriness.value=M.backgroundBlurriness,d.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,d.material.uniforms.backgroundRotation.value.setFromMatrix4(Sv.makeRotationFromEuler(Ei)),d.material.toneMapped=Jt.getTransfer(f.colorSpace)!==ie,(h!==f||p!==f.version||m!==n.toneMapping)&&(d.material.needsUpdate=!0,h=f,p=f.version,m=n.toneMapping),d.layers.enableAll(),_.unshift(d,d.geometry,d.material,0,0,null)):f&&f.isTexture&&(c===void 0&&(c=new jt(new Po(2,2),new Sn({name:"BackgroundMaterial",uniforms:As(xn.background.uniforms),vertexShader:xn.background.vertexShader,fragmentShader:xn.background.fragmentShader,side:ai,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=f,c.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,c.material.toneMapped=Jt.getTransfer(f.colorSpace)!==ie,f.matrixAutoUpdate===!0&&f.updateMatrix(),c.material.uniforms.uvTransform.value.copy(f.matrix),(h!==f||p!==f.version||m!==n.toneMapping)&&(c.material.needsUpdate=!0,h=f,p=f.version,m=n.toneMapping),c.layers.enableAll(),_.unshift(c,c.geometry,c.material,0,0,null))}function g(_,M){_.getRGB(to,Bu(n)),i.buffers.color.setClear(to.r,to.g,to.b,M,o)}return{getClearColor:function(){return a},setClearColor:function(_,M=1){a.set(_),l=M,g(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(_){l=_,g(a,l)},render:y,addToRenderList:u}}function Ev(n,t){let e=n.getParameter(n.MAX_VERTEX_ATTRIBS),i={},s=p(null),r=s,o=!1;function a(w,R,D,N,H){let G=!1,V=h(N,D,R);r!==V&&(r=V,c(r.object)),G=m(w,N,D,H),G&&v(w,N,D,H),H!==null&&t.update(H,n.ELEMENT_ARRAY_BUFFER),(G||o)&&(o=!1,f(w,R,D,N),H!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(H).buffer))}function l(){return n.createVertexArray()}function c(w){return n.bindVertexArray(w)}function d(w){return n.deleteVertexArray(w)}function h(w,R,D){let N=D.wireframe===!0,H=i[w.id];H===void 0&&(H={},i[w.id]=H);let G=H[R.id];G===void 0&&(G={},H[R.id]=G);let V=G[N];return V===void 0&&(V=p(l()),G[N]=V),V}function p(w){let R=[],D=[],N=[];for(let H=0;H<e;H++)R[H]=0,D[H]=0,N[H]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:R,enabledAttributes:D,attributeDivisors:N,object:w,attributes:{},index:null}}function m(w,R,D,N){let H=r.attributes,G=R.attributes,V=0,Y=D.getAttributes();for(let U in Y)if(Y[U].location>=0){let nt=H[U],ht=G[U];if(ht===void 0&&(U==="instanceMatrix"&&w.instanceMatrix&&(ht=w.instanceMatrix),U==="instanceColor"&&w.instanceColor&&(ht=w.instanceColor)),nt===void 0||nt.attribute!==ht||ht&&nt.data!==ht.data)return!0;V++}return r.attributesNum!==V||r.index!==N}function v(w,R,D,N){let H={},G=R.attributes,V=0,Y=D.getAttributes();for(let U in Y)if(Y[U].location>=0){let nt=G[U];nt===void 0&&(U==="instanceMatrix"&&w.instanceMatrix&&(nt=w.instanceMatrix),U==="instanceColor"&&w.instanceColor&&(nt=w.instanceColor));let ht={};ht.attribute=nt,nt&&nt.data&&(ht.data=nt.data),H[U]=ht,V++}r.attributes=H,r.attributesNum=V,r.index=N}function y(){let w=r.newAttributes;for(let R=0,D=w.length;R<D;R++)w[R]=0}function u(w){g(w,0)}function g(w,R){let D=r.newAttributes,N=r.enabledAttributes,H=r.attributeDivisors;D[w]=1,N[w]===0&&(n.enableVertexAttribArray(w),N[w]=1),H[w]!==R&&(n.vertexAttribDivisor(w,R),H[w]=R)}function _(){let w=r.newAttributes,R=r.enabledAttributes;for(let D=0,N=R.length;D<N;D++)R[D]!==w[D]&&(n.disableVertexAttribArray(D),R[D]=0)}function M(w,R,D,N,H,G,V){V===!0?n.vertexAttribIPointer(w,R,D,H,G):n.vertexAttribPointer(w,R,D,N,H,G)}function f(w,R,D,N){y();let H=N.attributes,G=D.getAttributes(),V=R.defaultAttributeValues;for(let Y in G){let U=G[Y];if(U.location>=0){let j=H[Y];if(j===void 0&&(Y==="instanceMatrix"&&w.instanceMatrix&&(j=w.instanceMatrix),Y==="instanceColor"&&w.instanceColor&&(j=w.instanceColor)),j!==void 0){let nt=j.normalized,ht=j.itemSize,Z=t.get(j);if(Z===void 0)continue;let xt=Z.buffer,X=Z.type,et=Z.bytesPerElement,ut=X===n.INT||X===n.UNSIGNED_INT||j.gpuType===Cc;if(j.isInterleavedBufferAttribute){let dt=j.data,Mt=dt.stride,_t=j.offset;if(dt.isInstancedInterleavedBuffer){for(let zt=0;zt<U.locationSize;zt++)g(U.location+zt,dt.meshPerAttribute);w.isInstancedMesh!==!0&&N._maxInstanceCount===void 0&&(N._maxInstanceCount=dt.meshPerAttribute*dt.count)}else for(let zt=0;zt<U.locationSize;zt++)u(U.location+zt);n.bindBuffer(n.ARRAY_BUFFER,xt);for(let zt=0;zt<U.locationSize;zt++)M(U.location+zt,ht/U.locationSize,X,nt,Mt*et,(_t+ht/U.locationSize*zt)*et,ut)}else{if(j.isInstancedBufferAttribute){for(let dt=0;dt<U.locationSize;dt++)g(U.location+dt,j.meshPerAttribute);w.isInstancedMesh!==!0&&N._maxInstanceCount===void 0&&(N._maxInstanceCount=j.meshPerAttribute*j.count)}else for(let dt=0;dt<U.locationSize;dt++)u(U.location+dt);n.bindBuffer(n.ARRAY_BUFFER,xt);for(let dt=0;dt<U.locationSize;dt++)M(U.location+dt,ht/U.locationSize,X,nt,ht*et,ht/U.locationSize*dt*et,ut)}}else if(V!==void 0){let nt=V[Y];if(nt!==void 0)switch(nt.length){case 2:n.vertexAttrib2fv(U.location,nt);break;case 3:n.vertexAttrib3fv(U.location,nt);break;case 4:n.vertexAttrib4fv(U.location,nt);break;default:n.vertexAttrib1fv(U.location,nt)}}}}_()}function S(){P();for(let w in i){let R=i[w];for(let D in R){let N=R[D];for(let H in N)d(N[H].object),delete N[H];delete R[D]}delete i[w]}}function A(w){if(i[w.id]===void 0)return;let R=i[w.id];for(let D in R){let N=R[D];for(let H in N)d(N[H].object),delete N[H];delete R[D]}delete i[w.id]}function T(w){for(let R in i){let D=i[R];if(D[w.id]===void 0)continue;let N=D[w.id];for(let H in N)d(N[H].object),delete N[H];delete D[w.id]}}function P(){b(),o=!0,r!==s&&(r=s,c(r.object))}function b(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:a,reset:P,resetDefaultState:b,dispose:S,releaseStatesOfGeometry:A,releaseStatesOfProgram:T,initAttributes:y,enableAttribute:u,disableUnusedAttributes:_}}function Av(n,t,e){let i;function s(c){i=c}function r(c,d){n.drawArrays(i,c,d),e.update(d,i,1)}function o(c,d,h){h!==0&&(n.drawArraysInstanced(i,c,d,h),e.update(d,i,h))}function a(c,d,h){if(h===0)return;t.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i,c,0,d,0,h);let m=0;for(let v=0;v<h;v++)m+=d[v];e.update(m,i,1)}function l(c,d,h,p){if(h===0)return;let m=t.get("WEBGL_multi_draw");if(m===null)for(let v=0;v<c.length;v++)o(c[v],d[v],p[v]);else{m.multiDrawArraysInstancedWEBGL(i,c,0,d,0,p,0,h);let v=0;for(let y=0;y<h;y++)v+=d[y];for(let y=0;y<p.length;y++)e.update(v,i,p[y])}}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=a,this.renderMultiDrawInstances=l}function Tv(n,t,e,i){let s;function r(){if(s!==void 0)return s;if(t.has("EXT_texture_filter_anisotropic")===!0){let A=t.get("EXT_texture_filter_anisotropic");s=n.getParameter(A.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(A){return!(A!==ln&&i.convert(A)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(A){let T=A===dr&&(t.has("EXT_color_buffer_half_float")||t.has("EXT_color_buffer_float"));return!(A!==zn&&i.convert(A)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_TYPE)&&A!==Fn&&!T)}function l(A){if(A==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";A="mediump"}return A==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=e.precision!==void 0?e.precision:"highp",d=l(c);d!==c&&(console.warn("THREE.WebGLRenderer:",c,"not supported, using",d,"instead."),c=d);let h=e.logarithmicDepthBuffer===!0,p=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),m=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),v=n.getParameter(n.MAX_TEXTURE_SIZE),y=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),u=n.getParameter(n.MAX_VERTEX_ATTRIBS),g=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),_=n.getParameter(n.MAX_VARYING_VECTORS),M=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),f=m>0,S=n.getParameter(n.MAX_SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:l,textureFormatReadable:o,textureTypeReadable:a,precision:c,logarithmicDepthBuffer:h,maxTextures:p,maxVertexTextures:m,maxTextureSize:v,maxCubemapSize:y,maxAttributes:u,maxVertexUniforms:g,maxVaryings:_,maxFragmentUniforms:M,vertexTextures:f,maxSamples:S}}function Cv(n){let t=this,e=null,i=0,s=!1,r=!1,o=new kn,a=new kt,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(h,p){let m=h.length!==0||p||i!==0||s;return s=p,i=h.length,m},this.beginShadows=function(){r=!0,d(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(h,p){e=d(h,p,0)},this.setState=function(h,p,m){let v=h.clippingPlanes,y=h.clipIntersection,u=h.clipShadows,g=n.get(h);if(!s||v===null||v.length===0||r&&!u)r?d(null):c();else{let _=r?0:i,M=_*4,f=g.clippingState||null;l.value=f,f=d(v,p,M,m);for(let S=0;S!==M;++S)f[S]=e[S];g.clippingState=f,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=_}};function c(){l.value!==e&&(l.value=e,l.needsUpdate=i>0),t.numPlanes=i,t.numIntersection=0}function d(h,p,m,v){let y=h!==null?h.length:0,u=null;if(y!==0){if(u=l.value,v!==!0||u===null){let g=m+y*4,_=p.matrixWorldInverse;a.getNormalMatrix(_),(u===null||u.length<g)&&(u=new Float32Array(g));for(let M=0,f=m;M!==y;++M,f+=4)o.copy(h[M]).applyMatrix4(_,a),o.normal.toArray(u,f),u[f+3]=o.constant}l.value=u,l.needsUpdate=!0}return t.numPlanes=y,t.numIntersection=0,u}}function Rv(n){let t=new WeakMap;function e(o,a){return a===ml?o.mapping=ws:a===gl&&(o.mapping=Ss),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===ml||a===gl)if(t.has(o)){let l=t.get(o).texture;return e(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new jl(l.height);return c.fromEquirectangularTexture(n,o),t.set(o,c),o.addEventListener("dispose",s),e(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=t.get(a);l!==void 0&&(t.delete(a),l.dispose())}function r(){t=new WeakMap}return{get:i,dispose:r}}var Lo=class extends Ro{constructor(t=-1,e=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=t,this.right=e,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.left=t.left,this.right=t.right,this.top=t.top,this.bottom=t.bottom,this.near=t.near,this.far=t.far,this.zoom=t.zoom,this.view=t.view===null?null:Object.assign({},t.view),this}setViewOffset(t,e,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let t=(this.right-this.left)/(2*this.zoom),e=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-t,o=i+t,a=s+e,l=s-e;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,d=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=d*this.view.offsetY,l=a-d*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);return e.object.zoom=this.zoom,e.object.left=this.left,e.object.right=this.right,e.object.top=this.top,e.object.bottom=this.bottom,e.object.near=this.near,e.object.far=this.far,this.view!==null&&(e.object.view=Object.assign({},this.view)),e}},gs=4,Vh=[.125,.215,.35,.446,.526,.582],Ri=20,sl=new Lo,$h=new It,rl=null,ol=0,al=0,ll=!1,Ti=(1+Math.sqrt(5))/2,hs=1/Ti,Wh=[new B(-Ti,hs,0),new B(Ti,hs,0),new B(-hs,0,Ti),new B(hs,0,Ti),new B(0,Ti,-hs),new B(0,Ti,hs),new B(-1,1,-1),new B(1,1,-1),new B(-1,1,1),new B(1,1,1)],No=class{constructor(t){this._renderer=t,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(t,e=0,i=.1,s=100){rl=this._renderer.getRenderTarget(),ol=this._renderer.getActiveCubeFace(),al=this._renderer.getActiveMipmapLevel(),ll=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(t,i,s,r),e>0&&this._blur(r,0,0,e),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(t,e=null){return this._fromTexture(t,e)}fromCubemap(t,e=null){return this._fromTexture(t,e)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Xh(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=qh(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(t){this._lodMax=Math.floor(Math.log2(t)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let t=0;t<this._lodPlanes.length;t++)this._lodPlanes[t].dispose()}_cleanup(t){this._renderer.setRenderTarget(rl,ol,al),this._renderer.xr.enabled=ll,t.scissorTest=!1,eo(t,0,0,t.width,t.height)}_fromTexture(t,e){t.mapping===ws||t.mapping===Ss?this._setSize(t.image.length===0?16:t.image[0].width||t.image[0].image.width):this._setSize(t.image.width/4),rl=this._renderer.getRenderTarget(),ol=this._renderer.getActiveCubeFace(),al=this._renderer.getActiveMipmapLevel(),ll=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;let i=e||this._allocateTargets();return this._textureToCubeUV(t,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let t=3*Math.max(this._cubeSize,112),e=4*this._cubeSize,i={magFilter:an,minFilter:an,generateMipmaps:!1,type:dr,format:ln,colorSpace:di,depthBuffer:!1},s=Gh(t,e,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==t||this._pingPongRenderTarget.height!==e){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Gh(t,e,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=Iv(r)),this._blurMaterial=Pv(r,t,e)}return s}_compileMaterial(t){let e=new jt(this._lodPlanes[0],t);this._renderer.compile(e,sl)}_sceneToCubeUV(t,e,i,s){let a=new Ne(90,1,e,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],d=this._renderer,h=d.autoClear,p=d.toneMapping;d.getClearColor($h),d.toneMapping=ri,d.autoClear=!1;let m=new Ao({name:"PMREM.Background",side:Ue,depthWrite:!1,depthTest:!1}),v=new jt(new Oi,m),y=!1,u=t.background;u?u.isColor&&(m.color.copy(u),t.background=null,y=!0):(m.color.copy($h),y=!0);for(let g=0;g<6;g++){let _=g%3;_===0?(a.up.set(0,l[g],0),a.lookAt(c[g],0,0)):_===1?(a.up.set(0,0,l[g]),a.lookAt(0,c[g],0)):(a.up.set(0,l[g],0),a.lookAt(0,0,c[g]));let M=this._cubeSize;eo(s,_*M,g>2?M:0,M,M),d.setRenderTarget(s),y&&d.render(v,a),d.render(t,a)}v.geometry.dispose(),v.material.dispose(),d.toneMapping=p,d.autoClear=h,t.background=u}_textureToCubeUV(t,e){let i=this._renderer,s=t.mapping===ws||t.mapping===Ss;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=Xh()),this._cubemapMaterial.uniforms.flipEnvMap.value=t.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=qh());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new jt(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=t;let l=this._cubeSize;eo(e,0,0,3*l,2*l),i.setRenderTarget(e),i.render(o,sl)}_applyPMREM(t){let e=this._renderer,i=e.autoClear;e.autoClear=!1;let s=this._lodPlanes.length;for(let r=1;r<s;r++){let o=Math.sqrt(this._sigmas[r]*this._sigmas[r]-this._sigmas[r-1]*this._sigmas[r-1]),a=Wh[(s-r-1)%Wh.length];this._blur(t,r-1,r,o,a)}e.autoClear=i}_blur(t,e,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(t,o,e,i,s,"latitudinal",r),this._halfBlur(o,t,i,i,s,"longitudinal",r)}_halfBlur(t,e,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let d=3,h=new jt(this._lodPlanes[s],c),p=c.uniforms,m=this._sizeLods[i]-1,v=isFinite(r)?Math.PI/(2*m):2*Math.PI/(2*Ri-1),y=r/v,u=isFinite(r)?1+Math.floor(d*y):Ri;u>Ri&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${u} samples when the maximum is set to ${Ri}`);let g=[],_=0;for(let T=0;T<Ri;++T){let P=T/y,b=Math.exp(-P*P/2);g.push(b),T===0?_+=b:T<u&&(_+=2*b)}for(let T=0;T<g.length;T++)g[T]=g[T]/_;p.envMap.value=t.texture,p.samples.value=u,p.weights.value=g,p.latitudinal.value=o==="latitudinal",a&&(p.poleAxis.value=a);let{_lodMax:M}=this;p.dTheta.value=v,p.mipInt.value=M-i;let f=this._sizeLods[s],S=3*f*(s>M-gs?s-M+gs:0),A=4*(this._cubeSize-f);eo(e,S,A,3*f,2*f),l.setRenderTarget(e),l.render(h,sl)}};function Iv(n){let t=[],e=[],i=[],s=n,r=n-gs+1+Vh.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);e.push(a);let l=1/a;o>n-gs?l=Vh[o-n+gs-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),d=-c,h=1+c,p=[d,d,h,d,h,h,d,d,h,h,d,h],m=6,v=6,y=3,u=2,g=1,_=new Float32Array(y*v*m),M=new Float32Array(u*v*m),f=new Float32Array(g*v*m);for(let A=0;A<m;A++){let T=A%3*2/3-1,P=A>2?0:-1,b=[T,P,0,T+2/3,P,0,T+2/3,P+1,0,T,P,0,T+2/3,P+1,0,T,P+1,0];_.set(b,y*v*A),M.set(p,u*v*A);let w=[A,A,A,A,A,A];f.set(w,g*v*A)}let S=new Ee;S.setAttribute("position",new We(_,y)),S.setAttribute("uv",new We(M,u)),S.setAttribute("faceIndex",new We(f,g)),t.push(S),s>gs&&s--}return{lodPlanes:t,sizeLods:e,sigmas:i}}function Gh(n,t,e){let i=new Hn(n,t,e);return i.texture.mapping=Zo,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function eo(n,t,e,i,s){n.viewport.set(t,e,i,s),n.scissor.set(t,e,i,s)}function Pv(n,t,e){let i=new Float32Array(Ri),s=new B(0,1,0);return new Sn({name:"SphericalGaussianBlur",defines:{n:Ri,CUBEUV_TEXEL_WIDTH:1/t,CUBEUV_TEXEL_HEIGHT:1/e,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:Oc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform int samples;
			uniform float weights[ n ];
			uniform bool latitudinal;
			uniform float dTheta;
			uniform float mipInt;
			uniform vec3 poleAxis;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			vec3 getSample( float theta, vec3 axis ) {

				float cosTheta = cos( theta );
				// Rodrigues' axis-angle rotation
				vec3 sampleDirection = vOutputDirection * cosTheta
					+ cross( axis, vOutputDirection ) * sin( theta )
					+ axis * dot( axis, vOutputDirection ) * ( 1.0 - cosTheta );

				return bilinearCubeUV( envMap, sampleDirection, mipInt );

			}

			void main() {

				vec3 axis = latitudinal ? poleAxis : cross( poleAxis, vOutputDirection );

				if ( all( equal( axis, vec3( 0.0 ) ) ) ) {

					axis = vec3( vOutputDirection.z, 0.0, - vOutputDirection.x );

				}

				axis = normalize( axis );

				gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
				gl_FragColor.rgb += weights[ 0 ] * getSample( 0.0, axis );

				for ( int i = 1; i < n; i++ ) {

					if ( i >= samples ) {

						break;

					}

					float theta = dTheta * float( i );
					gl_FragColor.rgb += weights[ i ] * getSample( -1.0 * theta, axis );
					gl_FragColor.rgb += weights[ i ] * getSample( theta, axis );

				}

			}
		`,blending:si,depthTest:!1,depthWrite:!1})}function qh(){return new Sn({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:Oc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:si,depthTest:!1,depthWrite:!1})}function Xh(){return new Sn({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:Oc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:si,depthTest:!1,depthWrite:!1})}function Oc(){return`

		precision mediump float;
		precision mediump int;

		attribute float faceIndex;

		varying vec3 vOutputDirection;

		// RH coordinate system; PMREM face-indexing convention
		vec3 getDirection( vec2 uv, float face ) {

			uv = 2.0 * uv - 1.0;

			vec3 direction = vec3( uv, 1.0 );

			if ( face == 0.0 ) {

				direction = direction.zyx; // ( 1, v, u ) pos x

			} else if ( face == 1.0 ) {

				direction = direction.xzy;
				direction.xz *= -1.0; // ( -u, 1, -v ) pos y

			} else if ( face == 2.0 ) {

				direction.x *= -1.0; // ( -u, v, 1 ) pos z

			} else if ( face == 3.0 ) {

				direction = direction.zyx;
				direction.xz *= -1.0; // ( -1, v, -u ) neg x

			} else if ( face == 4.0 ) {

				direction = direction.xzy;
				direction.xy *= -1.0; // ( -u, -1, v ) neg y

			} else if ( face == 5.0 ) {

				direction.z *= -1.0; // ( u, v, -1 ) neg z

			}

			return direction;

		}

		void main() {

			vOutputDirection = getDirection( uv, faceIndex );
			gl_Position = vec4( position, 1.0 );

		}
	`}function Lv(n){let t=new WeakMap,e=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===ml||l===gl,d=l===ws||l===Ss;if(c||d){let h=t.get(a),p=h!==void 0?h.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==p)return e===null&&(e=new No(n)),h=c?e.fromEquirectangular(a,h):e.fromCubemap(a,h),h.texture.pmremVersion=a.pmremVersion,t.set(a,h),h.texture;if(h!==void 0)return h.texture;{let m=a.image;return c&&m&&m.height>0||d&&m&&s(m)?(e===null&&(e=new No(n)),h=c?e.fromEquirectangular(a):e.fromCubemap(a),h.texture.pmremVersion=a.pmremVersion,t.set(a,h),a.addEventListener("dispose",r),h.texture):null}}}return a}function s(a){let l=0,c=6;for(let d=0;d<c;d++)a[d]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=t.get(l);c!==void 0&&(t.delete(l),c.dispose())}function o(){t=new WeakMap,e!==null&&(e.dispose(),e=null)}return{get:i,dispose:o}}function Nv(n){let t={};function e(i){if(t[i]!==void 0)return t[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return t[i]=s,s}return{has:function(i){return e(i)!==null},init:function(){e("EXT_color_buffer_float"),e("WEBGL_clip_cull_distance"),e("OES_texture_float_linear"),e("EXT_color_buffer_half_float"),e("WEBGL_multisampled_render_to_texture"),e("WEBGL_render_shared_exponent")},get:function(i){let s=e(i);return s===null&&Uc("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function Dv(n,t,e,i){let s={},r=new WeakMap;function o(h){let p=h.target;p.index!==null&&t.remove(p.index);for(let v in p.attributes)t.remove(p.attributes[v]);for(let v in p.morphAttributes){let y=p.morphAttributes[v];for(let u=0,g=y.length;u<g;u++)t.remove(y[u])}p.removeEventListener("dispose",o),delete s[p.id];let m=r.get(p);m&&(t.remove(m),r.delete(p)),i.releaseStatesOfGeometry(p),p.isInstancedBufferGeometry===!0&&delete p._maxInstanceCount,e.memory.geometries--}function a(h,p){return s[p.id]===!0||(p.addEventListener("dispose",o),s[p.id]=!0,e.memory.geometries++),p}function l(h){let p=h.attributes;for(let v in p)t.update(p[v],n.ARRAY_BUFFER);let m=h.morphAttributes;for(let v in m){let y=m[v];for(let u=0,g=y.length;u<g;u++)t.update(y[u],n.ARRAY_BUFFER)}}function c(h){let p=[],m=h.index,v=h.attributes.position,y=0;if(m!==null){let _=m.array;y=m.version;for(let M=0,f=_.length;M<f;M+=3){let S=_[M+0],A=_[M+1],T=_[M+2];p.push(S,A,A,T,T,S)}}else if(v!==void 0){let _=v.array;y=v.version;for(let M=0,f=_.length/3-1;M<f;M+=3){let S=M+0,A=M+1,T=M+2;p.push(S,A,A,T,T,S)}}else return;let u=new(ku(p)?Co:To)(p,1);u.version=y;let g=r.get(h);g&&t.remove(g),r.set(h,u)}function d(h){let p=r.get(h);if(p){let m=h.index;m!==null&&p.version<m.version&&c(h)}else c(h);return r.get(h)}return{get:a,update:l,getWireframeAttribute:d}}function Uv(n,t,e){let i;function s(p){i=p}let r,o;function a(p){r=p.type,o=p.bytesPerElement}function l(p,m){n.drawElements(i,m,r,p*o),e.update(m,i,1)}function c(p,m,v){v!==0&&(n.drawElementsInstanced(i,m,r,p*o,v),e.update(m,i,v))}function d(p,m,v){if(v===0)return;t.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i,m,0,r,p,0,v);let u=0;for(let g=0;g<v;g++)u+=m[g];e.update(u,i,1)}function h(p,m,v,y){if(v===0)return;let u=t.get("WEBGL_multi_draw");if(u===null)for(let g=0;g<p.length;g++)c(p[g]/o,m[g],y[g]);else{u.multiDrawElementsInstancedWEBGL(i,m,0,r,p,0,y,0,v);let g=0;for(let _=0;_<v;_++)g+=m[_];for(let _=0;_<y.length;_++)e.update(g,i,y[_])}}this.setMode=s,this.setIndex=a,this.render=l,this.renderInstances=c,this.renderMultiDraw=d,this.renderMultiDrawInstances=h}function Ov(n){let t={geometries:0,textures:0},e={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(e.calls++,o){case n.TRIANGLES:e.triangles+=a*(r/3);break;case n.LINES:e.lines+=a*(r/2);break;case n.LINE_STRIP:e.lines+=a*(r-1);break;case n.LINE_LOOP:e.lines+=a*r;break;case n.POINTS:e.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){e.calls=0,e.triangles=0,e.points=0,e.lines=0}return{memory:t,render:e,programs:null,autoReset:!0,reset:s,update:i}}function kv(n,t,e){let i=new WeakMap,s=new _e;function r(o,a,l){let c=o.morphTargetInfluences,d=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,h=d!==void 0?d.length:0,p=i.get(a);if(p===void 0||p.count!==h){let b=function(){T.dispose(),i.delete(a),a.removeEventListener("dispose",b)};p!==void 0&&p.texture.dispose();let m=a.morphAttributes.position!==void 0,v=a.morphAttributes.normal!==void 0,y=a.morphAttributes.color!==void 0,u=a.morphAttributes.position||[],g=a.morphAttributes.normal||[],_=a.morphAttributes.color||[],M=0;m===!0&&(M=1),v===!0&&(M=2),y===!0&&(M=3);let f=a.attributes.position.count*M,S=1;f>t.maxTextureSize&&(S=Math.ceil(f/t.maxTextureSize),f=t.maxTextureSize);let A=new Float32Array(f*S*4*h),T=new bo(A,f,S,h);T.type=Fn,T.needsUpdate=!0;let P=M*4;for(let w=0;w<h;w++){let R=u[w],D=g[w],N=_[w],H=f*S*4*w;for(let G=0;G<R.count;G++){let V=G*P;m===!0&&(s.fromBufferAttribute(R,G),A[H+V+0]=s.x,A[H+V+1]=s.y,A[H+V+2]=s.z,A[H+V+3]=0),v===!0&&(s.fromBufferAttribute(D,G),A[H+V+4]=s.x,A[H+V+5]=s.y,A[H+V+6]=s.z,A[H+V+7]=0),y===!0&&(s.fromBufferAttribute(N,G),A[H+V+8]=s.x,A[H+V+9]=s.y,A[H+V+10]=s.z,A[H+V+11]=N.itemSize===4?s.w:1)}}p={count:h,texture:T,size:new Pt(f,S)},i.set(a,p),a.addEventListener("dispose",b)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)l.getUniforms().setValue(n,"morphTexture",o.morphTexture,e);else{let m=0;for(let y=0;y<c.length;y++)m+=c[y];let v=a.morphTargetsRelative?1:1-m;l.getUniforms().setValue(n,"morphTargetBaseInfluence",v),l.getUniforms().setValue(n,"morphTargetInfluences",c)}l.getUniforms().setValue(n,"morphTargetsTexture",p.texture,e),l.getUniforms().setValue(n,"morphTargetsTextureSize",p.size)}return{update:r}}function Fv(n,t,e,i){let s=new WeakMap;function r(l){let c=i.render.frame,d=l.geometry,h=t.get(l,d);if(s.get(h)!==c&&(t.update(h),s.set(h,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(e.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&e.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let p=l.skeleton;s.get(p)!==c&&(p.update(),s.set(p,c))}return h}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),e.remove(c.instanceMatrix),c.instanceColor!==null&&e.remove(c.instanceColor)}return{update:r,dispose:o}}var Do=class extends Ge{constructor(t,e,i,s,r,o,a,l,c,d=xs){if(d!==xs&&d!==Es)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&d===xs&&(i=Ni),i===void 0&&d===Es&&(i=bs),super(null,s,r,o,a,l,d,i,c),this.isDepthTexture=!0,this.image={width:t,height:e},this.magFilter=a!==void 0?a:Je,this.minFilter=l!==void 0?l:Je,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(t){return super.copy(t),this.compareFunction=t.compareFunction,this}toJSON(t){let e=super.toJSON(t);return this.compareFunction!==null&&(e.compareFunction=this.compareFunction),e}},Hu=new Ge,Yh=new Do(1,1),Vu=new bo,$u=new Zl,Wu=new Io,Kh=[],Zh=[],Jh=new Float32Array(16),jh=new Float32Array(9),Qh=new Float32Array(4);function Cs(n,t,e){let i=n[0];if(i<=0||i>0)return n;let s=t*e,r=Kh[s];if(r===void 0&&(r=new Float32Array(s),Kh[s]=r),t!==0){i.toArray(r,0);for(let o=1,a=0;o!==t;++o)a+=e,n[o].toArray(r,a)}return r}function Me(n,t){if(n.length!==t.length)return!1;for(let e=0,i=n.length;e<i;e++)if(n[e]!==t[e])return!1;return!0}function we(n,t){for(let e=0,i=t.length;e<i;e++)n[e]=t[e]}function jo(n,t){let e=Zh[t];e===void 0&&(e=new Int32Array(t),Zh[t]=e);for(let i=0;i!==t;++i)e[i]=n.allocateTextureUnit();return e}function Bv(n,t){let e=this.cache;e[0]!==t&&(n.uniform1f(this.addr,t),e[0]=t)}function zv(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(n.uniform2f(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(Me(e,t))return;n.uniform2fv(this.addr,t),we(e,t)}}function Hv(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(n.uniform3f(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else if(t.r!==void 0)(e[0]!==t.r||e[1]!==t.g||e[2]!==t.b)&&(n.uniform3f(this.addr,t.r,t.g,t.b),e[0]=t.r,e[1]=t.g,e[2]=t.b);else{if(Me(e,t))return;n.uniform3fv(this.addr,t),we(e,t)}}function Vv(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(n.uniform4f(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(Me(e,t))return;n.uniform4fv(this.addr,t),we(e,t)}}function $v(n,t){let e=this.cache,i=t.elements;if(i===void 0){if(Me(e,t))return;n.uniformMatrix2fv(this.addr,!1,t),we(e,t)}else{if(Me(e,i))return;Qh.set(i),n.uniformMatrix2fv(this.addr,!1,Qh),we(e,i)}}function Wv(n,t){let e=this.cache,i=t.elements;if(i===void 0){if(Me(e,t))return;n.uniformMatrix3fv(this.addr,!1,t),we(e,t)}else{if(Me(e,i))return;jh.set(i),n.uniformMatrix3fv(this.addr,!1,jh),we(e,i)}}function Gv(n,t){let e=this.cache,i=t.elements;if(i===void 0){if(Me(e,t))return;n.uniformMatrix4fv(this.addr,!1,t),we(e,t)}else{if(Me(e,i))return;Jh.set(i),n.uniformMatrix4fv(this.addr,!1,Jh),we(e,i)}}function qv(n,t){let e=this.cache;e[0]!==t&&(n.uniform1i(this.addr,t),e[0]=t)}function Xv(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(n.uniform2i(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(Me(e,t))return;n.uniform2iv(this.addr,t),we(e,t)}}function Yv(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(n.uniform3i(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(Me(e,t))return;n.uniform3iv(this.addr,t),we(e,t)}}function Kv(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(n.uniform4i(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(Me(e,t))return;n.uniform4iv(this.addr,t),we(e,t)}}function Zv(n,t){let e=this.cache;e[0]!==t&&(n.uniform1ui(this.addr,t),e[0]=t)}function Jv(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(n.uniform2ui(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(Me(e,t))return;n.uniform2uiv(this.addr,t),we(e,t)}}function jv(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(n.uniform3ui(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(Me(e,t))return;n.uniform3uiv(this.addr,t),we(e,t)}}function Qv(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(n.uniform4ui(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(Me(e,t))return;n.uniform4uiv(this.addr,t),we(e,t)}}function ty(n,t,e){let i=this.cache,s=e.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r;this.type===n.SAMPLER_2D_SHADOW?(Yh.compareFunction=Ou,r=Yh):r=Hu,e.setTexture2D(t||r,s)}function ey(n,t,e){let i=this.cache,s=e.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),e.setTexture3D(t||$u,s)}function ny(n,t,e){let i=this.cache,s=e.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),e.setTextureCube(t||Wu,s)}function iy(n,t,e){let i=this.cache,s=e.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),e.setTexture2DArray(t||Vu,s)}function sy(n){switch(n){case 5126:return Bv;case 35664:return zv;case 35665:return Hv;case 35666:return Vv;case 35674:return $v;case 35675:return Wv;case 35676:return Gv;case 5124:case 35670:return qv;case 35667:case 35671:return Xv;case 35668:case 35672:return Yv;case 35669:case 35673:return Kv;case 5125:return Zv;case 36294:return Jv;case 36295:return jv;case 36296:return Qv;case 35678:case 36198:case 36298:case 36306:case 35682:return ty;case 35679:case 36299:case 36307:return ey;case 35680:case 36300:case 36308:case 36293:return ny;case 36289:case 36303:case 36311:case 36292:return iy}}function ry(n,t){n.uniform1fv(this.addr,t)}function oy(n,t){let e=Cs(t,this.size,2);n.uniform2fv(this.addr,e)}function ay(n,t){let e=Cs(t,this.size,3);n.uniform3fv(this.addr,e)}function ly(n,t){let e=Cs(t,this.size,4);n.uniform4fv(this.addr,e)}function cy(n,t){let e=Cs(t,this.size,4);n.uniformMatrix2fv(this.addr,!1,e)}function dy(n,t){let e=Cs(t,this.size,9);n.uniformMatrix3fv(this.addr,!1,e)}function hy(n,t){let e=Cs(t,this.size,16);n.uniformMatrix4fv(this.addr,!1,e)}function uy(n,t){n.uniform1iv(this.addr,t)}function fy(n,t){n.uniform2iv(this.addr,t)}function py(n,t){n.uniform3iv(this.addr,t)}function my(n,t){n.uniform4iv(this.addr,t)}function gy(n,t){n.uniform1uiv(this.addr,t)}function vy(n,t){n.uniform2uiv(this.addr,t)}function yy(n,t){n.uniform3uiv(this.addr,t)}function xy(n,t){n.uniform4uiv(this.addr,t)}function _y(n,t,e){let i=this.cache,s=t.length,r=jo(e,s);Me(i,r)||(n.uniform1iv(this.addr,r),we(i,r));for(let o=0;o!==s;++o)e.setTexture2D(t[o]||Hu,r[o])}function My(n,t,e){let i=this.cache,s=t.length,r=jo(e,s);Me(i,r)||(n.uniform1iv(this.addr,r),we(i,r));for(let o=0;o!==s;++o)e.setTexture3D(t[o]||$u,r[o])}function wy(n,t,e){let i=this.cache,s=t.length,r=jo(e,s);Me(i,r)||(n.uniform1iv(this.addr,r),we(i,r));for(let o=0;o!==s;++o)e.setTextureCube(t[o]||Wu,r[o])}function Sy(n,t,e){let i=this.cache,s=t.length,r=jo(e,s);Me(i,r)||(n.uniform1iv(this.addr,r),we(i,r));for(let o=0;o!==s;++o)e.setTexture2DArray(t[o]||Vu,r[o])}function by(n){switch(n){case 5126:return ry;case 35664:return oy;case 35665:return ay;case 35666:return ly;case 35674:return cy;case 35675:return dy;case 35676:return hy;case 5124:case 35670:return uy;case 35667:case 35671:return fy;case 35668:case 35672:return py;case 35669:case 35673:return my;case 5125:return gy;case 36294:return vy;case 36295:return yy;case 36296:return xy;case 35678:case 36198:case 36298:case 36306:case 35682:return _y;case 35679:case 36299:case 36307:return My;case 35680:case 36300:case 36308:case 36293:return wy;case 36289:case 36303:case 36311:case 36292:return Sy}}var Ql=class{constructor(t,e,i){this.id=t,this.addr=i,this.cache=[],this.type=e.type,this.setValue=sy(e.type)}},tc=class{constructor(t,e,i){this.id=t,this.addr=i,this.cache=[],this.type=e.type,this.size=e.size,this.setValue=by(e.type)}},ec=class{constructor(t){this.id=t,this.seq=[],this.map={}}setValue(t,e,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(t,e[a.id],i)}}},cl=/(\w+)(\])?(\[|\.)?/g;function tu(n,t){n.seq.push(t),n.map[t.id]=t}function Ey(n,t,e){let i=n.name,s=i.length;for(cl.lastIndex=0;;){let r=cl.exec(i),o=cl.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){tu(e,c===void 0?new Ql(a,n,t):new tc(a,n,t));break}else{let h=e.map[a];h===void 0&&(h=new ec(a),tu(e,h)),e=h}}}var Ms=class{constructor(t,e){this.seq=[],this.map={};let i=t.getProgramParameter(e,t.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=t.getActiveUniform(e,s),o=t.getUniformLocation(e,r.name);Ey(r,o,this)}}setValue(t,e,i,s){let r=this.map[e];r!==void 0&&r.setValue(t,i,s)}setOptional(t,e,i){let s=e[i];s!==void 0&&this.setValue(t,i,s)}static upload(t,e,i,s){for(let r=0,o=e.length;r!==o;++r){let a=e[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(t,l.value,s)}}static seqWithValue(t,e){let i=[];for(let s=0,r=t.length;s!==r;++s){let o=t[s];o.id in e&&i.push(o)}return i}};function eu(n,t,e){let i=n.createShader(t);return n.shaderSource(i,e),n.compileShader(i),i}var Ay=37297,Ty=0;function Cy(n,t){let e=n.split(`
`),i=[],s=Math.max(t-6,0),r=Math.min(t+6,e.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===t?">":" "} ${a}: ${e[o]}`)}return i.join(`
`)}function Ry(n){let t=Jt.getPrimaries(Jt.workingColorSpace),e=Jt.getPrimaries(n),i;switch(t===e?i="":t===_o&&e===xo?i="LinearDisplayP3ToLinearSRGB":t===xo&&e===_o&&(i="LinearSRGBToLinearDisplayP3"),n){case di:case Jo:return[i,"LinearTransferOETF"];case yn:case Dc:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function nu(n,t,e){let i=n.getShaderParameter(t,n.COMPILE_STATUS),s=n.getShaderInfoLog(t).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return e.toUpperCase()+`

`+s+`

`+Cy(n.getShaderSource(t),o)}else return s}function Iy(n,t){let e=Ry(t);return`vec4 ${n}( vec4 value ) { return ${e[0]}( ${e[1]}( value ) ); }`}function Py(n,t){let e;switch(t){case im:e="Linear";break;case sm:e="Reinhard";break;case rm:e="OptimizedCineon";break;case om:e="ACESFilmic";break;case lm:e="AgX";break;case cm:e="Neutral";break;case am:e="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",t),e="Linear"}return"vec3 "+n+"( vec3 color ) { return "+e+"ToneMapping( color ); }"}function Ly(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",n.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(Qs).join(`
`)}function Ny(n){let t=[];for(let e in n){let i=n[e];i!==!1&&t.push("#define "+e+" "+i)}return t.join(`
`)}function Dy(n,t){let e={},i=n.getProgramParameter(t,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(t,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),e[o]={type:r.type,location:n.getAttribLocation(t,o),locationSize:a}}return e}function Qs(n){return n!==""}function iu(n,t){let e=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,e).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows)}function su(n,t){return n.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}var Uy=/^[ \t]*#include +<([\w\d./]+)>/gm;function nc(n){return n.replace(Uy,ky)}var Oy=new Map;function ky(n,t){let e=Ot[t];if(e===void 0){let i=Oy.get(t);if(i!==void 0)e=Ot[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',t,i);else throw new Error("Can not resolve #include <"+t+">")}return nc(e)}var Fy=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function ru(n){return n.replace(Fy,By)}function By(n,t,e,i){let s="";for(let r=parseInt(t);r<parseInt(e);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function ou(n){let t=`precision ${n.precision} float;
	precision ${n.precision} int;
	precision ${n.precision} sampler2D;
	precision ${n.precision} samplerCube;
	precision ${n.precision} sampler3D;
	precision ${n.precision} sampler2DArray;
	precision ${n.precision} sampler2DShadow;
	precision ${n.precision} samplerCubeShadow;
	precision ${n.precision} sampler2DArrayShadow;
	precision ${n.precision} isampler2D;
	precision ${n.precision} isampler3D;
	precision ${n.precision} isamplerCube;
	precision ${n.precision} isampler2DArray;
	precision ${n.precision} usampler2D;
	precision ${n.precision} usampler3D;
	precision ${n.precision} usamplerCube;
	precision ${n.precision} usampler2DArray;
	`;return n.precision==="highp"?t+=`
#define HIGH_PRECISION`:n.precision==="mediump"?t+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(t+=`
#define LOW_PRECISION`),t}function zy(n){let t="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===wu?t="SHADOWMAP_TYPE_PCF":n.shadowMapType===Rp?t="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===On&&(t="SHADOWMAP_TYPE_VSM"),t}function Hy(n){let t="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case ws:case Ss:t="ENVMAP_TYPE_CUBE";break;case Zo:t="ENVMAP_TYPE_CUBE_UV";break}return t}function Vy(n){let t="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case Ss:t="ENVMAP_MODE_REFRACTION";break}return t}function $y(n){let t="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case Su:t="ENVMAP_BLENDING_MULTIPLY";break;case em:t="ENVMAP_BLENDING_MIX";break;case nm:t="ENVMAP_BLENDING_ADD";break}return t}function Wy(n){let t=n.envMapCubeUVHeight;if(t===null)return null;let e=Math.log2(t)-2,i=1/t;return{texelWidth:1/(3*Math.max(Math.pow(2,e),7*16)),texelHeight:i,maxMip:e}}function Gy(n,t,e,i){let s=n.getContext(),r=e.defines,o=e.vertexShader,a=e.fragmentShader,l=zy(e),c=Hy(e),d=Vy(e),h=$y(e),p=Wy(e),m=Ly(e),v=Ny(r),y=s.createProgram(),u,g,_=e.glslVersion?"#version "+e.glslVersion+`
`:"";e.isRawShaderMaterial?(u=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,v].filter(Qs).join(`
`),u.length>0&&(u+=`
`),g=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,v].filter(Qs).join(`
`),g.length>0&&(g+=`
`)):(u=[ou(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,v,e.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",e.batching?"#define USE_BATCHING":"",e.batchingColor?"#define USE_BATCHING_COLOR":"",e.instancing?"#define USE_INSTANCING":"",e.instancingColor?"#define USE_INSTANCING_COLOR":"",e.instancingMorph?"#define USE_INSTANCING_MORPH":"",e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.map?"#define USE_MAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+d:"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.displacementMap?"#define USE_DISPLACEMENTMAP":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.mapUv?"#define MAP_UV "+e.mapUv:"",e.alphaMapUv?"#define ALPHAMAP_UV "+e.alphaMapUv:"",e.lightMapUv?"#define LIGHTMAP_UV "+e.lightMapUv:"",e.aoMapUv?"#define AOMAP_UV "+e.aoMapUv:"",e.emissiveMapUv?"#define EMISSIVEMAP_UV "+e.emissiveMapUv:"",e.bumpMapUv?"#define BUMPMAP_UV "+e.bumpMapUv:"",e.normalMapUv?"#define NORMALMAP_UV "+e.normalMapUv:"",e.displacementMapUv?"#define DISPLACEMENTMAP_UV "+e.displacementMapUv:"",e.metalnessMapUv?"#define METALNESSMAP_UV "+e.metalnessMapUv:"",e.roughnessMapUv?"#define ROUGHNESSMAP_UV "+e.roughnessMapUv:"",e.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+e.anisotropyMapUv:"",e.clearcoatMapUv?"#define CLEARCOATMAP_UV "+e.clearcoatMapUv:"",e.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+e.clearcoatNormalMapUv:"",e.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+e.clearcoatRoughnessMapUv:"",e.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+e.iridescenceMapUv:"",e.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+e.iridescenceThicknessMapUv:"",e.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+e.sheenColorMapUv:"",e.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+e.sheenRoughnessMapUv:"",e.specularMapUv?"#define SPECULARMAP_UV "+e.specularMapUv:"",e.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+e.specularColorMapUv:"",e.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+e.specularIntensityMapUv:"",e.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+e.transmissionMapUv:"",e.thicknessMapUv?"#define THICKNESSMAP_UV "+e.thicknessMapUv:"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexColors?"#define USE_COLOR":"",e.vertexAlphas?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.flatShading?"#define FLAT_SHADED":"",e.skinning?"#define USE_SKINNING":"",e.morphTargets?"#define USE_MORPHTARGETS":"",e.morphNormals&&e.flatShading===!1?"#define USE_MORPHNORMALS":"",e.morphColors?"#define USE_MORPHCOLORS":"",e.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+e.morphTextureStride:"",e.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+e.morphTargetsCount:"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+l:"",e.sizeAttenuation?"#define USE_SIZEATTENUATION":"",e.numLightProbes>0?"#define USE_LIGHT_PROBES":"",e.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Qs).join(`
`),g=[ou(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,v,e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",e.map?"#define USE_MAP":"",e.matcap?"#define USE_MATCAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+c:"",e.envMap?"#define "+d:"",e.envMap?"#define "+h:"",p?"#define CUBEUV_TEXEL_WIDTH "+p.texelWidth:"",p?"#define CUBEUV_TEXEL_HEIGHT "+p.texelHeight:"",p?"#define CUBEUV_MAX_MIP "+p.maxMip+".0":"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoat?"#define USE_CLEARCOAT":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.dispersion?"#define USE_DISPERSION":"",e.iridescence?"#define USE_IRIDESCENCE":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaTest?"#define USE_ALPHATEST":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.sheen?"#define USE_SHEEN":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexColors||e.instancingColor||e.batchingColor?"#define USE_COLOR":"",e.vertexAlphas?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.gradientMap?"#define USE_GRADIENTMAP":"",e.flatShading?"#define FLAT_SHADED":"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+l:"",e.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",e.numLightProbes>0?"#define USE_LIGHT_PROBES":"",e.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",e.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",e.toneMapping!==ri?"#define TONE_MAPPING":"",e.toneMapping!==ri?Ot.tonemapping_pars_fragment:"",e.toneMapping!==ri?Py("toneMapping",e.toneMapping):"",e.dithering?"#define DITHERING":"",e.opaque?"#define OPAQUE":"",Ot.colorspace_pars_fragment,Iy("linearToOutputTexel",e.outputColorSpace),e.useDepthPacking?"#define DEPTH_PACKING "+e.depthPacking:"",`
`].filter(Qs).join(`
`)),o=nc(o),o=iu(o,e),o=su(o,e),a=nc(a),a=iu(a,e),a=su(a,e),o=ru(o),a=ru(a),e.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,u=[m,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+u,g=["#define varying in",e.glslVersion===wh?"":"layout(location = 0) out highp vec4 pc_fragColor;",e.glslVersion===wh?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+g);let M=_+u+o,f=_+g+a,S=eu(s,s.VERTEX_SHADER,M),A=eu(s,s.FRAGMENT_SHADER,f);s.attachShader(y,S),s.attachShader(y,A),e.index0AttributeName!==void 0?s.bindAttribLocation(y,0,e.index0AttributeName):e.morphTargets===!0&&s.bindAttribLocation(y,0,"position"),s.linkProgram(y);function T(R){if(n.debug.checkShaderErrors){let D=s.getProgramInfoLog(y).trim(),N=s.getShaderInfoLog(S).trim(),H=s.getShaderInfoLog(A).trim(),G=!0,V=!0;if(s.getProgramParameter(y,s.LINK_STATUS)===!1)if(G=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,y,S,A);else{let Y=nu(s,S,"vertex"),U=nu(s,A,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(y,s.VALIDATE_STATUS)+`

Material Name: `+R.name+`
Material Type: `+R.type+`

Program Info Log: `+D+`
`+Y+`
`+U)}else D!==""?console.warn("THREE.WebGLProgram: Program Info Log:",D):(N===""||H==="")&&(V=!1);V&&(R.diagnostics={runnable:G,programLog:D,vertexShader:{log:N,prefix:u},fragmentShader:{log:H,prefix:g}})}s.deleteShader(S),s.deleteShader(A),P=new Ms(s,y),b=Dy(s,y)}let P;this.getUniforms=function(){return P===void 0&&T(this),P};let b;this.getAttributes=function(){return b===void 0&&T(this),b};let w=e.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return w===!1&&(w=s.getProgramParameter(y,Ay)),w},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(y),this.program=void 0},this.type=e.shaderType,this.name=e.shaderName,this.id=Ty++,this.cacheKey=t,this.usedTimes=1,this.program=y,this.vertexShader=S,this.fragmentShader=A,this}var qy=0,ic=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(t){let e=t.vertexShader,i=t.fragmentShader,s=this._getShaderStage(e),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(t);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(t){let e=this.materialCache.get(t);for(let i of e)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(t),this}getVertexShaderID(t){return this._getShaderStage(t.vertexShader).id}getFragmentShaderID(t){return this._getShaderStage(t.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(t){let e=this.materialCache,i=e.get(t);return i===void 0&&(i=new Set,e.set(t,i)),i}_getShaderStage(t){let e=this.shaderCache,i=e.get(t);return i===void 0&&(i=new sc(t),e.set(t,i)),i}},sc=class{constructor(t){this.id=qy++,this.code=t,this.usedTimes=0}};function Xy(n,t,e,i,s,r,o){let a=new Eo,l=new ic,c=new Set,d=[],h=s.logarithmicDepthBuffer,p=s.vertexTextures,m=s.precision,v={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function y(b){return c.add(b),b===0?"uv":`uv${b}`}function u(b,w,R,D,N){let H=D.fog,G=N.geometry,V=b.isMeshStandardMaterial?D.environment:null,Y=(b.isMeshStandardMaterial?e:t).get(b.envMap||V),U=Y&&Y.mapping===Zo?Y.image.height:null,j=v[b.type];b.precision!==null&&(m=s.getMaxPrecision(b.precision),m!==b.precision&&console.warn("THREE.WebGLProgram.getParameters:",b.precision,"not supported, using",m,"instead."));let nt=G.morphAttributes.position||G.morphAttributes.normal||G.morphAttributes.color,ht=nt!==void 0?nt.length:0,Z=0;G.morphAttributes.position!==void 0&&(Z=1),G.morphAttributes.normal!==void 0&&(Z=2),G.morphAttributes.color!==void 0&&(Z=3);let xt,X,et,ut;if(j){let Wt=xn[j];xt=Wt.vertexShader,X=Wt.fragmentShader}else xt=b.vertexShader,X=b.fragmentShader,l.update(b),et=l.getVertexShaderID(b),ut=l.getFragmentShaderID(b);let dt=n.getRenderTarget(),Mt=N.isInstancedMesh===!0,_t=N.isBatchedMesh===!0,zt=!!b.map,le=!!b.matcap,L=!!Y,fe=!!b.aoMap,Kt=!!b.lightMap,Qt=!!b.bumpMap,St=!!b.normalMap,pe=!!b.displacementMap,Lt=!!b.emissiveMap,Dt=!!b.metalnessMap,I=!!b.roughnessMap,E=b.anisotropy>0,q=b.clearcoat>0,tt=b.dispersion>0,it=b.iridescence>0,Q=b.sheen>0,bt=b.transmission>0,ct=E&&!!b.anisotropyMap,mt=q&&!!b.clearcoatMap,Ut=q&&!!b.clearcoatNormalMap,st=q&&!!b.clearcoatRoughnessMap,pt=it&&!!b.iridescenceMap,Ht=it&&!!b.iridescenceThicknessMap,Rt=Q&&!!b.sheenColorMap,gt=Q&&!!b.sheenRoughnessMap,Nt=!!b.specularMap,Bt=!!b.specularColorMap,oe=!!b.specularIntensityMap,O=bt&&!!b.transmissionMap,rt=bt&&!!b.thicknessMap,K=!!b.gradientMap,J=!!b.alphaMap,at=b.alphaTest>0,At=!!b.alphaHash,$t=!!b.extensions,me=ri;b.toneMapped&&(dt===null||dt.isXRRenderTarget===!0)&&(me=n.toneMapping);let Ae={shaderID:j,shaderType:b.type,shaderName:b.name,vertexShader:xt,fragmentShader:X,defines:b.defines,customVertexShaderID:et,customFragmentShaderID:ut,isRawShaderMaterial:b.isRawShaderMaterial===!0,glslVersion:b.glslVersion,precision:m,batching:_t,batchingColor:_t&&N._colorsTexture!==null,instancing:Mt,instancingColor:Mt&&N.instanceColor!==null,instancingMorph:Mt&&N.morphTexture!==null,supportsVertexTextures:p,outputColorSpace:dt===null?n.outputColorSpace:dt.isXRRenderTarget===!0?dt.texture.colorSpace:di,alphaToCoverage:!!b.alphaToCoverage,map:zt,matcap:le,envMap:L,envMapMode:L&&Y.mapping,envMapCubeUVHeight:U,aoMap:fe,lightMap:Kt,bumpMap:Qt,normalMap:St,displacementMap:p&&pe,emissiveMap:Lt,normalMapObjectSpace:St&&b.normalMapType===fm,normalMapTangentSpace:St&&b.normalMapType===Uu,metalnessMap:Dt,roughnessMap:I,anisotropy:E,anisotropyMap:ct,clearcoat:q,clearcoatMap:mt,clearcoatNormalMap:Ut,clearcoatRoughnessMap:st,dispersion:tt,iridescence:it,iridescenceMap:pt,iridescenceThicknessMap:Ht,sheen:Q,sheenColorMap:Rt,sheenRoughnessMap:gt,specularMap:Nt,specularColorMap:Bt,specularIntensityMap:oe,transmission:bt,transmissionMap:O,thicknessMap:rt,gradientMap:K,opaque:b.transparent===!1&&b.blending===ys&&b.alphaToCoverage===!1,alphaMap:J,alphaTest:at,alphaHash:At,combine:b.combine,mapUv:zt&&y(b.map.channel),aoMapUv:fe&&y(b.aoMap.channel),lightMapUv:Kt&&y(b.lightMap.channel),bumpMapUv:Qt&&y(b.bumpMap.channel),normalMapUv:St&&y(b.normalMap.channel),displacementMapUv:pe&&y(b.displacementMap.channel),emissiveMapUv:Lt&&y(b.emissiveMap.channel),metalnessMapUv:Dt&&y(b.metalnessMap.channel),roughnessMapUv:I&&y(b.roughnessMap.channel),anisotropyMapUv:ct&&y(b.anisotropyMap.channel),clearcoatMapUv:mt&&y(b.clearcoatMap.channel),clearcoatNormalMapUv:Ut&&y(b.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:st&&y(b.clearcoatRoughnessMap.channel),iridescenceMapUv:pt&&y(b.iridescenceMap.channel),iridescenceThicknessMapUv:Ht&&y(b.iridescenceThicknessMap.channel),sheenColorMapUv:Rt&&y(b.sheenColorMap.channel),sheenRoughnessMapUv:gt&&y(b.sheenRoughnessMap.channel),specularMapUv:Nt&&y(b.specularMap.channel),specularColorMapUv:Bt&&y(b.specularColorMap.channel),specularIntensityMapUv:oe&&y(b.specularIntensityMap.channel),transmissionMapUv:O&&y(b.transmissionMap.channel),thicknessMapUv:rt&&y(b.thicknessMap.channel),alphaMapUv:J&&y(b.alphaMap.channel),vertexTangents:!!G.attributes.tangent&&(St||E),vertexColors:b.vertexColors,vertexAlphas:b.vertexColors===!0&&!!G.attributes.color&&G.attributes.color.itemSize===4,pointsUvs:N.isPoints===!0&&!!G.attributes.uv&&(zt||J),fog:!!H,useFog:b.fog===!0,fogExp2:!!H&&H.isFogExp2,flatShading:b.flatShading===!0,sizeAttenuation:b.sizeAttenuation===!0,logarithmicDepthBuffer:h,skinning:N.isSkinnedMesh===!0,morphTargets:G.morphAttributes.position!==void 0,morphNormals:G.morphAttributes.normal!==void 0,morphColors:G.morphAttributes.color!==void 0,morphTargetsCount:ht,morphTextureStride:Z,numDirLights:w.directional.length,numPointLights:w.point.length,numSpotLights:w.spot.length,numSpotLightMaps:w.spotLightMap.length,numRectAreaLights:w.rectArea.length,numHemiLights:w.hemi.length,numDirLightShadows:w.directionalShadowMap.length,numPointLightShadows:w.pointShadowMap.length,numSpotLightShadows:w.spotShadowMap.length,numSpotLightShadowsWithMaps:w.numSpotLightShadowsWithMaps,numLightProbes:w.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:b.dithering,shadowMapEnabled:n.shadowMap.enabled&&R.length>0,shadowMapType:n.shadowMap.type,toneMapping:me,decodeVideoTexture:zt&&b.map.isVideoTexture===!0&&Jt.getTransfer(b.map.colorSpace)===ie,premultipliedAlpha:b.premultipliedAlpha,doubleSided:b.side===on,flipSided:b.side===Ue,useDepthPacking:b.depthPacking>=0,depthPacking:b.depthPacking||0,index0AttributeName:b.index0AttributeName,extensionClipCullDistance:$t&&b.extensions.clipCullDistance===!0&&i.has("WEBGL_clip_cull_distance"),extensionMultiDraw:($t&&b.extensions.multiDraw===!0||_t)&&i.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:b.customProgramCacheKey()};return Ae.vertexUv1s=c.has(1),Ae.vertexUv2s=c.has(2),Ae.vertexUv3s=c.has(3),c.clear(),Ae}function g(b){let w=[];if(b.shaderID?w.push(b.shaderID):(w.push(b.customVertexShaderID),w.push(b.customFragmentShaderID)),b.defines!==void 0)for(let R in b.defines)w.push(R),w.push(b.defines[R]);return b.isRawShaderMaterial===!1&&(_(w,b),M(w,b),w.push(n.outputColorSpace)),w.push(b.customProgramCacheKey),w.join()}function _(b,w){b.push(w.precision),b.push(w.outputColorSpace),b.push(w.envMapMode),b.push(w.envMapCubeUVHeight),b.push(w.mapUv),b.push(w.alphaMapUv),b.push(w.lightMapUv),b.push(w.aoMapUv),b.push(w.bumpMapUv),b.push(w.normalMapUv),b.push(w.displacementMapUv),b.push(w.emissiveMapUv),b.push(w.metalnessMapUv),b.push(w.roughnessMapUv),b.push(w.anisotropyMapUv),b.push(w.clearcoatMapUv),b.push(w.clearcoatNormalMapUv),b.push(w.clearcoatRoughnessMapUv),b.push(w.iridescenceMapUv),b.push(w.iridescenceThicknessMapUv),b.push(w.sheenColorMapUv),b.push(w.sheenRoughnessMapUv),b.push(w.specularMapUv),b.push(w.specularColorMapUv),b.push(w.specularIntensityMapUv),b.push(w.transmissionMapUv),b.push(w.thicknessMapUv),b.push(w.combine),b.push(w.fogExp2),b.push(w.sizeAttenuation),b.push(w.morphTargetsCount),b.push(w.morphAttributeCount),b.push(w.numDirLights),b.push(w.numPointLights),b.push(w.numSpotLights),b.push(w.numSpotLightMaps),b.push(w.numHemiLights),b.push(w.numRectAreaLights),b.push(w.numDirLightShadows),b.push(w.numPointLightShadows),b.push(w.numSpotLightShadows),b.push(w.numSpotLightShadowsWithMaps),b.push(w.numLightProbes),b.push(w.shadowMapType),b.push(w.toneMapping),b.push(w.numClippingPlanes),b.push(w.numClipIntersection),b.push(w.depthPacking)}function M(b,w){a.disableAll(),w.supportsVertexTextures&&a.enable(0),w.instancing&&a.enable(1),w.instancingColor&&a.enable(2),w.instancingMorph&&a.enable(3),w.matcap&&a.enable(4),w.envMap&&a.enable(5),w.normalMapObjectSpace&&a.enable(6),w.normalMapTangentSpace&&a.enable(7),w.clearcoat&&a.enable(8),w.iridescence&&a.enable(9),w.alphaTest&&a.enable(10),w.vertexColors&&a.enable(11),w.vertexAlphas&&a.enable(12),w.vertexUv1s&&a.enable(13),w.vertexUv2s&&a.enable(14),w.vertexUv3s&&a.enable(15),w.vertexTangents&&a.enable(16),w.anisotropy&&a.enable(17),w.alphaHash&&a.enable(18),w.batching&&a.enable(19),w.dispersion&&a.enable(20),w.batchingColor&&a.enable(21),b.push(a.mask),a.disableAll(),w.fog&&a.enable(0),w.useFog&&a.enable(1),w.flatShading&&a.enable(2),w.logarithmicDepthBuffer&&a.enable(3),w.skinning&&a.enable(4),w.morphTargets&&a.enable(5),w.morphNormals&&a.enable(6),w.morphColors&&a.enable(7),w.premultipliedAlpha&&a.enable(8),w.shadowMapEnabled&&a.enable(9),w.doubleSided&&a.enable(10),w.flipSided&&a.enable(11),w.useDepthPacking&&a.enable(12),w.dithering&&a.enable(13),w.transmission&&a.enable(14),w.sheen&&a.enable(15),w.opaque&&a.enable(16),w.pointsUvs&&a.enable(17),w.decodeVideoTexture&&a.enable(18),w.alphaToCoverage&&a.enable(19),b.push(a.mask)}function f(b){let w=v[b.type],R;if(w){let D=xn[w];R=Fm.clone(D.uniforms)}else R=b.uniforms;return R}function S(b,w){let R;for(let D=0,N=d.length;D<N;D++){let H=d[D];if(H.cacheKey===w){R=H,++R.usedTimes;break}}return R===void 0&&(R=new Gy(n,w,b,r),d.push(R)),R}function A(b){if(--b.usedTimes===0){let w=d.indexOf(b);d[w]=d[d.length-1],d.pop(),b.destroy()}}function T(b){l.remove(b)}function P(){l.dispose()}return{getParameters:u,getProgramCacheKey:g,getUniforms:f,acquireProgram:S,releaseProgram:A,releaseShaderCache:T,programs:d,dispose:P}}function Yy(){let n=new WeakMap;function t(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function e(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:t,remove:e,update:i,dispose:s}}function Ky(n,t){return n.groupOrder!==t.groupOrder?n.groupOrder-t.groupOrder:n.renderOrder!==t.renderOrder?n.renderOrder-t.renderOrder:n.material.id!==t.material.id?n.material.id-t.material.id:n.z!==t.z?n.z-t.z:n.id-t.id}function au(n,t){return n.groupOrder!==t.groupOrder?n.groupOrder-t.groupOrder:n.renderOrder!==t.renderOrder?n.renderOrder-t.renderOrder:n.z!==t.z?t.z-n.z:n.id-t.id}function lu(){let n=[],t=0,e=[],i=[],s=[];function r(){t=0,e.length=0,i.length=0,s.length=0}function o(h,p,m,v,y,u){let g=n[t];return g===void 0?(g={id:h.id,object:h,geometry:p,material:m,groupOrder:v,renderOrder:h.renderOrder,z:y,group:u},n[t]=g):(g.id=h.id,g.object=h,g.geometry=p,g.material=m,g.groupOrder=v,g.renderOrder=h.renderOrder,g.z=y,g.group=u),t++,g}function a(h,p,m,v,y,u){let g=o(h,p,m,v,y,u);m.transmission>0?i.push(g):m.transparent===!0?s.push(g):e.push(g)}function l(h,p,m,v,y,u){let g=o(h,p,m,v,y,u);m.transmission>0?i.unshift(g):m.transparent===!0?s.unshift(g):e.unshift(g)}function c(h,p){e.length>1&&e.sort(h||Ky),i.length>1&&i.sort(p||au),s.length>1&&s.sort(p||au)}function d(){for(let h=t,p=n.length;h<p;h++){let m=n[h];if(m.id===null)break;m.id=null,m.object=null,m.geometry=null,m.material=null,m.group=null}}return{opaque:e,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:d,sort:c}}function Zy(){let n=new WeakMap;function t(i,s){let r=n.get(i),o;return r===void 0?(o=new lu,n.set(i,[o])):s>=r.length?(o=new lu,r.push(o)):o=r[s],o}function e(){n=new WeakMap}return{get:t,dispose:e}}function Jy(){let n={};return{get:function(t){if(n[t.id]!==void 0)return n[t.id];let e;switch(t.type){case"DirectionalLight":e={direction:new B,color:new It};break;case"SpotLight":e={position:new B,direction:new B,color:new It,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":e={position:new B,color:new It,distance:0,decay:0};break;case"HemisphereLight":e={direction:new B,skyColor:new It,groundColor:new It};break;case"RectAreaLight":e={color:new It,position:new B,halfWidth:new B,halfHeight:new B};break}return n[t.id]=e,e}}}function jy(){let n={};return{get:function(t){if(n[t.id]!==void 0)return n[t.id];let e;switch(t.type){case"DirectionalLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Pt};break;case"SpotLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Pt};break;case"PointLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Pt,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[t.id]=e,e}}}var Qy=0;function tx(n,t){return(t.castShadow?2:0)-(n.castShadow?2:0)+(t.map?1:0)-(n.map?1:0)}function ex(n){let t=new Jy,e=jy(),i={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)i.probe.push(new B);let s=new B,r=new ae,o=new ae;function a(c){let d=0,h=0,p=0;for(let b=0;b<9;b++)i.probe[b].set(0,0,0);let m=0,v=0,y=0,u=0,g=0,_=0,M=0,f=0,S=0,A=0,T=0;c.sort(tx);for(let b=0,w=c.length;b<w;b++){let R=c[b],D=R.color,N=R.intensity,H=R.distance,G=R.shadow&&R.shadow.map?R.shadow.map.texture:null;if(R.isAmbientLight)d+=D.r*N,h+=D.g*N,p+=D.b*N;else if(R.isLightProbe){for(let V=0;V<9;V++)i.probe[V].addScaledVector(R.sh.coefficients[V],N);T++}else if(R.isDirectionalLight){let V=t.get(R);if(V.color.copy(R.color).multiplyScalar(R.intensity),R.castShadow){let Y=R.shadow,U=e.get(R);U.shadowIntensity=Y.intensity,U.shadowBias=Y.bias,U.shadowNormalBias=Y.normalBias,U.shadowRadius=Y.radius,U.shadowMapSize=Y.mapSize,i.directionalShadow[m]=U,i.directionalShadowMap[m]=G,i.directionalShadowMatrix[m]=R.shadow.matrix,_++}i.directional[m]=V,m++}else if(R.isSpotLight){let V=t.get(R);V.position.setFromMatrixPosition(R.matrixWorld),V.color.copy(D).multiplyScalar(N),V.distance=H,V.coneCos=Math.cos(R.angle),V.penumbraCos=Math.cos(R.angle*(1-R.penumbra)),V.decay=R.decay,i.spot[y]=V;let Y=R.shadow;if(R.map&&(i.spotLightMap[S]=R.map,S++,Y.updateMatrices(R),R.castShadow&&A++),i.spotLightMatrix[y]=Y.matrix,R.castShadow){let U=e.get(R);U.shadowIntensity=Y.intensity,U.shadowBias=Y.bias,U.shadowNormalBias=Y.normalBias,U.shadowRadius=Y.radius,U.shadowMapSize=Y.mapSize,i.spotShadow[y]=U,i.spotShadowMap[y]=G,f++}y++}else if(R.isRectAreaLight){let V=t.get(R);V.color.copy(D).multiplyScalar(N),V.halfWidth.set(R.width*.5,0,0),V.halfHeight.set(0,R.height*.5,0),i.rectArea[u]=V,u++}else if(R.isPointLight){let V=t.get(R);if(V.color.copy(R.color).multiplyScalar(R.intensity),V.distance=R.distance,V.decay=R.decay,R.castShadow){let Y=R.shadow,U=e.get(R);U.shadowIntensity=Y.intensity,U.shadowBias=Y.bias,U.shadowNormalBias=Y.normalBias,U.shadowRadius=Y.radius,U.shadowMapSize=Y.mapSize,U.shadowCameraNear=Y.camera.near,U.shadowCameraFar=Y.camera.far,i.pointShadow[v]=U,i.pointShadowMap[v]=G,i.pointShadowMatrix[v]=R.shadow.matrix,M++}i.point[v]=V,v++}else if(R.isHemisphereLight){let V=t.get(R);V.skyColor.copy(R.color).multiplyScalar(N),V.groundColor.copy(R.groundColor).multiplyScalar(N),i.hemi[g]=V,g++}}u>0&&(n.has("OES_texture_float_linear")===!0?(i.rectAreaLTC1=lt.LTC_FLOAT_1,i.rectAreaLTC2=lt.LTC_FLOAT_2):(i.rectAreaLTC1=lt.LTC_HALF_1,i.rectAreaLTC2=lt.LTC_HALF_2)),i.ambient[0]=d,i.ambient[1]=h,i.ambient[2]=p;let P=i.hash;(P.directionalLength!==m||P.pointLength!==v||P.spotLength!==y||P.rectAreaLength!==u||P.hemiLength!==g||P.numDirectionalShadows!==_||P.numPointShadows!==M||P.numSpotShadows!==f||P.numSpotMaps!==S||P.numLightProbes!==T)&&(i.directional.length=m,i.spot.length=y,i.rectArea.length=u,i.point.length=v,i.hemi.length=g,i.directionalShadow.length=_,i.directionalShadowMap.length=_,i.pointShadow.length=M,i.pointShadowMap.length=M,i.spotShadow.length=f,i.spotShadowMap.length=f,i.directionalShadowMatrix.length=_,i.pointShadowMatrix.length=M,i.spotLightMatrix.length=f+S-A,i.spotLightMap.length=S,i.numSpotLightShadowsWithMaps=A,i.numLightProbes=T,P.directionalLength=m,P.pointLength=v,P.spotLength=y,P.rectAreaLength=u,P.hemiLength=g,P.numDirectionalShadows=_,P.numPointShadows=M,P.numSpotShadows=f,P.numSpotMaps=S,P.numLightProbes=T,i.version=Qy++)}function l(c,d){let h=0,p=0,m=0,v=0,y=0,u=d.matrixWorldInverse;for(let g=0,_=c.length;g<_;g++){let M=c[g];if(M.isDirectionalLight){let f=i.directional[h];f.direction.setFromMatrixPosition(M.matrixWorld),s.setFromMatrixPosition(M.target.matrixWorld),f.direction.sub(s),f.direction.transformDirection(u),h++}else if(M.isSpotLight){let f=i.spot[m];f.position.setFromMatrixPosition(M.matrixWorld),f.position.applyMatrix4(u),f.direction.setFromMatrixPosition(M.matrixWorld),s.setFromMatrixPosition(M.target.matrixWorld),f.direction.sub(s),f.direction.transformDirection(u),m++}else if(M.isRectAreaLight){let f=i.rectArea[v];f.position.setFromMatrixPosition(M.matrixWorld),f.position.applyMatrix4(u),o.identity(),r.copy(M.matrixWorld),r.premultiply(u),o.extractRotation(r),f.halfWidth.set(M.width*.5,0,0),f.halfHeight.set(0,M.height*.5,0),f.halfWidth.applyMatrix4(o),f.halfHeight.applyMatrix4(o),v++}else if(M.isPointLight){let f=i.point[p];f.position.setFromMatrixPosition(M.matrixWorld),f.position.applyMatrix4(u),p++}else if(M.isHemisphereLight){let f=i.hemi[y];f.direction.setFromMatrixPosition(M.matrixWorld),f.direction.transformDirection(u),y++}}}return{setup:a,setupView:l,state:i}}function cu(n){let t=new ex(n),e=[],i=[];function s(d){c.camera=d,e.length=0,i.length=0}function r(d){e.push(d)}function o(d){i.push(d)}function a(){t.setup(e)}function l(d){t.setupView(e,d)}let c={lightsArray:e,shadowsArray:i,camera:null,lights:t,transmissionRenderTarget:{}};return{init:s,state:c,setupLights:a,setupLightsView:l,pushLight:r,pushShadow:o}}function nx(n){let t=new WeakMap;function e(s,r=0){let o=t.get(s),a;return o===void 0?(a=new cu(n),t.set(s,[a])):r>=o.length?(a=new cu(n),o.push(a)):a=o[r],a}function i(){t=new WeakMap}return{get:e,dispose:i}}var rc=class extends wn{constructor(t){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=hm,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(t)}copy(t){return super.copy(t),this.depthPacking=t.depthPacking,this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this}},oc=class extends wn{constructor(t){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(t)}copy(t){return super.copy(t),this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this}},ix=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,sx=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
#include <packing>
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = unpackRGBATo2Half( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ) );
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = unpackRGBAToDepth( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ) );
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( squared_mean - mean * mean );
	gl_FragColor = pack2HalfToRGBA( vec2( mean, std_dev ) );
}`;function rx(n,t,e){let i=new ir,s=new Pt,r=new Pt,o=new _e,a=new rc({depthPacking:um}),l=new oc,c={},d=e.maxTextureSize,h={[ai]:Ue,[Ue]:ai,[on]:on},p=new Sn({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Pt},radius:{value:4}},vertexShader:ix,fragmentShader:sx}),m=p.clone();m.defines.HORIZONTAL_PASS=1;let v=new Ee;v.setAttribute("position",new We(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let y=new jt(v,p),u=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=wu;let g=this.type;this.render=function(A,T,P){if(u.enabled===!1||u.autoUpdate===!1&&u.needsUpdate===!1||A.length===0)return;let b=n.getRenderTarget(),w=n.getActiveCubeFace(),R=n.getActiveMipmapLevel(),D=n.state;D.setBlending(si),D.buffers.color.setClear(1,1,1,1),D.buffers.depth.setTest(!0),D.setScissorTest(!1);let N=g!==On&&this.type===On,H=g===On&&this.type!==On;for(let G=0,V=A.length;G<V;G++){let Y=A[G],U=Y.shadow;if(U===void 0){console.warn("THREE.WebGLShadowMap:",Y,"has no shadow.");continue}if(U.autoUpdate===!1&&U.needsUpdate===!1)continue;s.copy(U.mapSize);let j=U.getFrameExtents();if(s.multiply(j),r.copy(U.mapSize),(s.x>d||s.y>d)&&(s.x>d&&(r.x=Math.floor(d/j.x),s.x=r.x*j.x,U.mapSize.x=r.x),s.y>d&&(r.y=Math.floor(d/j.y),s.y=r.y*j.y,U.mapSize.y=r.y)),U.map===null||N===!0||H===!0){let ht=this.type!==On?{minFilter:Je,magFilter:Je}:{};U.map!==null&&U.map.dispose(),U.map=new Hn(s.x,s.y,ht),U.map.texture.name=Y.name+".shadowMap",U.camera.updateProjectionMatrix()}n.setRenderTarget(U.map),n.clear();let nt=U.getViewportCount();for(let ht=0;ht<nt;ht++){let Z=U.getViewport(ht);o.set(r.x*Z.x,r.y*Z.y,r.x*Z.z,r.y*Z.w),D.viewport(o),U.updateMatrices(Y,ht),i=U.getFrustum(),f(T,P,U.camera,Y,this.type)}U.isPointLightShadow!==!0&&this.type===On&&_(U,P),U.needsUpdate=!1}g=this.type,u.needsUpdate=!1,n.setRenderTarget(b,w,R)};function _(A,T){let P=t.update(y);p.defines.VSM_SAMPLES!==A.blurSamples&&(p.defines.VSM_SAMPLES=A.blurSamples,m.defines.VSM_SAMPLES=A.blurSamples,p.needsUpdate=!0,m.needsUpdate=!0),A.mapPass===null&&(A.mapPass=new Hn(s.x,s.y)),p.uniforms.shadow_pass.value=A.map.texture,p.uniforms.resolution.value=A.mapSize,p.uniforms.radius.value=A.radius,n.setRenderTarget(A.mapPass),n.clear(),n.renderBufferDirect(T,null,P,p,y,null),m.uniforms.shadow_pass.value=A.mapPass.texture,m.uniforms.resolution.value=A.mapSize,m.uniforms.radius.value=A.radius,n.setRenderTarget(A.map),n.clear(),n.renderBufferDirect(T,null,P,m,y,null)}function M(A,T,P,b){let w=null,R=P.isPointLight===!0?A.customDistanceMaterial:A.customDepthMaterial;if(R!==void 0)w=R;else if(w=P.isPointLight===!0?l:a,n.localClippingEnabled&&T.clipShadows===!0&&Array.isArray(T.clippingPlanes)&&T.clippingPlanes.length!==0||T.displacementMap&&T.displacementScale!==0||T.alphaMap&&T.alphaTest>0||T.map&&T.alphaTest>0){let D=w.uuid,N=T.uuid,H=c[D];H===void 0&&(H={},c[D]=H);let G=H[N];G===void 0&&(G=w.clone(),H[N]=G,T.addEventListener("dispose",S)),w=G}if(w.visible=T.visible,w.wireframe=T.wireframe,b===On?w.side=T.shadowSide!==null?T.shadowSide:T.side:w.side=T.shadowSide!==null?T.shadowSide:h[T.side],w.alphaMap=T.alphaMap,w.alphaTest=T.alphaTest,w.map=T.map,w.clipShadows=T.clipShadows,w.clippingPlanes=T.clippingPlanes,w.clipIntersection=T.clipIntersection,w.displacementMap=T.displacementMap,w.displacementScale=T.displacementScale,w.displacementBias=T.displacementBias,w.wireframeLinewidth=T.wireframeLinewidth,w.linewidth=T.linewidth,P.isPointLight===!0&&w.isMeshDistanceMaterial===!0){let D=n.properties.get(w);D.light=P}return w}function f(A,T,P,b,w){if(A.visible===!1)return;if(A.layers.test(T.layers)&&(A.isMesh||A.isLine||A.isPoints)&&(A.castShadow||A.receiveShadow&&w===On)&&(!A.frustumCulled||i.intersectsObject(A))){A.modelViewMatrix.multiplyMatrices(P.matrixWorldInverse,A.matrixWorld);let N=t.update(A),H=A.material;if(Array.isArray(H)){let G=N.groups;for(let V=0,Y=G.length;V<Y;V++){let U=G[V],j=H[U.materialIndex];if(j&&j.visible){let nt=M(A,j,b,w);A.onBeforeShadow(n,A,T,P,N,nt,U),n.renderBufferDirect(P,null,N,nt,A,U),A.onAfterShadow(n,A,T,P,N,nt,U)}}}else if(H.visible){let G=M(A,H,b,w);A.onBeforeShadow(n,A,T,P,N,G,null),n.renderBufferDirect(P,null,N,G,A,null),A.onAfterShadow(n,A,T,P,N,G,null)}}let D=A.children;for(let N=0,H=D.length;N<H;N++)f(D[N],T,P,b,w)}function S(A){A.target.removeEventListener("dispose",S);for(let P in c){let b=c[P],w=A.target.uuid;w in b&&(b[w].dispose(),delete b[w])}}}function ox(n){function t(){let O=!1,rt=new _e,K=null,J=new _e(0,0,0,0);return{setMask:function(at){K!==at&&!O&&(n.colorMask(at,at,at,at),K=at)},setLocked:function(at){O=at},setClear:function(at,At,$t,me,Ae){Ae===!0&&(at*=me,At*=me,$t*=me),rt.set(at,At,$t,me),J.equals(rt)===!1&&(n.clearColor(at,At,$t,me),J.copy(rt))},reset:function(){O=!1,K=null,J.set(-1,0,0,0)}}}function e(){let O=!1,rt=null,K=null,J=null;return{setTest:function(at){at?ut(n.DEPTH_TEST):dt(n.DEPTH_TEST)},setMask:function(at){rt!==at&&!O&&(n.depthMask(at),rt=at)},setFunc:function(at){if(K!==at){switch(at){case Yp:n.depthFunc(n.NEVER);break;case Kp:n.depthFunc(n.ALWAYS);break;case Zp:n.depthFunc(n.LESS);break;case go:n.depthFunc(n.LEQUAL);break;case Jp:n.depthFunc(n.EQUAL);break;case jp:n.depthFunc(n.GEQUAL);break;case Qp:n.depthFunc(n.GREATER);break;case tm:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}K=at}},setLocked:function(at){O=at},setClear:function(at){J!==at&&(n.clearDepth(at),J=at)},reset:function(){O=!1,rt=null,K=null,J=null}}}function i(){let O=!1,rt=null,K=null,J=null,at=null,At=null,$t=null,me=null,Ae=null;return{setTest:function(Wt){O||(Wt?ut(n.STENCIL_TEST):dt(n.STENCIL_TEST))},setMask:function(Wt){rt!==Wt&&!O&&(n.stencilMask(Wt),rt=Wt)},setFunc:function(Wt,Cn,hn){(K!==Wt||J!==Cn||at!==hn)&&(n.stencilFunc(Wt,Cn,hn),K=Wt,J=Cn,at=hn)},setOp:function(Wt,Cn,hn){(At!==Wt||$t!==Cn||me!==hn)&&(n.stencilOp(Wt,Cn,hn),At=Wt,$t=Cn,me=hn)},setLocked:function(Wt){O=Wt},setClear:function(Wt){Ae!==Wt&&(n.clearStencil(Wt),Ae=Wt)},reset:function(){O=!1,rt=null,K=null,J=null,at=null,At=null,$t=null,me=null,Ae=null}}}let s=new t,r=new e,o=new i,a=new WeakMap,l=new WeakMap,c={},d={},h=new WeakMap,p=[],m=null,v=!1,y=null,u=null,g=null,_=null,M=null,f=null,S=null,A=new It(0,0,0),T=0,P=!1,b=null,w=null,R=null,D=null,N=null,H=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),G=!1,V=0,Y=n.getParameter(n.VERSION);Y.indexOf("WebGL")!==-1?(V=parseFloat(/^WebGL (\d)/.exec(Y)[1]),G=V>=1):Y.indexOf("OpenGL ES")!==-1&&(V=parseFloat(/^OpenGL ES (\d)/.exec(Y)[1]),G=V>=2);let U=null,j={},nt=n.getParameter(n.SCISSOR_BOX),ht=n.getParameter(n.VIEWPORT),Z=new _e().fromArray(nt),xt=new _e().fromArray(ht);function X(O,rt,K,J){let at=new Uint8Array(4),At=n.createTexture();n.bindTexture(O,At),n.texParameteri(O,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(O,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let $t=0;$t<K;$t++)O===n.TEXTURE_3D||O===n.TEXTURE_2D_ARRAY?n.texImage3D(rt,0,n.RGBA,1,1,J,0,n.RGBA,n.UNSIGNED_BYTE,at):n.texImage2D(rt+$t,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,at);return At}let et={};et[n.TEXTURE_2D]=X(n.TEXTURE_2D,n.TEXTURE_2D,1),et[n.TEXTURE_CUBE_MAP]=X(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),et[n.TEXTURE_2D_ARRAY]=X(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),et[n.TEXTURE_3D]=X(n.TEXTURE_3D,n.TEXTURE_3D,1,1),s.setClear(0,0,0,1),r.setClear(1),o.setClear(0),ut(n.DEPTH_TEST),r.setFunc(go),Qt(!1),St(ph),ut(n.CULL_FACE),fe(si);function ut(O){c[O]!==!0&&(n.enable(O),c[O]=!0)}function dt(O){c[O]!==!1&&(n.disable(O),c[O]=!1)}function Mt(O,rt){return d[O]!==rt?(n.bindFramebuffer(O,rt),d[O]=rt,O===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=rt),O===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=rt),!0):!1}function _t(O,rt){let K=p,J=!1;if(O){K=h.get(rt),K===void 0&&(K=[],h.set(rt,K));let at=O.textures;if(K.length!==at.length||K[0]!==n.COLOR_ATTACHMENT0){for(let At=0,$t=at.length;At<$t;At++)K[At]=n.COLOR_ATTACHMENT0+At;K.length=at.length,J=!0}}else K[0]!==n.BACK&&(K[0]=n.BACK,J=!0);J&&n.drawBuffers(K)}function zt(O){return m!==O?(n.useProgram(O),m=O,!0):!1}let le={[Ci]:n.FUNC_ADD,[Pp]:n.FUNC_SUBTRACT,[Lp]:n.FUNC_REVERSE_SUBTRACT};le[Np]=n.MIN,le[Dp]=n.MAX;let L={[Up]:n.ZERO,[Op]:n.ONE,[kp]:n.SRC_COLOR,[fl]:n.SRC_ALPHA,[$p]:n.SRC_ALPHA_SATURATE,[Hp]:n.DST_COLOR,[Bp]:n.DST_ALPHA,[Fp]:n.ONE_MINUS_SRC_COLOR,[pl]:n.ONE_MINUS_SRC_ALPHA,[Vp]:n.ONE_MINUS_DST_COLOR,[zp]:n.ONE_MINUS_DST_ALPHA,[Wp]:n.CONSTANT_COLOR,[Gp]:n.ONE_MINUS_CONSTANT_COLOR,[qp]:n.CONSTANT_ALPHA,[Xp]:n.ONE_MINUS_CONSTANT_ALPHA};function fe(O,rt,K,J,at,At,$t,me,Ae,Wt){if(O===si){v===!0&&(dt(n.BLEND),v=!1);return}if(v===!1&&(ut(n.BLEND),v=!0),O!==Ip){if(O!==y||Wt!==P){if((u!==Ci||M!==Ci)&&(n.blendEquation(n.FUNC_ADD),u=Ci,M=Ci),Wt)switch(O){case ys:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case mh:n.blendFunc(n.ONE,n.ONE);break;case gh:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case vh:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}else switch(O){case ys:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case mh:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case gh:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case vh:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",O);break}g=null,_=null,f=null,S=null,A.set(0,0,0),T=0,y=O,P=Wt}return}at=at||rt,At=At||K,$t=$t||J,(rt!==u||at!==M)&&(n.blendEquationSeparate(le[rt],le[at]),u=rt,M=at),(K!==g||J!==_||At!==f||$t!==S)&&(n.blendFuncSeparate(L[K],L[J],L[At],L[$t]),g=K,_=J,f=At,S=$t),(me.equals(A)===!1||Ae!==T)&&(n.blendColor(me.r,me.g,me.b,Ae),A.copy(me),T=Ae),y=O,P=!1}function Kt(O,rt){O.side===on?dt(n.CULL_FACE):ut(n.CULL_FACE);let K=O.side===Ue;rt&&(K=!K),Qt(K),O.blending===ys&&O.transparent===!1?fe(si):fe(O.blending,O.blendEquation,O.blendSrc,O.blendDst,O.blendEquationAlpha,O.blendSrcAlpha,O.blendDstAlpha,O.blendColor,O.blendAlpha,O.premultipliedAlpha),r.setFunc(O.depthFunc),r.setTest(O.depthTest),r.setMask(O.depthWrite),s.setMask(O.colorWrite);let J=O.stencilWrite;o.setTest(J),J&&(o.setMask(O.stencilWriteMask),o.setFunc(O.stencilFunc,O.stencilRef,O.stencilFuncMask),o.setOp(O.stencilFail,O.stencilZFail,O.stencilZPass)),Lt(O.polygonOffset,O.polygonOffsetFactor,O.polygonOffsetUnits),O.alphaToCoverage===!0?ut(n.SAMPLE_ALPHA_TO_COVERAGE):dt(n.SAMPLE_ALPHA_TO_COVERAGE)}function Qt(O){b!==O&&(O?n.frontFace(n.CW):n.frontFace(n.CCW),b=O)}function St(O){O!==Tp?(ut(n.CULL_FACE),O!==w&&(O===ph?n.cullFace(n.BACK):O===Cp?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):dt(n.CULL_FACE),w=O}function pe(O){O!==R&&(G&&n.lineWidth(O),R=O)}function Lt(O,rt,K){O?(ut(n.POLYGON_OFFSET_FILL),(D!==rt||N!==K)&&(n.polygonOffset(rt,K),D=rt,N=K)):dt(n.POLYGON_OFFSET_FILL)}function Dt(O){O?ut(n.SCISSOR_TEST):dt(n.SCISSOR_TEST)}function I(O){O===void 0&&(O=n.TEXTURE0+H-1),U!==O&&(n.activeTexture(O),U=O)}function E(O,rt,K){K===void 0&&(U===null?K=n.TEXTURE0+H-1:K=U);let J=j[K];J===void 0&&(J={type:void 0,texture:void 0},j[K]=J),(J.type!==O||J.texture!==rt)&&(U!==K&&(n.activeTexture(K),U=K),n.bindTexture(O,rt||et[O]),J.type=O,J.texture=rt)}function q(){let O=j[U];O!==void 0&&O.type!==void 0&&(n.bindTexture(O.type,null),O.type=void 0,O.texture=void 0)}function tt(){try{n.compressedTexImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function it(){try{n.compressedTexImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Q(){try{n.texSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function bt(){try{n.texSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function ct(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function mt(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Ut(){try{n.texStorage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function st(){try{n.texStorage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function pt(){try{n.texImage2D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Ht(){try{n.texImage3D.apply(n,arguments)}catch(O){console.error("THREE.WebGLState:",O)}}function Rt(O){Z.equals(O)===!1&&(n.scissor(O.x,O.y,O.z,O.w),Z.copy(O))}function gt(O){xt.equals(O)===!1&&(n.viewport(O.x,O.y,O.z,O.w),xt.copy(O))}function Nt(O,rt){let K=l.get(rt);K===void 0&&(K=new WeakMap,l.set(rt,K));let J=K.get(O);J===void 0&&(J=n.getUniformBlockIndex(rt,O.name),K.set(O,J))}function Bt(O,rt){let J=l.get(rt).get(O);a.get(rt)!==J&&(n.uniformBlockBinding(rt,J,O.__bindingPointIndex),a.set(rt,J))}function oe(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),c={},U=null,j={},d={},h=new WeakMap,p=[],m=null,v=!1,y=null,u=null,g=null,_=null,M=null,f=null,S=null,A=new It(0,0,0),T=0,P=!1,b=null,w=null,R=null,D=null,N=null,Z.set(0,0,n.canvas.width,n.canvas.height),xt.set(0,0,n.canvas.width,n.canvas.height),s.reset(),r.reset(),o.reset()}return{buffers:{color:s,depth:r,stencil:o},enable:ut,disable:dt,bindFramebuffer:Mt,drawBuffers:_t,useProgram:zt,setBlending:fe,setMaterial:Kt,setFlipSided:Qt,setCullFace:St,setLineWidth:pe,setPolygonOffset:Lt,setScissorTest:Dt,activeTexture:I,bindTexture:E,unbindTexture:q,compressedTexImage2D:tt,compressedTexImage3D:it,texImage2D:pt,texImage3D:Ht,updateUBOMapping:Nt,uniformBlockBinding:Bt,texStorage2D:Ut,texStorage3D:st,texSubImage2D:Q,texSubImage3D:bt,compressedTexSubImage2D:ct,compressedTexSubImage3D:mt,scissor:Rt,viewport:gt,reset:oe}}function du(n,t,e,i){let s=ax(i);switch(e){case Cu:return n*t;case Iu:return n*t;case Pu:return n*t*2;case Lu:return n*t/s.components*s.byteLength;case Pc:return n*t/s.components*s.byteLength;case Nu:return n*t*2/s.components*s.byteLength;case Lc:return n*t*2/s.components*s.byteLength;case Ru:return n*t*3/s.components*s.byteLength;case ln:return n*t*4/s.components*s.byteLength;case Nc:return n*t*4/s.components*s.byteLength;case ho:case uo:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*8;case fo:case po:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*16;case _l:case wl:return Math.max(n,16)*Math.max(t,8)/4;case xl:case Ml:return Math.max(n,8)*Math.max(t,8)/2;case Sl:case bl:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*8;case El:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*16;case Al:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*16;case Tl:return Math.floor((n+4)/5)*Math.floor((t+3)/4)*16;case Cl:return Math.floor((n+4)/5)*Math.floor((t+4)/5)*16;case Rl:return Math.floor((n+5)/6)*Math.floor((t+4)/5)*16;case Il:return Math.floor((n+5)/6)*Math.floor((t+5)/6)*16;case Pl:return Math.floor((n+7)/8)*Math.floor((t+4)/5)*16;case Ll:return Math.floor((n+7)/8)*Math.floor((t+5)/6)*16;case Nl:return Math.floor((n+7)/8)*Math.floor((t+7)/8)*16;case Dl:return Math.floor((n+9)/10)*Math.floor((t+4)/5)*16;case Ul:return Math.floor((n+9)/10)*Math.floor((t+5)/6)*16;case Ol:return Math.floor((n+9)/10)*Math.floor((t+7)/8)*16;case kl:return Math.floor((n+9)/10)*Math.floor((t+9)/10)*16;case Fl:return Math.floor((n+11)/12)*Math.floor((t+9)/10)*16;case Bl:return Math.floor((n+11)/12)*Math.floor((t+11)/12)*16;case mo:case zl:case Hl:return Math.ceil(n/4)*Math.ceil(t/4)*16;case Du:case Vl:return Math.ceil(n/4)*Math.ceil(t/4)*8;case $l:case Wl:return Math.ceil(n/4)*Math.ceil(t/4)*16}throw new Error(`Unable to determine texture byte length for ${e} format.`)}function ax(n){switch(n){case zn:case Eu:return{byteLength:1,components:1};case er:case Au:case dr:return{byteLength:2,components:1};case Rc:case Ic:return{byteLength:2,components:4};case Ni:case Cc:case Fn:return{byteLength:4,components:1};case Tu:return{byteLength:4,components:3}}throw new Error(`Unknown texture type ${n}.`)}function lx(n,t,e,i,s,r,o){let a=t.has("WEBGL_multisampled_render_to_texture")?t.get("WEBGL_multisampled_render_to_texture"):null,l=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new Pt,d=new WeakMap,h,p=new WeakMap,m=!1;try{m=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function v(I,E){return m?new OffscreenCanvas(I,E):wo("canvas")}function y(I,E,q){let tt=1,it=Dt(I);if((it.width>q||it.height>q)&&(tt=q/Math.max(it.width,it.height)),tt<1)if(typeof HTMLImageElement<"u"&&I instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&I instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&I instanceof ImageBitmap||typeof VideoFrame<"u"&&I instanceof VideoFrame){let Q=Math.floor(tt*it.width),bt=Math.floor(tt*it.height);h===void 0&&(h=v(Q,bt));let ct=E?v(Q,bt):h;return ct.width=Q,ct.height=bt,ct.getContext("2d").drawImage(I,0,0,Q,bt),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+it.width+"x"+it.height+") to ("+Q+"x"+bt+")."),ct}else return"data"in I&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+it.width+"x"+it.height+")."),I;return I}function u(I){return I.generateMipmaps&&I.minFilter!==Je&&I.minFilter!==an}function g(I){n.generateMipmap(I)}function _(I,E,q,tt,it=!1){if(I!==null){if(n[I]!==void 0)return n[I];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+I+"'")}let Q=E;if(E===n.RED&&(q===n.FLOAT&&(Q=n.R32F),q===n.HALF_FLOAT&&(Q=n.R16F),q===n.UNSIGNED_BYTE&&(Q=n.R8)),E===n.RED_INTEGER&&(q===n.UNSIGNED_BYTE&&(Q=n.R8UI),q===n.UNSIGNED_SHORT&&(Q=n.R16UI),q===n.UNSIGNED_INT&&(Q=n.R32UI),q===n.BYTE&&(Q=n.R8I),q===n.SHORT&&(Q=n.R16I),q===n.INT&&(Q=n.R32I)),E===n.RG&&(q===n.FLOAT&&(Q=n.RG32F),q===n.HALF_FLOAT&&(Q=n.RG16F),q===n.UNSIGNED_BYTE&&(Q=n.RG8)),E===n.RG_INTEGER&&(q===n.UNSIGNED_BYTE&&(Q=n.RG8UI),q===n.UNSIGNED_SHORT&&(Q=n.RG16UI),q===n.UNSIGNED_INT&&(Q=n.RG32UI),q===n.BYTE&&(Q=n.RG8I),q===n.SHORT&&(Q=n.RG16I),q===n.INT&&(Q=n.RG32I)),E===n.RGB&&q===n.UNSIGNED_INT_5_9_9_9_REV&&(Q=n.RGB9_E5),E===n.RGBA){let bt=it?yo:Jt.getTransfer(tt);q===n.FLOAT&&(Q=n.RGBA32F),q===n.HALF_FLOAT&&(Q=n.RGBA16F),q===n.UNSIGNED_BYTE&&(Q=bt===ie?n.SRGB8_ALPHA8:n.RGBA8),q===n.UNSIGNED_SHORT_4_4_4_4&&(Q=n.RGBA4),q===n.UNSIGNED_SHORT_5_5_5_1&&(Q=n.RGB5_A1)}return(Q===n.R16F||Q===n.R32F||Q===n.RG16F||Q===n.RG32F||Q===n.RGBA16F||Q===n.RGBA32F)&&t.get("EXT_color_buffer_float"),Q}function M(I,E){let q;return I?E===null||E===Ni||E===bs?q=n.DEPTH24_STENCIL8:E===Fn?q=n.DEPTH32F_STENCIL8:E===er&&(q=n.DEPTH24_STENCIL8,console.warn("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):E===null||E===Ni||E===bs?q=n.DEPTH_COMPONENT24:E===Fn?q=n.DEPTH_COMPONENT32F:E===er&&(q=n.DEPTH_COMPONENT16),q}function f(I,E){return u(I)===!0||I.isFramebufferTexture&&I.minFilter!==Je&&I.minFilter!==an?Math.log2(Math.max(E.width,E.height))+1:I.mipmaps!==void 0&&I.mipmaps.length>0?I.mipmaps.length:I.isCompressedTexture&&Array.isArray(I.image)?E.mipmaps.length:1}function S(I){let E=I.target;E.removeEventListener("dispose",S),T(E),E.isVideoTexture&&d.delete(E)}function A(I){let E=I.target;E.removeEventListener("dispose",A),b(E)}function T(I){let E=i.get(I);if(E.__webglInit===void 0)return;let q=I.source,tt=p.get(q);if(tt){let it=tt[E.__cacheKey];it.usedTimes--,it.usedTimes===0&&P(I),Object.keys(tt).length===0&&p.delete(q)}i.remove(I)}function P(I){let E=i.get(I);n.deleteTexture(E.__webglTexture);let q=I.source,tt=p.get(q);delete tt[E.__cacheKey],o.memory.textures--}function b(I){let E=i.get(I);if(I.depthTexture&&I.depthTexture.dispose(),I.isWebGLCubeRenderTarget)for(let tt=0;tt<6;tt++){if(Array.isArray(E.__webglFramebuffer[tt]))for(let it=0;it<E.__webglFramebuffer[tt].length;it++)n.deleteFramebuffer(E.__webglFramebuffer[tt][it]);else n.deleteFramebuffer(E.__webglFramebuffer[tt]);E.__webglDepthbuffer&&n.deleteRenderbuffer(E.__webglDepthbuffer[tt])}else{if(Array.isArray(E.__webglFramebuffer))for(let tt=0;tt<E.__webglFramebuffer.length;tt++)n.deleteFramebuffer(E.__webglFramebuffer[tt]);else n.deleteFramebuffer(E.__webglFramebuffer);if(E.__webglDepthbuffer&&n.deleteRenderbuffer(E.__webglDepthbuffer),E.__webglMultisampledFramebuffer&&n.deleteFramebuffer(E.__webglMultisampledFramebuffer),E.__webglColorRenderbuffer)for(let tt=0;tt<E.__webglColorRenderbuffer.length;tt++)E.__webglColorRenderbuffer[tt]&&n.deleteRenderbuffer(E.__webglColorRenderbuffer[tt]);E.__webglDepthRenderbuffer&&n.deleteRenderbuffer(E.__webglDepthRenderbuffer)}let q=I.textures;for(let tt=0,it=q.length;tt<it;tt++){let Q=i.get(q[tt]);Q.__webglTexture&&(n.deleteTexture(Q.__webglTexture),o.memory.textures--),i.remove(q[tt])}i.remove(I)}let w=0;function R(){w=0}function D(){let I=w;return I>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+I+" texture units while this GPU supports only "+s.maxTextures),w+=1,I}function N(I){let E=[];return E.push(I.wrapS),E.push(I.wrapT),E.push(I.wrapR||0),E.push(I.magFilter),E.push(I.minFilter),E.push(I.anisotropy),E.push(I.internalFormat),E.push(I.format),E.push(I.type),E.push(I.generateMipmaps),E.push(I.premultiplyAlpha),E.push(I.flipY),E.push(I.unpackAlignment),E.push(I.colorSpace),E.join()}function H(I,E){let q=i.get(I);if(I.isVideoTexture&&pe(I),I.isRenderTargetTexture===!1&&I.version>0&&q.__version!==I.version){let tt=I.image;if(tt===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(tt.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{xt(q,I,E);return}}e.bindTexture(n.TEXTURE_2D,q.__webglTexture,n.TEXTURE0+E)}function G(I,E){let q=i.get(I);if(I.version>0&&q.__version!==I.version){xt(q,I,E);return}e.bindTexture(n.TEXTURE_2D_ARRAY,q.__webglTexture,n.TEXTURE0+E)}function V(I,E){let q=i.get(I);if(I.version>0&&q.__version!==I.version){xt(q,I,E);return}e.bindTexture(n.TEXTURE_3D,q.__webglTexture,n.TEXTURE0+E)}function Y(I,E){let q=i.get(I);if(I.version>0&&q.__version!==I.version){X(q,I,E);return}e.bindTexture(n.TEXTURE_CUBE_MAP,q.__webglTexture,n.TEXTURE0+E)}let U={[vl]:n.REPEAT,[Ii]:n.CLAMP_TO_EDGE,[yl]:n.MIRRORED_REPEAT},j={[Je]:n.NEAREST,[dm]:n.NEAREST_MIPMAP_NEAREST,[Dr]:n.NEAREST_MIPMAP_LINEAR,[an]:n.LINEAR,[Oa]:n.LINEAR_MIPMAP_NEAREST,[Pi]:n.LINEAR_MIPMAP_LINEAR},nt={[pm]:n.NEVER,[_m]:n.ALWAYS,[mm]:n.LESS,[Ou]:n.LEQUAL,[gm]:n.EQUAL,[xm]:n.GEQUAL,[vm]:n.GREATER,[ym]:n.NOTEQUAL};function ht(I,E){if(E.type===Fn&&t.has("OES_texture_float_linear")===!1&&(E.magFilter===an||E.magFilter===Oa||E.magFilter===Dr||E.magFilter===Pi||E.minFilter===an||E.minFilter===Oa||E.minFilter===Dr||E.minFilter===Pi)&&console.warn("THREE.WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),n.texParameteri(I,n.TEXTURE_WRAP_S,U[E.wrapS]),n.texParameteri(I,n.TEXTURE_WRAP_T,U[E.wrapT]),(I===n.TEXTURE_3D||I===n.TEXTURE_2D_ARRAY)&&n.texParameteri(I,n.TEXTURE_WRAP_R,U[E.wrapR]),n.texParameteri(I,n.TEXTURE_MAG_FILTER,j[E.magFilter]),n.texParameteri(I,n.TEXTURE_MIN_FILTER,j[E.minFilter]),E.compareFunction&&(n.texParameteri(I,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(I,n.TEXTURE_COMPARE_FUNC,nt[E.compareFunction])),t.has("EXT_texture_filter_anisotropic")===!0){if(E.magFilter===Je||E.minFilter!==Dr&&E.minFilter!==Pi||E.type===Fn&&t.has("OES_texture_float_linear")===!1)return;if(E.anisotropy>1||i.get(E).__currentAnisotropy){let q=t.get("EXT_texture_filter_anisotropic");n.texParameterf(I,q.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(E.anisotropy,s.getMaxAnisotropy())),i.get(E).__currentAnisotropy=E.anisotropy}}}function Z(I,E){let q=!1;I.__webglInit===void 0&&(I.__webglInit=!0,E.addEventListener("dispose",S));let tt=E.source,it=p.get(tt);it===void 0&&(it={},p.set(tt,it));let Q=N(E);if(Q!==I.__cacheKey){it[Q]===void 0&&(it[Q]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,q=!0),it[Q].usedTimes++;let bt=it[I.__cacheKey];bt!==void 0&&(it[I.__cacheKey].usedTimes--,bt.usedTimes===0&&P(E)),I.__cacheKey=Q,I.__webglTexture=it[Q].texture}return q}function xt(I,E,q){let tt=n.TEXTURE_2D;(E.isDataArrayTexture||E.isCompressedArrayTexture)&&(tt=n.TEXTURE_2D_ARRAY),E.isData3DTexture&&(tt=n.TEXTURE_3D);let it=Z(I,E),Q=E.source;e.bindTexture(tt,I.__webglTexture,n.TEXTURE0+q);let bt=i.get(Q);if(Q.version!==bt.__version||it===!0){e.activeTexture(n.TEXTURE0+q);let ct=Jt.getPrimaries(Jt.workingColorSpace),mt=E.colorSpace===ii?null:Jt.getPrimaries(E.colorSpace),Ut=E.colorSpace===ii||ct===mt?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,E.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,E.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ut);let st=y(E.image,!1,s.maxTextureSize);st=Lt(E,st);let pt=r.convert(E.format,E.colorSpace),Ht=r.convert(E.type),Rt=_(E.internalFormat,pt,Ht,E.colorSpace,E.isVideoTexture);ht(tt,E);let gt,Nt=E.mipmaps,Bt=E.isVideoTexture!==!0,oe=bt.__version===void 0||it===!0,O=Q.dataReady,rt=f(E,st);if(E.isDepthTexture)Rt=M(E.format===Es,E.type),oe&&(Bt?e.texStorage2D(n.TEXTURE_2D,1,Rt,st.width,st.height):e.texImage2D(n.TEXTURE_2D,0,Rt,st.width,st.height,0,pt,Ht,null));else if(E.isDataTexture)if(Nt.length>0){Bt&&oe&&e.texStorage2D(n.TEXTURE_2D,rt,Rt,Nt[0].width,Nt[0].height);for(let K=0,J=Nt.length;K<J;K++)gt=Nt[K],Bt?O&&e.texSubImage2D(n.TEXTURE_2D,K,0,0,gt.width,gt.height,pt,Ht,gt.data):e.texImage2D(n.TEXTURE_2D,K,Rt,gt.width,gt.height,0,pt,Ht,gt.data);E.generateMipmaps=!1}else Bt?(oe&&e.texStorage2D(n.TEXTURE_2D,rt,Rt,st.width,st.height),O&&e.texSubImage2D(n.TEXTURE_2D,0,0,0,st.width,st.height,pt,Ht,st.data)):e.texImage2D(n.TEXTURE_2D,0,Rt,st.width,st.height,0,pt,Ht,st.data);else if(E.isCompressedTexture)if(E.isCompressedArrayTexture){Bt&&oe&&e.texStorage3D(n.TEXTURE_2D_ARRAY,rt,Rt,Nt[0].width,Nt[0].height,st.depth);for(let K=0,J=Nt.length;K<J;K++)if(gt=Nt[K],E.format!==ln)if(pt!==null)if(Bt){if(O)if(E.layerUpdates.size>0){let at=du(gt.width,gt.height,E.format,E.type);for(let At of E.layerUpdates){let $t=gt.data.subarray(At*at/gt.data.BYTES_PER_ELEMENT,(At+1)*at/gt.data.BYTES_PER_ELEMENT);e.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,K,0,0,At,gt.width,gt.height,1,pt,$t,0,0)}E.clearLayerUpdates()}else e.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,K,0,0,0,gt.width,gt.height,st.depth,pt,gt.data,0,0)}else e.compressedTexImage3D(n.TEXTURE_2D_ARRAY,K,Rt,gt.width,gt.height,st.depth,0,gt.data,0,0);else console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else Bt?O&&e.texSubImage3D(n.TEXTURE_2D_ARRAY,K,0,0,0,gt.width,gt.height,st.depth,pt,Ht,gt.data):e.texImage3D(n.TEXTURE_2D_ARRAY,K,Rt,gt.width,gt.height,st.depth,0,pt,Ht,gt.data)}else{Bt&&oe&&e.texStorage2D(n.TEXTURE_2D,rt,Rt,Nt[0].width,Nt[0].height);for(let K=0,J=Nt.length;K<J;K++)gt=Nt[K],E.format!==ln?pt!==null?Bt?O&&e.compressedTexSubImage2D(n.TEXTURE_2D,K,0,0,gt.width,gt.height,pt,gt.data):e.compressedTexImage2D(n.TEXTURE_2D,K,Rt,gt.width,gt.height,0,gt.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):Bt?O&&e.texSubImage2D(n.TEXTURE_2D,K,0,0,gt.width,gt.height,pt,Ht,gt.data):e.texImage2D(n.TEXTURE_2D,K,Rt,gt.width,gt.height,0,pt,Ht,gt.data)}else if(E.isDataArrayTexture)if(Bt){if(oe&&e.texStorage3D(n.TEXTURE_2D_ARRAY,rt,Rt,st.width,st.height,st.depth),O)if(E.layerUpdates.size>0){let K=du(st.width,st.height,E.format,E.type);for(let J of E.layerUpdates){let at=st.data.subarray(J*K/st.data.BYTES_PER_ELEMENT,(J+1)*K/st.data.BYTES_PER_ELEMENT);e.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,J,st.width,st.height,1,pt,Ht,at)}E.clearLayerUpdates()}else e.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,st.width,st.height,st.depth,pt,Ht,st.data)}else e.texImage3D(n.TEXTURE_2D_ARRAY,0,Rt,st.width,st.height,st.depth,0,pt,Ht,st.data);else if(E.isData3DTexture)Bt?(oe&&e.texStorage3D(n.TEXTURE_3D,rt,Rt,st.width,st.height,st.depth),O&&e.texSubImage3D(n.TEXTURE_3D,0,0,0,0,st.width,st.height,st.depth,pt,Ht,st.data)):e.texImage3D(n.TEXTURE_3D,0,Rt,st.width,st.height,st.depth,0,pt,Ht,st.data);else if(E.isFramebufferTexture){if(oe)if(Bt)e.texStorage2D(n.TEXTURE_2D,rt,Rt,st.width,st.height);else{let K=st.width,J=st.height;for(let at=0;at<rt;at++)e.texImage2D(n.TEXTURE_2D,at,Rt,K,J,0,pt,Ht,null),K>>=1,J>>=1}}else if(Nt.length>0){if(Bt&&oe){let K=Dt(Nt[0]);e.texStorage2D(n.TEXTURE_2D,rt,Rt,K.width,K.height)}for(let K=0,J=Nt.length;K<J;K++)gt=Nt[K],Bt?O&&e.texSubImage2D(n.TEXTURE_2D,K,0,0,pt,Ht,gt):e.texImage2D(n.TEXTURE_2D,K,Rt,pt,Ht,gt);E.generateMipmaps=!1}else if(Bt){if(oe){let K=Dt(st);e.texStorage2D(n.TEXTURE_2D,rt,Rt,K.width,K.height)}O&&e.texSubImage2D(n.TEXTURE_2D,0,0,0,pt,Ht,st)}else e.texImage2D(n.TEXTURE_2D,0,Rt,pt,Ht,st);u(E)&&g(tt),bt.__version=Q.version,E.onUpdate&&E.onUpdate(E)}I.__version=E.version}function X(I,E,q){if(E.image.length!==6)return;let tt=Z(I,E),it=E.source;e.bindTexture(n.TEXTURE_CUBE_MAP,I.__webglTexture,n.TEXTURE0+q);let Q=i.get(it);if(it.version!==Q.__version||tt===!0){e.activeTexture(n.TEXTURE0+q);let bt=Jt.getPrimaries(Jt.workingColorSpace),ct=E.colorSpace===ii?null:Jt.getPrimaries(E.colorSpace),mt=E.colorSpace===ii||bt===ct?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,E.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,E.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,E.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,mt);let Ut=E.isCompressedTexture||E.image[0].isCompressedTexture,st=E.image[0]&&E.image[0].isDataTexture,pt=[];for(let J=0;J<6;J++)!Ut&&!st?pt[J]=y(E.image[J],!0,s.maxCubemapSize):pt[J]=st?E.image[J].image:E.image[J],pt[J]=Lt(E,pt[J]);let Ht=pt[0],Rt=r.convert(E.format,E.colorSpace),gt=r.convert(E.type),Nt=_(E.internalFormat,Rt,gt,E.colorSpace),Bt=E.isVideoTexture!==!0,oe=Q.__version===void 0||tt===!0,O=it.dataReady,rt=f(E,Ht);ht(n.TEXTURE_CUBE_MAP,E);let K;if(Ut){Bt&&oe&&e.texStorage2D(n.TEXTURE_CUBE_MAP,rt,Nt,Ht.width,Ht.height);for(let J=0;J<6;J++){K=pt[J].mipmaps;for(let at=0;at<K.length;at++){let At=K[at];E.format!==ln?Rt!==null?Bt?O&&e.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,at,0,0,At.width,At.height,Rt,At.data):e.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,at,Nt,At.width,At.height,0,At.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Bt?O&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,at,0,0,At.width,At.height,Rt,gt,At.data):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,at,Nt,At.width,At.height,0,Rt,gt,At.data)}}}else{if(K=E.mipmaps,Bt&&oe){K.length>0&&rt++;let J=Dt(pt[0]);e.texStorage2D(n.TEXTURE_CUBE_MAP,rt,Nt,J.width,J.height)}for(let J=0;J<6;J++)if(st){Bt?O&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,0,0,0,pt[J].width,pt[J].height,Rt,gt,pt[J].data):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,0,Nt,pt[J].width,pt[J].height,0,Rt,gt,pt[J].data);for(let at=0;at<K.length;at++){let $t=K[at].image[J].image;Bt?O&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,at+1,0,0,$t.width,$t.height,Rt,gt,$t.data):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,at+1,Nt,$t.width,$t.height,0,Rt,gt,$t.data)}}else{Bt?O&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,0,0,0,Rt,gt,pt[J]):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,0,Nt,Rt,gt,pt[J]);for(let at=0;at<K.length;at++){let At=K[at];Bt?O&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,at+1,0,0,Rt,gt,At.image[J]):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+J,at+1,Nt,Rt,gt,At.image[J])}}}u(E)&&g(n.TEXTURE_CUBE_MAP),Q.__version=it.version,E.onUpdate&&E.onUpdate(E)}I.__version=E.version}function et(I,E,q,tt,it,Q){let bt=r.convert(q.format,q.colorSpace),ct=r.convert(q.type),mt=_(q.internalFormat,bt,ct,q.colorSpace);if(!i.get(E).__hasExternalTextures){let st=Math.max(1,E.width>>Q),pt=Math.max(1,E.height>>Q);it===n.TEXTURE_3D||it===n.TEXTURE_2D_ARRAY?e.texImage3D(it,Q,mt,st,pt,E.depth,0,bt,ct,null):e.texImage2D(it,Q,mt,st,pt,0,bt,ct,null)}e.bindFramebuffer(n.FRAMEBUFFER,I),St(E)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,tt,it,i.get(q).__webglTexture,0,Qt(E)):(it===n.TEXTURE_2D||it>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&it<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,tt,it,i.get(q).__webglTexture,Q),e.bindFramebuffer(n.FRAMEBUFFER,null)}function ut(I,E,q){if(n.bindRenderbuffer(n.RENDERBUFFER,I),E.depthBuffer){let tt=E.depthTexture,it=tt&&tt.isDepthTexture?tt.type:null,Q=M(E.stencilBuffer,it),bt=E.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,ct=Qt(E);St(E)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ct,Q,E.width,E.height):q?n.renderbufferStorageMultisample(n.RENDERBUFFER,ct,Q,E.width,E.height):n.renderbufferStorage(n.RENDERBUFFER,Q,E.width,E.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,bt,n.RENDERBUFFER,I)}else{let tt=E.textures;for(let it=0;it<tt.length;it++){let Q=tt[it],bt=r.convert(Q.format,Q.colorSpace),ct=r.convert(Q.type),mt=_(Q.internalFormat,bt,ct,Q.colorSpace),Ut=Qt(E);q&&St(E)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,Ut,mt,E.width,E.height):St(E)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,Ut,mt,E.width,E.height):n.renderbufferStorage(n.RENDERBUFFER,mt,E.width,E.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function dt(I,E){if(E&&E.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(e.bindFramebuffer(n.FRAMEBUFFER,I),!(E.depthTexture&&E.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(E.depthTexture).__webglTexture||E.depthTexture.image.width!==E.width||E.depthTexture.image.height!==E.height)&&(E.depthTexture.image.width=E.width,E.depthTexture.image.height=E.height,E.depthTexture.needsUpdate=!0),H(E.depthTexture,0);let tt=i.get(E.depthTexture).__webglTexture,it=Qt(E);if(E.depthTexture.format===xs)St(E)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,tt,0,it):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,tt,0);else if(E.depthTexture.format===Es)St(E)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,tt,0,it):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,tt,0);else throw new Error("Unknown depthTexture format")}function Mt(I){let E=i.get(I),q=I.isWebGLCubeRenderTarget===!0;if(I.depthTexture&&!E.__autoAllocateDepthBuffer){if(q)throw new Error("target.depthTexture not supported in Cube render targets");dt(E.__webglFramebuffer,I)}else if(q){E.__webglDepthbuffer=[];for(let tt=0;tt<6;tt++)e.bindFramebuffer(n.FRAMEBUFFER,E.__webglFramebuffer[tt]),E.__webglDepthbuffer[tt]=n.createRenderbuffer(),ut(E.__webglDepthbuffer[tt],I,!1)}else e.bindFramebuffer(n.FRAMEBUFFER,E.__webglFramebuffer),E.__webglDepthbuffer=n.createRenderbuffer(),ut(E.__webglDepthbuffer,I,!1);e.bindFramebuffer(n.FRAMEBUFFER,null)}function _t(I,E,q){let tt=i.get(I);E!==void 0&&et(tt.__webglFramebuffer,I,I.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),q!==void 0&&Mt(I)}function zt(I){let E=I.texture,q=i.get(I),tt=i.get(E);I.addEventListener("dispose",A);let it=I.textures,Q=I.isWebGLCubeRenderTarget===!0,bt=it.length>1;if(bt||(tt.__webglTexture===void 0&&(tt.__webglTexture=n.createTexture()),tt.__version=E.version,o.memory.textures++),Q){q.__webglFramebuffer=[];for(let ct=0;ct<6;ct++)if(E.mipmaps&&E.mipmaps.length>0){q.__webglFramebuffer[ct]=[];for(let mt=0;mt<E.mipmaps.length;mt++)q.__webglFramebuffer[ct][mt]=n.createFramebuffer()}else q.__webglFramebuffer[ct]=n.createFramebuffer()}else{if(E.mipmaps&&E.mipmaps.length>0){q.__webglFramebuffer=[];for(let ct=0;ct<E.mipmaps.length;ct++)q.__webglFramebuffer[ct]=n.createFramebuffer()}else q.__webglFramebuffer=n.createFramebuffer();if(bt)for(let ct=0,mt=it.length;ct<mt;ct++){let Ut=i.get(it[ct]);Ut.__webglTexture===void 0&&(Ut.__webglTexture=n.createTexture(),o.memory.textures++)}if(I.samples>0&&St(I)===!1){q.__webglMultisampledFramebuffer=n.createFramebuffer(),q.__webglColorRenderbuffer=[],e.bindFramebuffer(n.FRAMEBUFFER,q.__webglMultisampledFramebuffer);for(let ct=0;ct<it.length;ct++){let mt=it[ct];q.__webglColorRenderbuffer[ct]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,q.__webglColorRenderbuffer[ct]);let Ut=r.convert(mt.format,mt.colorSpace),st=r.convert(mt.type),pt=_(mt.internalFormat,Ut,st,mt.colorSpace,I.isXRRenderTarget===!0),Ht=Qt(I);n.renderbufferStorageMultisample(n.RENDERBUFFER,Ht,pt,I.width,I.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ct,n.RENDERBUFFER,q.__webglColorRenderbuffer[ct])}n.bindRenderbuffer(n.RENDERBUFFER,null),I.depthBuffer&&(q.__webglDepthRenderbuffer=n.createRenderbuffer(),ut(q.__webglDepthRenderbuffer,I,!0)),e.bindFramebuffer(n.FRAMEBUFFER,null)}}if(Q){e.bindTexture(n.TEXTURE_CUBE_MAP,tt.__webglTexture),ht(n.TEXTURE_CUBE_MAP,E);for(let ct=0;ct<6;ct++)if(E.mipmaps&&E.mipmaps.length>0)for(let mt=0;mt<E.mipmaps.length;mt++)et(q.__webglFramebuffer[ct][mt],I,E,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+ct,mt);else et(q.__webglFramebuffer[ct],I,E,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+ct,0);u(E)&&g(n.TEXTURE_CUBE_MAP),e.unbindTexture()}else if(bt){for(let ct=0,mt=it.length;ct<mt;ct++){let Ut=it[ct],st=i.get(Ut);e.bindTexture(n.TEXTURE_2D,st.__webglTexture),ht(n.TEXTURE_2D,Ut),et(q.__webglFramebuffer,I,Ut,n.COLOR_ATTACHMENT0+ct,n.TEXTURE_2D,0),u(Ut)&&g(n.TEXTURE_2D)}e.unbindTexture()}else{let ct=n.TEXTURE_2D;if((I.isWebGL3DRenderTarget||I.isWebGLArrayRenderTarget)&&(ct=I.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),e.bindTexture(ct,tt.__webglTexture),ht(ct,E),E.mipmaps&&E.mipmaps.length>0)for(let mt=0;mt<E.mipmaps.length;mt++)et(q.__webglFramebuffer[mt],I,E,n.COLOR_ATTACHMENT0,ct,mt);else et(q.__webglFramebuffer,I,E,n.COLOR_ATTACHMENT0,ct,0);u(E)&&g(ct),e.unbindTexture()}I.depthBuffer&&Mt(I)}function le(I){let E=I.textures;for(let q=0,tt=E.length;q<tt;q++){let it=E[q];if(u(it)){let Q=I.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,bt=i.get(it).__webglTexture;e.bindTexture(Q,bt),g(Q),e.unbindTexture()}}}let L=[],fe=[];function Kt(I){if(I.samples>0){if(St(I)===!1){let E=I.textures,q=I.width,tt=I.height,it=n.COLOR_BUFFER_BIT,Q=I.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,bt=i.get(I),ct=E.length>1;if(ct)for(let mt=0;mt<E.length;mt++)e.bindFramebuffer(n.FRAMEBUFFER,bt.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+mt,n.RENDERBUFFER,null),e.bindFramebuffer(n.FRAMEBUFFER,bt.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+mt,n.TEXTURE_2D,null,0);e.bindFramebuffer(n.READ_FRAMEBUFFER,bt.__webglMultisampledFramebuffer),e.bindFramebuffer(n.DRAW_FRAMEBUFFER,bt.__webglFramebuffer);for(let mt=0;mt<E.length;mt++){if(I.resolveDepthBuffer&&(I.depthBuffer&&(it|=n.DEPTH_BUFFER_BIT),I.stencilBuffer&&I.resolveStencilBuffer&&(it|=n.STENCIL_BUFFER_BIT)),ct){n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,bt.__webglColorRenderbuffer[mt]);let Ut=i.get(E[mt]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,Ut,0)}n.blitFramebuffer(0,0,q,tt,0,0,q,tt,it,n.NEAREST),l===!0&&(L.length=0,fe.length=0,L.push(n.COLOR_ATTACHMENT0+mt),I.depthBuffer&&I.resolveDepthBuffer===!1&&(L.push(Q),fe.push(Q),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,fe)),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,L))}if(e.bindFramebuffer(n.READ_FRAMEBUFFER,null),e.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),ct)for(let mt=0;mt<E.length;mt++){e.bindFramebuffer(n.FRAMEBUFFER,bt.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+mt,n.RENDERBUFFER,bt.__webglColorRenderbuffer[mt]);let Ut=i.get(E[mt]).__webglTexture;e.bindFramebuffer(n.FRAMEBUFFER,bt.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+mt,n.TEXTURE_2D,Ut,0)}e.bindFramebuffer(n.DRAW_FRAMEBUFFER,bt.__webglMultisampledFramebuffer)}else if(I.depthBuffer&&I.resolveDepthBuffer===!1&&l){let E=I.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[E])}}}function Qt(I){return Math.min(s.maxSamples,I.samples)}function St(I){let E=i.get(I);return I.samples>0&&t.has("WEBGL_multisampled_render_to_texture")===!0&&E.__useRenderToTexture!==!1}function pe(I){let E=o.render.frame;d.get(I)!==E&&(d.set(I,E),I.update())}function Lt(I,E){let q=I.colorSpace,tt=I.format,it=I.type;return I.isCompressedTexture===!0||I.isVideoTexture===!0||q!==di&&q!==ii&&(Jt.getTransfer(q)===ie?(tt!==ln||it!==zn)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",q)),E}function Dt(I){return typeof HTMLImageElement<"u"&&I instanceof HTMLImageElement?(c.width=I.naturalWidth||I.width,c.height=I.naturalHeight||I.height):typeof VideoFrame<"u"&&I instanceof VideoFrame?(c.width=I.displayWidth,c.height=I.displayHeight):(c.width=I.width,c.height=I.height),c}this.allocateTextureUnit=D,this.resetTextureUnits=R,this.setTexture2D=H,this.setTexture2DArray=G,this.setTexture3D=V,this.setTextureCube=Y,this.rebindTextures=_t,this.setupRenderTarget=zt,this.updateRenderTargetMipmap=le,this.updateMultisampleRenderTarget=Kt,this.setupDepthRenderbuffer=Mt,this.setupFrameBufferTexture=et,this.useMultisampledRTT=St}function cx(n,t){function e(i,s=ii){let r,o=Jt.getTransfer(s);if(i===zn)return n.UNSIGNED_BYTE;if(i===Rc)return n.UNSIGNED_SHORT_4_4_4_4;if(i===Ic)return n.UNSIGNED_SHORT_5_5_5_1;if(i===Tu)return n.UNSIGNED_INT_5_9_9_9_REV;if(i===Eu)return n.BYTE;if(i===Au)return n.SHORT;if(i===er)return n.UNSIGNED_SHORT;if(i===Cc)return n.INT;if(i===Ni)return n.UNSIGNED_INT;if(i===Fn)return n.FLOAT;if(i===dr)return n.HALF_FLOAT;if(i===Cu)return n.ALPHA;if(i===Ru)return n.RGB;if(i===ln)return n.RGBA;if(i===Iu)return n.LUMINANCE;if(i===Pu)return n.LUMINANCE_ALPHA;if(i===xs)return n.DEPTH_COMPONENT;if(i===Es)return n.DEPTH_STENCIL;if(i===Lu)return n.RED;if(i===Pc)return n.RED_INTEGER;if(i===Nu)return n.RG;if(i===Lc)return n.RG_INTEGER;if(i===Nc)return n.RGBA_INTEGER;if(i===ho||i===uo||i===fo||i===po)if(o===ie)if(r=t.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(i===ho)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(i===uo)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(i===fo)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(i===po)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=t.get("WEBGL_compressed_texture_s3tc"),r!==null){if(i===ho)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(i===uo)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(i===fo)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(i===po)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(i===xl||i===_l||i===Ml||i===wl)if(r=t.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(i===xl)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(i===_l)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(i===Ml)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(i===wl)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(i===Sl||i===bl||i===El)if(r=t.get("WEBGL_compressed_texture_etc"),r!==null){if(i===Sl||i===bl)return o===ie?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(i===El)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(i===Al||i===Tl||i===Cl||i===Rl||i===Il||i===Pl||i===Ll||i===Nl||i===Dl||i===Ul||i===Ol||i===kl||i===Fl||i===Bl)if(r=t.get("WEBGL_compressed_texture_astc"),r!==null){if(i===Al)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(i===Tl)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(i===Cl)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(i===Rl)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(i===Il)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(i===Pl)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(i===Ll)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(i===Nl)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(i===Dl)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(i===Ul)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(i===Ol)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(i===kl)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(i===Fl)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(i===Bl)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(i===mo||i===zl||i===Hl)if(r=t.get("EXT_texture_compression_bptc"),r!==null){if(i===mo)return o===ie?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(i===zl)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(i===Hl)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(i===Du||i===Vl||i===$l||i===Wl)if(r=t.get("EXT_texture_compression_rgtc"),r!==null){if(i===mo)return r.COMPRESSED_RED_RGTC1_EXT;if(i===Vl)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(i===$l)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(i===Wl)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return i===bs?n.UNSIGNED_INT_24_8:n[i]!==void 0?n[i]:null}return{convert:e}}var ac=class extends Ne{constructor(t=[]){super(),this.isArrayCamera=!0,this.cameras=t}},vs=class extends be{constructor(){super(),this.isGroup=!0,this.type="Group"}},dx={type:"move"},tr=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new vs,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new vs,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new B,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new B),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new vs,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new B,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new B),this._grip}dispatchEvent(t){return this._targetRay!==null&&this._targetRay.dispatchEvent(t),this._grip!==null&&this._grip.dispatchEvent(t),this._hand!==null&&this._hand.dispatchEvent(t),this}connect(t){if(t&&t.hand){let e=this._hand;if(e)for(let i of t.hand.values())this._getHandJoint(e,i)}return this.dispatchEvent({type:"connected",data:t}),this}disconnect(t){return this.dispatchEvent({type:"disconnected",data:t}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(t,e,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(t&&e.session.visibilityState!=="visible-blurred"){if(c&&t.hand){o=!0;for(let y of t.hand.values()){let u=e.getJointPose(y,i),g=this._getHandJoint(c,y);u!==null&&(g.matrix.fromArray(u.transform.matrix),g.matrix.decompose(g.position,g.rotation,g.scale),g.matrixWorldNeedsUpdate=!0,g.jointRadius=u.radius),g.visible=u!==null}let d=c.joints["index-finger-tip"],h=c.joints["thumb-tip"],p=d.position.distanceTo(h.position),m=.02,v=.005;c.inputState.pinching&&p>m+v?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:t.handedness,target:this})):!c.inputState.pinching&&p<=m-v&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:t.handedness,target:this}))}else l!==null&&t.gripSpace&&(r=e.getPose(t.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=e.getPose(t.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(dx)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(t,e){if(t.joints[e.jointName]===void 0){let i=new vs;i.matrixAutoUpdate=!1,i.visible=!1,t.joints[e.jointName]=i,t.add(i)}return t.joints[e.jointName]}},hx=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,ux=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,lc=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(t,e,i){if(this.texture===null){let s=new Ge,r=t.properties.get(s);r.__webglTexture=e.texture,(e.depthNear!=i.depthNear||e.depthFar!=i.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=s}}getMesh(t){if(this.texture!==null&&this.mesh===null){let e=t.cameras[0].viewport,i=new Sn({vertexShader:hx,fragmentShader:ux,uniforms:{depthColor:{value:this.texture},depthWidth:{value:e.z},depthHeight:{value:e.w}}});this.mesh=new jt(new Po(20,20),i)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},cc=class extends li{constructor(t,e){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,d=null,h=null,p=null,m=null,v=null,y=new lc,u=e.getContextAttributes(),g=null,_=null,M=[],f=[],S=new Pt,A=null,T=new Ne;T.layers.enable(1),T.viewport=new _e;let P=new Ne;P.layers.enable(2),P.viewport=new _e;let b=[T,P],w=new ac;w.layers.enable(1),w.layers.enable(2);let R=null,D=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(X){let et=M[X];return et===void 0&&(et=new tr,M[X]=et),et.getTargetRaySpace()},this.getControllerGrip=function(X){let et=M[X];return et===void 0&&(et=new tr,M[X]=et),et.getGripSpace()},this.getHand=function(X){let et=M[X];return et===void 0&&(et=new tr,M[X]=et),et.getHandSpace()};function N(X){let et=f.indexOf(X.inputSource);if(et===-1)return;let ut=M[et];ut!==void 0&&(ut.update(X.inputSource,X.frame,c||o),ut.dispatchEvent({type:X.type,data:X.inputSource}))}function H(){s.removeEventListener("select",N),s.removeEventListener("selectstart",N),s.removeEventListener("selectend",N),s.removeEventListener("squeeze",N),s.removeEventListener("squeezestart",N),s.removeEventListener("squeezeend",N),s.removeEventListener("end",H),s.removeEventListener("inputsourceschange",G);for(let X=0;X<M.length;X++){let et=f[X];et!==null&&(f[X]=null,M[X].disconnect(et))}R=null,D=null,y.reset(),t.setRenderTarget(g),m=null,p=null,h=null,s=null,_=null,xt.stop(),i.isPresenting=!1,t.setPixelRatio(A),t.setSize(S.width,S.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(X){r=X,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(X){a=X,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(X){c=X},this.getBaseLayer=function(){return p!==null?p:m},this.getBinding=function(){return h},this.getFrame=function(){return v},this.getSession=function(){return s},this.setSession=async function(X){if(s=X,s!==null){if(g=t.getRenderTarget(),s.addEventListener("select",N),s.addEventListener("selectstart",N),s.addEventListener("selectend",N),s.addEventListener("squeeze",N),s.addEventListener("squeezestart",N),s.addEventListener("squeezeend",N),s.addEventListener("end",H),s.addEventListener("inputsourceschange",G),u.xrCompatible!==!0&&await e.makeXRCompatible(),A=t.getPixelRatio(),t.getSize(S),s.renderState.layers===void 0){let et={antialias:u.antialias,alpha:!0,depth:u.depth,stencil:u.stencil,framebufferScaleFactor:r};m=new XRWebGLLayer(s,e,et),s.updateRenderState({baseLayer:m}),t.setPixelRatio(1),t.setSize(m.framebufferWidth,m.framebufferHeight,!1),_=new Hn(m.framebufferWidth,m.framebufferHeight,{format:ln,type:zn,colorSpace:t.outputColorSpace,stencilBuffer:u.stencil})}else{let et=null,ut=null,dt=null;u.depth&&(dt=u.stencil?e.DEPTH24_STENCIL8:e.DEPTH_COMPONENT24,et=u.stencil?Es:xs,ut=u.stencil?bs:Ni);let Mt={colorFormat:e.RGBA8,depthFormat:dt,scaleFactor:r};h=new XRWebGLBinding(s,e),p=h.createProjectionLayer(Mt),s.updateRenderState({layers:[p]}),t.setPixelRatio(1),t.setSize(p.textureWidth,p.textureHeight,!1),_=new Hn(p.textureWidth,p.textureHeight,{format:ln,type:zn,depthTexture:new Do(p.textureWidth,p.textureHeight,ut,void 0,void 0,void 0,void 0,void 0,void 0,et),stencilBuffer:u.stencil,colorSpace:t.outputColorSpace,samples:u.antialias?4:0,resolveDepthBuffer:p.ignoreDepthValues===!1})}_.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),xt.setContext(s),xt.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return y.getDepthTexture()};function G(X){for(let et=0;et<X.removed.length;et++){let ut=X.removed[et],dt=f.indexOf(ut);dt>=0&&(f[dt]=null,M[dt].disconnect(ut))}for(let et=0;et<X.added.length;et++){let ut=X.added[et],dt=f.indexOf(ut);if(dt===-1){for(let _t=0;_t<M.length;_t++)if(_t>=f.length){f.push(ut),dt=_t;break}else if(f[_t]===null){f[_t]=ut,dt=_t;break}if(dt===-1)break}let Mt=M[dt];Mt&&Mt.connect(ut)}}let V=new B,Y=new B;function U(X,et,ut){V.setFromMatrixPosition(et.matrixWorld),Y.setFromMatrixPosition(ut.matrixWorld);let dt=V.distanceTo(Y),Mt=et.projectionMatrix.elements,_t=ut.projectionMatrix.elements,zt=Mt[14]/(Mt[10]-1),le=Mt[14]/(Mt[10]+1),L=(Mt[9]+1)/Mt[5],fe=(Mt[9]-1)/Mt[5],Kt=(Mt[8]-1)/Mt[0],Qt=(_t[8]+1)/_t[0],St=zt*Kt,pe=zt*Qt,Lt=dt/(-Kt+Qt),Dt=Lt*-Kt;et.matrixWorld.decompose(X.position,X.quaternion,X.scale),X.translateX(Dt),X.translateZ(Lt),X.matrixWorld.compose(X.position,X.quaternion,X.scale),X.matrixWorldInverse.copy(X.matrixWorld).invert();let I=zt+Lt,E=le+Lt,q=St-Dt,tt=pe+(dt-Dt),it=L*le/E*I,Q=fe*le/E*I;X.projectionMatrix.makePerspective(q,tt,it,Q,I,E),X.projectionMatrixInverse.copy(X.projectionMatrix).invert()}function j(X,et){et===null?X.matrixWorld.copy(X.matrix):X.matrixWorld.multiplyMatrices(et.matrixWorld,X.matrix),X.matrixWorldInverse.copy(X.matrixWorld).invert()}this.updateCamera=function(X){if(s===null)return;y.texture!==null&&(X.near=y.depthNear,X.far=y.depthFar),w.near=P.near=T.near=X.near,w.far=P.far=T.far=X.far,(R!==w.near||D!==w.far)&&(s.updateRenderState({depthNear:w.near,depthFar:w.far}),R=w.near,D=w.far,T.near=R,T.far=D,P.near=R,P.far=D,T.updateProjectionMatrix(),P.updateProjectionMatrix(),X.updateProjectionMatrix());let et=X.parent,ut=w.cameras;j(w,et);for(let dt=0;dt<ut.length;dt++)j(ut[dt],et);ut.length===2?U(w,T,P):w.projectionMatrix.copy(T.projectionMatrix),nt(X,w,et)};function nt(X,et,ut){ut===null?X.matrix.copy(et.matrixWorld):(X.matrix.copy(ut.matrixWorld),X.matrix.invert(),X.matrix.multiply(et.matrixWorld)),X.matrix.decompose(X.position,X.quaternion,X.scale),X.updateMatrixWorld(!0),X.projectionMatrix.copy(et.projectionMatrix),X.projectionMatrixInverse.copy(et.projectionMatrixInverse),X.isPerspectiveCamera&&(X.fov=Xl*2*Math.atan(1/X.projectionMatrix.elements[5]),X.zoom=1)}this.getCamera=function(){return w},this.getFoveation=function(){if(!(p===null&&m===null))return l},this.setFoveation=function(X){l=X,p!==null&&(p.fixedFoveation=X),m!==null&&m.fixedFoveation!==void 0&&(m.fixedFoveation=X)},this.hasDepthSensing=function(){return y.texture!==null},this.getDepthSensingMesh=function(){return y.getMesh(w)};let ht=null;function Z(X,et){if(d=et.getViewerPose(c||o),v=et,d!==null){let ut=d.views;m!==null&&(t.setRenderTargetFramebuffer(_,m.framebuffer),t.setRenderTarget(_));let dt=!1;ut.length!==w.cameras.length&&(w.cameras.length=0,dt=!0);for(let _t=0;_t<ut.length;_t++){let zt=ut[_t],le=null;if(m!==null)le=m.getViewport(zt);else{let fe=h.getViewSubImage(p,zt);le=fe.viewport,_t===0&&(t.setRenderTargetTextures(_,fe.colorTexture,p.ignoreDepthValues?void 0:fe.depthStencilTexture),t.setRenderTarget(_))}let L=b[_t];L===void 0&&(L=new Ne,L.layers.enable(_t),L.viewport=new _e,b[_t]=L),L.matrix.fromArray(zt.transform.matrix),L.matrix.decompose(L.position,L.quaternion,L.scale),L.projectionMatrix.fromArray(zt.projectionMatrix),L.projectionMatrixInverse.copy(L.projectionMatrix).invert(),L.viewport.set(le.x,le.y,le.width,le.height),_t===0&&(w.matrix.copy(L.matrix),w.matrix.decompose(w.position,w.quaternion,w.scale)),dt===!0&&w.cameras.push(L)}let Mt=s.enabledFeatures;if(Mt&&Mt.includes("depth-sensing")){let _t=h.getDepthInformation(ut[0]);_t&&_t.isValid&&_t.texture&&y.init(t,_t,s.renderState)}}for(let ut=0;ut<M.length;ut++){let dt=f[ut],Mt=M[ut];dt!==null&&Mt!==void 0&&Mt.update(dt,et,c||o)}ht&&ht(X,et),et.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:et}),v=null}let xt=new zu;xt.setAnimationLoop(Z),this.setAnimationLoop=function(X){ht=X},this.dispose=function(){}}},Ai=new Mn,fx=new ae;function px(n,t){function e(u,g){u.matrixAutoUpdate===!0&&u.updateMatrix(),g.value.copy(u.matrix)}function i(u,g){g.color.getRGB(u.fogColor.value,Bu(n)),g.isFog?(u.fogNear.value=g.near,u.fogFar.value=g.far):g.isFogExp2&&(u.fogDensity.value=g.density)}function s(u,g,_,M,f){g.isMeshBasicMaterial||g.isMeshLambertMaterial?r(u,g):g.isMeshToonMaterial?(r(u,g),h(u,g)):g.isMeshPhongMaterial?(r(u,g),d(u,g)):g.isMeshStandardMaterial?(r(u,g),p(u,g),g.isMeshPhysicalMaterial&&m(u,g,f)):g.isMeshMatcapMaterial?(r(u,g),v(u,g)):g.isMeshDepthMaterial?r(u,g):g.isMeshDistanceMaterial?(r(u,g),y(u,g)):g.isMeshNormalMaterial?r(u,g):g.isLineBasicMaterial?(o(u,g),g.isLineDashedMaterial&&a(u,g)):g.isPointsMaterial?l(u,g,_,M):g.isSpriteMaterial?c(u,g):g.isShadowMaterial?(u.color.value.copy(g.color),u.opacity.value=g.opacity):g.isShaderMaterial&&(g.uniformsNeedUpdate=!1)}function r(u,g){u.opacity.value=g.opacity,g.color&&u.diffuse.value.copy(g.color),g.emissive&&u.emissive.value.copy(g.emissive).multiplyScalar(g.emissiveIntensity),g.map&&(u.map.value=g.map,e(g.map,u.mapTransform)),g.alphaMap&&(u.alphaMap.value=g.alphaMap,e(g.alphaMap,u.alphaMapTransform)),g.bumpMap&&(u.bumpMap.value=g.bumpMap,e(g.bumpMap,u.bumpMapTransform),u.bumpScale.value=g.bumpScale,g.side===Ue&&(u.bumpScale.value*=-1)),g.normalMap&&(u.normalMap.value=g.normalMap,e(g.normalMap,u.normalMapTransform),u.normalScale.value.copy(g.normalScale),g.side===Ue&&u.normalScale.value.negate()),g.displacementMap&&(u.displacementMap.value=g.displacementMap,e(g.displacementMap,u.displacementMapTransform),u.displacementScale.value=g.displacementScale,u.displacementBias.value=g.displacementBias),g.emissiveMap&&(u.emissiveMap.value=g.emissiveMap,e(g.emissiveMap,u.emissiveMapTransform)),g.specularMap&&(u.specularMap.value=g.specularMap,e(g.specularMap,u.specularMapTransform)),g.alphaTest>0&&(u.alphaTest.value=g.alphaTest);let _=t.get(g),M=_.envMap,f=_.envMapRotation;M&&(u.envMap.value=M,Ai.copy(f),Ai.x*=-1,Ai.y*=-1,Ai.z*=-1,M.isCubeTexture&&M.isRenderTargetTexture===!1&&(Ai.y*=-1,Ai.z*=-1),u.envMapRotation.value.setFromMatrix4(fx.makeRotationFromEuler(Ai)),u.flipEnvMap.value=M.isCubeTexture&&M.isRenderTargetTexture===!1?-1:1,u.reflectivity.value=g.reflectivity,u.ior.value=g.ior,u.refractionRatio.value=g.refractionRatio),g.lightMap&&(u.lightMap.value=g.lightMap,u.lightMapIntensity.value=g.lightMapIntensity,e(g.lightMap,u.lightMapTransform)),g.aoMap&&(u.aoMap.value=g.aoMap,u.aoMapIntensity.value=g.aoMapIntensity,e(g.aoMap,u.aoMapTransform))}function o(u,g){u.diffuse.value.copy(g.color),u.opacity.value=g.opacity,g.map&&(u.map.value=g.map,e(g.map,u.mapTransform))}function a(u,g){u.dashSize.value=g.dashSize,u.totalSize.value=g.dashSize+g.gapSize,u.scale.value=g.scale}function l(u,g,_,M){u.diffuse.value.copy(g.color),u.opacity.value=g.opacity,u.size.value=g.size*_,u.scale.value=M*.5,g.map&&(u.map.value=g.map,e(g.map,u.uvTransform)),g.alphaMap&&(u.alphaMap.value=g.alphaMap,e(g.alphaMap,u.alphaMapTransform)),g.alphaTest>0&&(u.alphaTest.value=g.alphaTest)}function c(u,g){u.diffuse.value.copy(g.color),u.opacity.value=g.opacity,u.rotation.value=g.rotation,g.map&&(u.map.value=g.map,e(g.map,u.mapTransform)),g.alphaMap&&(u.alphaMap.value=g.alphaMap,e(g.alphaMap,u.alphaMapTransform)),g.alphaTest>0&&(u.alphaTest.value=g.alphaTest)}function d(u,g){u.specular.value.copy(g.specular),u.shininess.value=Math.max(g.shininess,1e-4)}function h(u,g){g.gradientMap&&(u.gradientMap.value=g.gradientMap)}function p(u,g){u.metalness.value=g.metalness,g.metalnessMap&&(u.metalnessMap.value=g.metalnessMap,e(g.metalnessMap,u.metalnessMapTransform)),u.roughness.value=g.roughness,g.roughnessMap&&(u.roughnessMap.value=g.roughnessMap,e(g.roughnessMap,u.roughnessMapTransform)),g.envMap&&(u.envMapIntensity.value=g.envMapIntensity)}function m(u,g,_){u.ior.value=g.ior,g.sheen>0&&(u.sheenColor.value.copy(g.sheenColor).multiplyScalar(g.sheen),u.sheenRoughness.value=g.sheenRoughness,g.sheenColorMap&&(u.sheenColorMap.value=g.sheenColorMap,e(g.sheenColorMap,u.sheenColorMapTransform)),g.sheenRoughnessMap&&(u.sheenRoughnessMap.value=g.sheenRoughnessMap,e(g.sheenRoughnessMap,u.sheenRoughnessMapTransform))),g.clearcoat>0&&(u.clearcoat.value=g.clearcoat,u.clearcoatRoughness.value=g.clearcoatRoughness,g.clearcoatMap&&(u.clearcoatMap.value=g.clearcoatMap,e(g.clearcoatMap,u.clearcoatMapTransform)),g.clearcoatRoughnessMap&&(u.clearcoatRoughnessMap.value=g.clearcoatRoughnessMap,e(g.clearcoatRoughnessMap,u.clearcoatRoughnessMapTransform)),g.clearcoatNormalMap&&(u.clearcoatNormalMap.value=g.clearcoatNormalMap,e(g.clearcoatNormalMap,u.clearcoatNormalMapTransform),u.clearcoatNormalScale.value.copy(g.clearcoatNormalScale),g.side===Ue&&u.clearcoatNormalScale.value.negate())),g.dispersion>0&&(u.dispersion.value=g.dispersion),g.iridescence>0&&(u.iridescence.value=g.iridescence,u.iridescenceIOR.value=g.iridescenceIOR,u.iridescenceThicknessMinimum.value=g.iridescenceThicknessRange[0],u.iridescenceThicknessMaximum.value=g.iridescenceThicknessRange[1],g.iridescenceMap&&(u.iridescenceMap.value=g.iridescenceMap,e(g.iridescenceMap,u.iridescenceMapTransform)),g.iridescenceThicknessMap&&(u.iridescenceThicknessMap.value=g.iridescenceThicknessMap,e(g.iridescenceThicknessMap,u.iridescenceThicknessMapTransform))),g.transmission>0&&(u.transmission.value=g.transmission,u.transmissionSamplerMap.value=_.texture,u.transmissionSamplerSize.value.set(_.width,_.height),g.transmissionMap&&(u.transmissionMap.value=g.transmissionMap,e(g.transmissionMap,u.transmissionMapTransform)),u.thickness.value=g.thickness,g.thicknessMap&&(u.thicknessMap.value=g.thicknessMap,e(g.thicknessMap,u.thicknessMapTransform)),u.attenuationDistance.value=g.attenuationDistance,u.attenuationColor.value.copy(g.attenuationColor)),g.anisotropy>0&&(u.anisotropyVector.value.set(g.anisotropy*Math.cos(g.anisotropyRotation),g.anisotropy*Math.sin(g.anisotropyRotation)),g.anisotropyMap&&(u.anisotropyMap.value=g.anisotropyMap,e(g.anisotropyMap,u.anisotropyMapTransform))),u.specularIntensity.value=g.specularIntensity,u.specularColor.value.copy(g.specularColor),g.specularColorMap&&(u.specularColorMap.value=g.specularColorMap,e(g.specularColorMap,u.specularColorMapTransform)),g.specularIntensityMap&&(u.specularIntensityMap.value=g.specularIntensityMap,e(g.specularIntensityMap,u.specularIntensityMapTransform))}function v(u,g){g.matcap&&(u.matcap.value=g.matcap)}function y(u,g){let _=t.get(g).light;u.referencePosition.value.setFromMatrixPosition(_.matrixWorld),u.nearDistance.value=_.shadow.camera.near,u.farDistance.value=_.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function mx(n,t,e,i){let s={},r={},o=[],a=n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS);function l(_,M){let f=M.program;i.uniformBlockBinding(_,f)}function c(_,M){let f=s[_.id];f===void 0&&(v(_),f=d(_),s[_.id]=f,_.addEventListener("dispose",u));let S=M.program;i.updateUBOMapping(_,S);let A=t.render.frame;r[_.id]!==A&&(p(_),r[_.id]=A)}function d(_){let M=h();_.__bindingPointIndex=M;let f=n.createBuffer(),S=_.__size,A=_.usage;return n.bindBuffer(n.UNIFORM_BUFFER,f),n.bufferData(n.UNIFORM_BUFFER,S,A),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,M,f),f}function h(){for(let _=0;_<a;_++)if(o.indexOf(_)===-1)return o.push(_),_;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function p(_){let M=s[_.id],f=_.uniforms,S=_.__cache;n.bindBuffer(n.UNIFORM_BUFFER,M);for(let A=0,T=f.length;A<T;A++){let P=Array.isArray(f[A])?f[A]:[f[A]];for(let b=0,w=P.length;b<w;b++){let R=P[b];if(m(R,A,b,S)===!0){let D=R.__offset,N=Array.isArray(R.value)?R.value:[R.value],H=0;for(let G=0;G<N.length;G++){let V=N[G],Y=y(V);typeof V=="number"||typeof V=="boolean"?(R.__data[0]=V,n.bufferSubData(n.UNIFORM_BUFFER,D+H,R.__data)):V.isMatrix3?(R.__data[0]=V.elements[0],R.__data[1]=V.elements[1],R.__data[2]=V.elements[2],R.__data[3]=0,R.__data[4]=V.elements[3],R.__data[5]=V.elements[4],R.__data[6]=V.elements[5],R.__data[7]=0,R.__data[8]=V.elements[6],R.__data[9]=V.elements[7],R.__data[10]=V.elements[8],R.__data[11]=0):(V.toArray(R.__data,H),H+=Y.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,D,R.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function m(_,M,f,S){let A=_.value,T=M+"_"+f;if(S[T]===void 0)return typeof A=="number"||typeof A=="boolean"?S[T]=A:S[T]=A.clone(),!0;{let P=S[T];if(typeof A=="number"||typeof A=="boolean"){if(P!==A)return S[T]=A,!0}else if(P.equals(A)===!1)return P.copy(A),!0}return!1}function v(_){let M=_.uniforms,f=0,S=16;for(let T=0,P=M.length;T<P;T++){let b=Array.isArray(M[T])?M[T]:[M[T]];for(let w=0,R=b.length;w<R;w++){let D=b[w],N=Array.isArray(D.value)?D.value:[D.value];for(let H=0,G=N.length;H<G;H++){let V=N[H],Y=y(V),U=f%S;U!==0&&S-U<Y.boundary&&(f+=S-U),D.__data=new Float32Array(Y.storage/Float32Array.BYTES_PER_ELEMENT),D.__offset=f,f+=Y.storage}}}let A=f%S;return A>0&&(f+=S-A),_.__size=f,_.__cache={},this}function y(_){let M={boundary:0,storage:0};return typeof _=="number"||typeof _=="boolean"?(M.boundary=4,M.storage=4):_.isVector2?(M.boundary=8,M.storage=8):_.isVector3||_.isColor?(M.boundary=16,M.storage=12):_.isVector4?(M.boundary=16,M.storage=16):_.isMatrix3?(M.boundary=48,M.storage=48):_.isMatrix4?(M.boundary=64,M.storage=64):_.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",_),M}function u(_){let M=_.target;M.removeEventListener("dispose",u);let f=o.indexOf(M.__bindingPointIndex);o.splice(f,1),n.deleteBuffer(s[M.id]),delete s[M.id],delete r[M.id]}function g(){for(let _ in s)n.deleteBuffer(s[_]);o=[],s={},r={}}return{bind:l,update:c,dispose:g}}var Uo=class{constructor(t={}){let{canvas:e=wm(),context:i=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:d="default",failIfMajorPerformanceCaveat:h=!1}=t;this.isWebGLRenderer=!0;let p;if(i!==null){if(typeof WebGLRenderingContext<"u"&&i instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");p=i.getContextAttributes().alpha}else p=o;let m=new Uint32Array(4),v=new Int32Array(4),y=null,u=null,g=[],_=[];this.domElement=e,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=yn,this.toneMapping=ri,this.toneMappingExposure=1;let M=this,f=!1,S=0,A=0,T=null,P=-1,b=null,w=new _e,R=new _e,D=null,N=new It(0),H=0,G=e.width,V=e.height,Y=1,U=null,j=null,nt=new _e(0,0,G,V),ht=new _e(0,0,G,V),Z=!1,xt=new ir,X=!1,et=!1,ut=new ae,dt=new B,Mt=new _e,_t={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},zt=!1;function le(){return T===null?Y:1}let L=i;function fe(C,F){return e.getContext(C,F)}try{let C={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:d,failIfMajorPerformanceCaveat:h};if("setAttribute"in e&&e.setAttribute("data-engine",`three.js r${Tc}`),e.addEventListener("webglcontextlost",K,!1),e.addEventListener("webglcontextrestored",J,!1),e.addEventListener("webglcontextcreationerror",at,!1),L===null){let F="webgl2";if(L=fe(F,C),L===null)throw fe(F)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}}catch(C){throw console.error("THREE.WebGLRenderer: "+C.message),C}let Kt,Qt,St,pe,Lt,Dt,I,E,q,tt,it,Q,bt,ct,mt,Ut,st,pt,Ht,Rt,gt,Nt,Bt,oe;function O(){Kt=new Nv(L),Kt.init(),Nt=new cx(L,Kt),Qt=new Tv(L,Kt,t,Nt),St=new ox(L),pe=new Ov(L),Lt=new Yy,Dt=new lx(L,Kt,St,Lt,Qt,Nt,pe),I=new Rv(M),E=new Lv(M),q=new $m(L),Bt=new Ev(L,q),tt=new Dv(L,q,pe,Bt),it=new Fv(L,tt,q,pe),Ht=new kv(L,Qt,Dt),Ut=new Cv(Lt),Q=new Xy(M,I,E,Kt,Qt,Bt,Ut),bt=new px(M,Lt),ct=new Zy,mt=new nx(Kt),pt=new bv(M,I,E,St,it,p,l),st=new rx(M,it,Qt),oe=new mx(L,pe,Qt,St),Rt=new Av(L,Kt,pe),gt=new Uv(L,Kt,pe),pe.programs=Q.programs,M.capabilities=Qt,M.extensions=Kt,M.properties=Lt,M.renderLists=ct,M.shadowMap=st,M.state=St,M.info=pe}O();let rt=new cc(M,L);this.xr=rt,this.getContext=function(){return L},this.getContextAttributes=function(){return L.getContextAttributes()},this.forceContextLoss=function(){let C=Kt.get("WEBGL_lose_context");C&&C.loseContext()},this.forceContextRestore=function(){let C=Kt.get("WEBGL_lose_context");C&&C.restoreContext()},this.getPixelRatio=function(){return Y},this.setPixelRatio=function(C){C!==void 0&&(Y=C,this.setSize(G,V,!1))},this.getSize=function(C){return C.set(G,V)},this.setSize=function(C,F,$=!0){if(rt.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}G=C,V=F,e.width=Math.floor(C*Y),e.height=Math.floor(F*Y),$===!0&&(e.style.width=C+"px",e.style.height=F+"px"),this.setViewport(0,0,C,F)},this.getDrawingBufferSize=function(C){return C.set(G*Y,V*Y).floor()},this.setDrawingBufferSize=function(C,F,$){G=C,V=F,Y=$,e.width=Math.floor(C*$),e.height=Math.floor(F*$),this.setViewport(0,0,C,F)},this.getCurrentViewport=function(C){return C.copy(w)},this.getViewport=function(C){return C.copy(nt)},this.setViewport=function(C,F,$,W){C.isVector4?nt.set(C.x,C.y,C.z,C.w):nt.set(C,F,$,W),St.viewport(w.copy(nt).multiplyScalar(Y).round())},this.getScissor=function(C){return C.copy(ht)},this.setScissor=function(C,F,$,W){C.isVector4?ht.set(C.x,C.y,C.z,C.w):ht.set(C,F,$,W),St.scissor(R.copy(ht).multiplyScalar(Y).round())},this.getScissorTest=function(){return Z},this.setScissorTest=function(C){St.setScissorTest(Z=C)},this.setOpaqueSort=function(C){U=C},this.setTransparentSort=function(C){j=C},this.getClearColor=function(C){return C.copy(pt.getClearColor())},this.setClearColor=function(){pt.setClearColor.apply(pt,arguments)},this.getClearAlpha=function(){return pt.getClearAlpha()},this.setClearAlpha=function(){pt.setClearAlpha.apply(pt,arguments)},this.clear=function(C=!0,F=!0,$=!0){let W=0;if(C){let z=!1;if(T!==null){let ot=T.texture.format;z=ot===Nc||ot===Lc||ot===Pc}if(z){let ot=T.texture.type,ft=ot===zn||ot===Ni||ot===er||ot===bs||ot===Rc||ot===Ic,vt=pt.getClearColor(),yt=pt.getClearAlpha(),Tt=vt.r,Ct=vt.g,Et=vt.b;ft?(m[0]=Tt,m[1]=Ct,m[2]=Et,m[3]=yt,L.clearBufferuiv(L.COLOR,0,m)):(v[0]=Tt,v[1]=Ct,v[2]=Et,v[3]=yt,L.clearBufferiv(L.COLOR,0,v))}else W|=L.COLOR_BUFFER_BIT}F&&(W|=L.DEPTH_BUFFER_BIT),$&&(W|=L.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),L.clear(W)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){e.removeEventListener("webglcontextlost",K,!1),e.removeEventListener("webglcontextrestored",J,!1),e.removeEventListener("webglcontextcreationerror",at,!1),ct.dispose(),mt.dispose(),Lt.dispose(),I.dispose(),E.dispose(),it.dispose(),Bt.dispose(),oe.dispose(),Q.dispose(),rt.dispose(),rt.removeEventListener("sessionstart",hn),rt.removeEventListener("sessionend",Zc),mi.stop()};function K(C){C.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),f=!0}function J(){console.log("THREE.WebGLRenderer: Context Restored."),f=!1;let C=pe.autoReset,F=st.enabled,$=st.autoUpdate,W=st.needsUpdate,z=st.type;O(),pe.autoReset=C,st.enabled=F,st.autoUpdate=$,st.needsUpdate=W,st.type=z}function at(C){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",C.statusMessage)}function At(C){let F=C.target;F.removeEventListener("dispose",At),$t(F)}function $t(C){me(C),Lt.remove(C)}function me(C){let F=Lt.get(C).programs;F!==void 0&&(F.forEach(function($){Q.releaseProgram($)}),C.isShaderMaterial&&Q.releaseShaderCache(C))}this.renderBufferDirect=function(C,F,$,W,z,ot){F===null&&(F=_t);let ft=z.isMesh&&z.matrixWorld.determinant()<0,vt=Of(C,F,$,W,z);St.setMaterial(W,ft);let yt=$.index,Tt=1;if(W.wireframe===!0){if(yt=tt.getWireframeAttribute($),yt===void 0)return;Tt=2}let Ct=$.drawRange,Et=$.attributes.position,Gt=Ct.start*Tt,ce=(Ct.start+Ct.count)*Tt;ot!==null&&(Gt=Math.max(Gt,ot.start*Tt),ce=Math.min(ce,(ot.start+ot.count)*Tt)),yt!==null?(Gt=Math.max(Gt,0),ce=Math.min(ce,yt.count)):Et!=null&&(Gt=Math.max(Gt,0),ce=Math.min(ce,Et.count));let de=ce-Gt;if(de<0||de===1/0)return;Bt.setup(z,W,vt,$,yt);let Oe,qt=Rt;if(yt!==null&&(Oe=q.get(yt),qt=gt,qt.setIndex(Oe)),z.isMesh)W.wireframe===!0?(St.setLineWidth(W.wireframeLinewidth*le()),qt.setMode(L.LINES)):qt.setMode(L.TRIANGLES);else if(z.isLine){let wt=W.linewidth;wt===void 0&&(wt=1),St.setLineWidth(wt*le()),z.isLineSegments?qt.setMode(L.LINES):z.isLineLoop?qt.setMode(L.LINE_LOOP):qt.setMode(L.LINE_STRIP)}else z.isPoints?qt.setMode(L.POINTS):z.isSprite&&qt.setMode(L.TRIANGLES);if(z.isBatchedMesh)if(z._multiDrawInstances!==null)qt.renderMultiDrawInstances(z._multiDrawStarts,z._multiDrawCounts,z._multiDrawCount,z._multiDrawInstances);else if(Kt.get("WEBGL_multi_draw"))qt.renderMultiDraw(z._multiDrawStarts,z._multiDrawCounts,z._multiDrawCount);else{let wt=z._multiDrawStarts,Te=z._multiDrawCounts,Xt=z._multiDrawCount,je=yt?q.get(yt).bytesPerElement:1,Vi=Lt.get(W).currentProgram.getUniforms();for(let ke=0;ke<Xt;ke++)Vi.setValue(L,"_gl_DrawID",ke),qt.render(wt[ke]/je,Te[ke])}else if(z.isInstancedMesh)qt.renderInstances(Gt,de,z.count);else if($.isInstancedBufferGeometry){let wt=$._maxInstanceCount!==void 0?$._maxInstanceCount:1/0,Te=Math.min($.instanceCount,wt);qt.renderInstances(Gt,de,Te)}else qt.render(Gt,de)};function Ae(C,F,$){C.transparent===!0&&C.side===on&&C.forceSinglePass===!1?(C.side=Ue,C.needsUpdate=!0,mr(C,F,$),C.side=ai,C.needsUpdate=!0,mr(C,F,$),C.side=on):mr(C,F,$)}this.compile=function(C,F,$=null){$===null&&($=C),u=mt.get($),u.init(F),_.push(u),$.traverseVisible(function(z){z.isLight&&z.layers.test(F.layers)&&(u.pushLight(z),z.castShadow&&u.pushShadow(z))}),C!==$&&C.traverseVisible(function(z){z.isLight&&z.layers.test(F.layers)&&(u.pushLight(z),z.castShadow&&u.pushShadow(z))}),u.setupLights();let W=new Set;return C.traverse(function(z){let ot=z.material;if(ot)if(Array.isArray(ot))for(let ft=0;ft<ot.length;ft++){let vt=ot[ft];Ae(vt,$,z),W.add(vt)}else Ae(ot,$,z),W.add(ot)}),_.pop(),u=null,W},this.compileAsync=function(C,F,$=null){let W=this.compile(C,F,$);return new Promise(z=>{function ot(){if(W.forEach(function(ft){Lt.get(ft).currentProgram.isReady()&&W.delete(ft)}),W.size===0){z(C);return}setTimeout(ot,10)}Kt.get("KHR_parallel_shader_compile")!==null?ot():setTimeout(ot,10)})};let Wt=null;function Cn(C){Wt&&Wt(C)}function hn(){mi.stop()}function Zc(){mi.start()}let mi=new zu;mi.setAnimationLoop(Cn),typeof self<"u"&&mi.setContext(self),this.setAnimationLoop=function(C){Wt=C,rt.setAnimationLoop(C),C===null?mi.stop():mi.start()},rt.addEventListener("sessionstart",hn),rt.addEventListener("sessionend",Zc),this.render=function(C,F){if(F!==void 0&&F.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(f===!0)return;if(C.matrixWorldAutoUpdate===!0&&C.updateMatrixWorld(),F.parent===null&&F.matrixWorldAutoUpdate===!0&&F.updateMatrixWorld(),rt.enabled===!0&&rt.isPresenting===!0&&(rt.cameraAutoUpdate===!0&&rt.updateCamera(F),F=rt.getCamera()),C.isScene===!0&&C.onBeforeRender(M,C,F,T),u=mt.get(C,_.length),u.init(F),_.push(u),ut.multiplyMatrices(F.projectionMatrix,F.matrixWorldInverse),xt.setFromProjectionMatrix(ut),et=this.localClippingEnabled,X=Ut.init(this.clippingPlanes,et),y=ct.get(C,g.length),y.init(),g.push(y),rt.enabled===!0&&rt.isPresenting===!0){let ot=M.xr.getDepthSensingMesh();ot!==null&&ra(ot,F,-1/0,M.sortObjects)}ra(C,F,0,M.sortObjects),y.finish(),M.sortObjects===!0&&y.sort(U,j),zt=rt.enabled===!1||rt.isPresenting===!1||rt.hasDepthSensing()===!1,zt&&pt.addToRenderList(y,C),this.info.render.frame++,X===!0&&Ut.beginShadows();let $=u.state.shadowsArray;st.render($,C,F),X===!0&&Ut.endShadows(),this.info.autoReset===!0&&this.info.reset();let W=y.opaque,z=y.transmissive;if(u.setupLights(),F.isArrayCamera){let ot=F.cameras;if(z.length>0)for(let ft=0,vt=ot.length;ft<vt;ft++){let yt=ot[ft];jc(W,z,C,yt)}zt&&pt.render(C);for(let ft=0,vt=ot.length;ft<vt;ft++){let yt=ot[ft];Jc(y,C,yt,yt.viewport)}}else z.length>0&&jc(W,z,C,F),zt&&pt.render(C),Jc(y,C,F);T!==null&&(Dt.updateMultisampleRenderTarget(T),Dt.updateRenderTargetMipmap(T)),C.isScene===!0&&C.onAfterRender(M,C,F),Bt.resetDefaultState(),P=-1,b=null,_.pop(),_.length>0?(u=_[_.length-1],X===!0&&Ut.setGlobalState(M.clippingPlanes,u.state.camera)):u=null,g.pop(),g.length>0?y=g[g.length-1]:y=null};function ra(C,F,$,W){if(C.visible===!1)return;if(C.layers.test(F.layers)){if(C.isGroup)$=C.renderOrder;else if(C.isLOD)C.autoUpdate===!0&&C.update(F);else if(C.isLight)u.pushLight(C),C.castShadow&&u.pushShadow(C);else if(C.isSprite){if(!C.frustumCulled||xt.intersectsSprite(C)){W&&Mt.setFromMatrixPosition(C.matrixWorld).applyMatrix4(ut);let ft=it.update(C),vt=C.material;vt.visible&&y.push(C,ft,vt,$,Mt.z,null)}}else if((C.isMesh||C.isLine||C.isPoints)&&(!C.frustumCulled||xt.intersectsObject(C))){let ft=it.update(C),vt=C.material;if(W&&(C.boundingSphere!==void 0?(C.boundingSphere===null&&C.computeBoundingSphere(),Mt.copy(C.boundingSphere.center)):(ft.boundingSphere===null&&ft.computeBoundingSphere(),Mt.copy(ft.boundingSphere.center)),Mt.applyMatrix4(C.matrixWorld).applyMatrix4(ut)),Array.isArray(vt)){let yt=ft.groups;for(let Tt=0,Ct=yt.length;Tt<Ct;Tt++){let Et=yt[Tt],Gt=vt[Et.materialIndex];Gt&&Gt.visible&&y.push(C,ft,Gt,$,Mt.z,Et)}}else vt.visible&&y.push(C,ft,vt,$,Mt.z,null)}}let ot=C.children;for(let ft=0,vt=ot.length;ft<vt;ft++)ra(ot[ft],F,$,W)}function Jc(C,F,$,W){let z=C.opaque,ot=C.transmissive,ft=C.transparent;u.setupLightsView($),X===!0&&Ut.setGlobalState(M.clippingPlanes,$),W&&St.viewport(w.copy(W)),z.length>0&&pr(z,F,$),ot.length>0&&pr(ot,F,$),ft.length>0&&pr(ft,F,$),St.buffers.depth.setTest(!0),St.buffers.depth.setMask(!0),St.buffers.color.setMask(!0),St.setPolygonOffset(!1)}function jc(C,F,$,W){if(($.isScene===!0?$.overrideMaterial:null)!==null)return;u.state.transmissionRenderTarget[W.id]===void 0&&(u.state.transmissionRenderTarget[W.id]=new Hn(1,1,{generateMipmaps:!0,type:Kt.has("EXT_color_buffer_half_float")||Kt.has("EXT_color_buffer_float")?dr:zn,minFilter:Pi,samples:4,stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:Jt.workingColorSpace}));let ot=u.state.transmissionRenderTarget[W.id],ft=W.viewport||w;ot.setSize(ft.z,ft.w);let vt=M.getRenderTarget();M.setRenderTarget(ot),M.getClearColor(N),H=M.getClearAlpha(),H<1&&M.setClearColor(16777215,.5),zt?pt.render($):M.clear();let yt=M.toneMapping;M.toneMapping=ri;let Tt=W.viewport;if(W.viewport!==void 0&&(W.viewport=void 0),u.setupLightsView(W),X===!0&&Ut.setGlobalState(M.clippingPlanes,W),pr(C,$,W),Dt.updateMultisampleRenderTarget(ot),Dt.updateRenderTargetMipmap(ot),Kt.has("WEBGL_multisampled_render_to_texture")===!1){let Ct=!1;for(let Et=0,Gt=F.length;Et<Gt;Et++){let ce=F[Et],de=ce.object,Oe=ce.geometry,qt=ce.material,wt=ce.group;if(qt.side===on&&de.layers.test(W.layers)){let Te=qt.side;qt.side=Ue,qt.needsUpdate=!0,Qc(de,$,W,Oe,qt,wt),qt.side=Te,qt.needsUpdate=!0,Ct=!0}}Ct===!0&&(Dt.updateMultisampleRenderTarget(ot),Dt.updateRenderTargetMipmap(ot))}M.setRenderTarget(vt),M.setClearColor(N,H),Tt!==void 0&&(W.viewport=Tt),M.toneMapping=yt}function pr(C,F,$){let W=F.isScene===!0?F.overrideMaterial:null;for(let z=0,ot=C.length;z<ot;z++){let ft=C[z],vt=ft.object,yt=ft.geometry,Tt=W===null?ft.material:W,Ct=ft.group;vt.layers.test($.layers)&&Qc(vt,F,$,yt,Tt,Ct)}}function Qc(C,F,$,W,z,ot){C.onBeforeRender(M,F,$,W,z,ot),C.modelViewMatrix.multiplyMatrices($.matrixWorldInverse,C.matrixWorld),C.normalMatrix.getNormalMatrix(C.modelViewMatrix),z.transparent===!0&&z.side===on&&z.forceSinglePass===!1?(z.side=Ue,z.needsUpdate=!0,M.renderBufferDirect($,F,W,z,C,ot),z.side=ai,z.needsUpdate=!0,M.renderBufferDirect($,F,W,z,C,ot),z.side=on):M.renderBufferDirect($,F,W,z,C,ot),C.onAfterRender(M,F,$,W,z,ot)}function mr(C,F,$){F.isScene!==!0&&(F=_t);let W=Lt.get(C),z=u.state.lights,ot=u.state.shadowsArray,ft=z.state.version,vt=Q.getParameters(C,z.state,ot,F,$),yt=Q.getProgramCacheKey(vt),Tt=W.programs;W.environment=C.isMeshStandardMaterial?F.environment:null,W.fog=F.fog,W.envMap=(C.isMeshStandardMaterial?E:I).get(C.envMap||W.environment),W.envMapRotation=W.environment!==null&&C.envMap===null?F.environmentRotation:C.envMapRotation,Tt===void 0&&(C.addEventListener("dispose",At),Tt=new Map,W.programs=Tt);let Ct=Tt.get(yt);if(Ct!==void 0){if(W.currentProgram===Ct&&W.lightsStateVersion===ft)return ed(C,vt),Ct}else vt.uniforms=Q.getUniforms(C),C.onBeforeCompile(vt,M),Ct=Q.acquireProgram(vt,yt),Tt.set(yt,Ct),W.uniforms=vt.uniforms;let Et=W.uniforms;return(!C.isShaderMaterial&&!C.isRawShaderMaterial||C.clipping===!0)&&(Et.clippingPlanes=Ut.uniform),ed(C,vt),W.needsLights=Ff(C),W.lightsStateVersion=ft,W.needsLights&&(Et.ambientLightColor.value=z.state.ambient,Et.lightProbe.value=z.state.probe,Et.directionalLights.value=z.state.directional,Et.directionalLightShadows.value=z.state.directionalShadow,Et.spotLights.value=z.state.spot,Et.spotLightShadows.value=z.state.spotShadow,Et.rectAreaLights.value=z.state.rectArea,Et.ltc_1.value=z.state.rectAreaLTC1,Et.ltc_2.value=z.state.rectAreaLTC2,Et.pointLights.value=z.state.point,Et.pointLightShadows.value=z.state.pointShadow,Et.hemisphereLights.value=z.state.hemi,Et.directionalShadowMap.value=z.state.directionalShadowMap,Et.directionalShadowMatrix.value=z.state.directionalShadowMatrix,Et.spotShadowMap.value=z.state.spotShadowMap,Et.spotLightMatrix.value=z.state.spotLightMatrix,Et.spotLightMap.value=z.state.spotLightMap,Et.pointShadowMap.value=z.state.pointShadowMap,Et.pointShadowMatrix.value=z.state.pointShadowMatrix),W.currentProgram=Ct,W.uniformsList=null,Ct}function td(C){if(C.uniformsList===null){let F=C.currentProgram.getUniforms();C.uniformsList=Ms.seqWithValue(F.seq,C.uniforms)}return C.uniformsList}function ed(C,F){let $=Lt.get(C);$.outputColorSpace=F.outputColorSpace,$.batching=F.batching,$.batchingColor=F.batchingColor,$.instancing=F.instancing,$.instancingColor=F.instancingColor,$.instancingMorph=F.instancingMorph,$.skinning=F.skinning,$.morphTargets=F.morphTargets,$.morphNormals=F.morphNormals,$.morphColors=F.morphColors,$.morphTargetsCount=F.morphTargetsCount,$.numClippingPlanes=F.numClippingPlanes,$.numIntersection=F.numClipIntersection,$.vertexAlphas=F.vertexAlphas,$.vertexTangents=F.vertexTangents,$.toneMapping=F.toneMapping}function Of(C,F,$,W,z){F.isScene!==!0&&(F=_t),Dt.resetTextureUnits();let ot=F.fog,ft=W.isMeshStandardMaterial?F.environment:null,vt=T===null?M.outputColorSpace:T.isXRRenderTarget===!0?T.texture.colorSpace:di,yt=(W.isMeshStandardMaterial?E:I).get(W.envMap||ft),Tt=W.vertexColors===!0&&!!$.attributes.color&&$.attributes.color.itemSize===4,Ct=!!$.attributes.tangent&&(!!W.normalMap||W.anisotropy>0),Et=!!$.morphAttributes.position,Gt=!!$.morphAttributes.normal,ce=!!$.morphAttributes.color,de=ri;W.toneMapped&&(T===null||T.isXRRenderTarget===!0)&&(de=M.toneMapping);let Oe=$.morphAttributes.position||$.morphAttributes.normal||$.morphAttributes.color,qt=Oe!==void 0?Oe.length:0,wt=Lt.get(W),Te=u.state.lights;if(X===!0&&(et===!0||C!==b)){let Xe=C===b&&W.id===P;Ut.setState(W,C,Xe)}let Xt=!1;W.version===wt.__version?(wt.needsLights&&wt.lightsStateVersion!==Te.state.version||wt.outputColorSpace!==vt||z.isBatchedMesh&&wt.batching===!1||!z.isBatchedMesh&&wt.batching===!0||z.isBatchedMesh&&wt.batchingColor===!0&&z.colorTexture===null||z.isBatchedMesh&&wt.batchingColor===!1&&z.colorTexture!==null||z.isInstancedMesh&&wt.instancing===!1||!z.isInstancedMesh&&wt.instancing===!0||z.isSkinnedMesh&&wt.skinning===!1||!z.isSkinnedMesh&&wt.skinning===!0||z.isInstancedMesh&&wt.instancingColor===!0&&z.instanceColor===null||z.isInstancedMesh&&wt.instancingColor===!1&&z.instanceColor!==null||z.isInstancedMesh&&wt.instancingMorph===!0&&z.morphTexture===null||z.isInstancedMesh&&wt.instancingMorph===!1&&z.morphTexture!==null||wt.envMap!==yt||W.fog===!0&&wt.fog!==ot||wt.numClippingPlanes!==void 0&&(wt.numClippingPlanes!==Ut.numPlanes||wt.numIntersection!==Ut.numIntersection)||wt.vertexAlphas!==Tt||wt.vertexTangents!==Ct||wt.morphTargets!==Et||wt.morphNormals!==Gt||wt.morphColors!==ce||wt.toneMapping!==de||wt.morphTargetsCount!==qt)&&(Xt=!0):(Xt=!0,wt.__version=W.version);let je=wt.currentProgram;Xt===!0&&(je=mr(W,F,z));let Vi=!1,ke=!1,oa=!1,ge=je.getUniforms(),Wn=wt.uniforms;if(St.useProgram(je.program)&&(Vi=!0,ke=!0,oa=!0),W.id!==P&&(P=W.id,ke=!0),Vi||b!==C){ge.setValue(L,"projectionMatrix",C.projectionMatrix),ge.setValue(L,"viewMatrix",C.matrixWorldInverse);let Xe=ge.map.cameraPosition;Xe!==void 0&&Xe.setValue(L,dt.setFromMatrixPosition(C.matrixWorld)),Qt.logarithmicDepthBuffer&&ge.setValue(L,"logDepthBufFC",2/(Math.log(C.far+1)/Math.LN2)),(W.isMeshPhongMaterial||W.isMeshToonMaterial||W.isMeshLambertMaterial||W.isMeshBasicMaterial||W.isMeshStandardMaterial||W.isShaderMaterial)&&ge.setValue(L,"isOrthographic",C.isOrthographicCamera===!0),b!==C&&(b=C,ke=!0,oa=!0)}if(z.isSkinnedMesh){ge.setOptional(L,z,"bindMatrix"),ge.setOptional(L,z,"bindMatrixInverse");let Xe=z.skeleton;Xe&&(Xe.boneTexture===null&&Xe.computeBoneTexture(),ge.setValue(L,"boneTexture",Xe.boneTexture,Dt))}z.isBatchedMesh&&(ge.setOptional(L,z,"batchingTexture"),ge.setValue(L,"batchingTexture",z._matricesTexture,Dt),ge.setOptional(L,z,"batchingIdTexture"),ge.setValue(L,"batchingIdTexture",z._indirectTexture,Dt),ge.setOptional(L,z,"batchingColorTexture"),z._colorsTexture!==null&&ge.setValue(L,"batchingColorTexture",z._colorsTexture,Dt));let aa=$.morphAttributes;if((aa.position!==void 0||aa.normal!==void 0||aa.color!==void 0)&&Ht.update(z,$,je),(ke||wt.receiveShadow!==z.receiveShadow)&&(wt.receiveShadow=z.receiveShadow,ge.setValue(L,"receiveShadow",z.receiveShadow)),W.isMeshGouraudMaterial&&W.envMap!==null&&(Wn.envMap.value=yt,Wn.flipEnvMap.value=yt.isCubeTexture&&yt.isRenderTargetTexture===!1?-1:1),W.isMeshStandardMaterial&&W.envMap===null&&F.environment!==null&&(Wn.envMapIntensity.value=F.environmentIntensity),ke&&(ge.setValue(L,"toneMappingExposure",M.toneMappingExposure),wt.needsLights&&kf(Wn,oa),ot&&W.fog===!0&&bt.refreshFogUniforms(Wn,ot),bt.refreshMaterialUniforms(Wn,W,Y,V,u.state.transmissionRenderTarget[C.id]),Ms.upload(L,td(wt),Wn,Dt)),W.isShaderMaterial&&W.uniformsNeedUpdate===!0&&(Ms.upload(L,td(wt),Wn,Dt),W.uniformsNeedUpdate=!1),W.isSpriteMaterial&&ge.setValue(L,"center",z.center),ge.setValue(L,"modelViewMatrix",z.modelViewMatrix),ge.setValue(L,"normalMatrix",z.normalMatrix),ge.setValue(L,"modelMatrix",z.matrixWorld),W.isShaderMaterial||W.isRawShaderMaterial){let Xe=W.uniformsGroups;for(let la=0,Bf=Xe.length;la<Bf;la++){let nd=Xe[la];oe.update(nd,je),oe.bind(nd,je)}}return je}function kf(C,F){C.ambientLightColor.needsUpdate=F,C.lightProbe.needsUpdate=F,C.directionalLights.needsUpdate=F,C.directionalLightShadows.needsUpdate=F,C.pointLights.needsUpdate=F,C.pointLightShadows.needsUpdate=F,C.spotLights.needsUpdate=F,C.spotLightShadows.needsUpdate=F,C.rectAreaLights.needsUpdate=F,C.hemisphereLights.needsUpdate=F}function Ff(C){return C.isMeshLambertMaterial||C.isMeshToonMaterial||C.isMeshPhongMaterial||C.isMeshStandardMaterial||C.isShadowMaterial||C.isShaderMaterial&&C.lights===!0}this.getActiveCubeFace=function(){return S},this.getActiveMipmapLevel=function(){return A},this.getRenderTarget=function(){return T},this.setRenderTargetTextures=function(C,F,$){Lt.get(C.texture).__webglTexture=F,Lt.get(C.depthTexture).__webglTexture=$;let W=Lt.get(C);W.__hasExternalTextures=!0,W.__autoAllocateDepthBuffer=$===void 0,W.__autoAllocateDepthBuffer||Kt.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),W.__useRenderToTexture=!1)},this.setRenderTargetFramebuffer=function(C,F){let $=Lt.get(C);$.__webglFramebuffer=F,$.__useDefaultFramebuffer=F===void 0},this.setRenderTarget=function(C,F=0,$=0){T=C,S=F,A=$;let W=!0,z=null,ot=!1,ft=!1;if(C){let yt=Lt.get(C);yt.__useDefaultFramebuffer!==void 0?(St.bindFramebuffer(L.FRAMEBUFFER,null),W=!1):yt.__webglFramebuffer===void 0?Dt.setupRenderTarget(C):yt.__hasExternalTextures&&Dt.rebindTextures(C,Lt.get(C.texture).__webglTexture,Lt.get(C.depthTexture).__webglTexture);let Tt=C.texture;(Tt.isData3DTexture||Tt.isDataArrayTexture||Tt.isCompressedArrayTexture)&&(ft=!0);let Ct=Lt.get(C).__webglFramebuffer;C.isWebGLCubeRenderTarget?(Array.isArray(Ct[F])?z=Ct[F][$]:z=Ct[F],ot=!0):C.samples>0&&Dt.useMultisampledRTT(C)===!1?z=Lt.get(C).__webglMultisampledFramebuffer:Array.isArray(Ct)?z=Ct[$]:z=Ct,w.copy(C.viewport),R.copy(C.scissor),D=C.scissorTest}else w.copy(nt).multiplyScalar(Y).floor(),R.copy(ht).multiplyScalar(Y).floor(),D=Z;if(St.bindFramebuffer(L.FRAMEBUFFER,z)&&W&&St.drawBuffers(C,z),St.viewport(w),St.scissor(R),St.setScissorTest(D),ot){let yt=Lt.get(C.texture);L.framebufferTexture2D(L.FRAMEBUFFER,L.COLOR_ATTACHMENT0,L.TEXTURE_CUBE_MAP_POSITIVE_X+F,yt.__webglTexture,$)}else if(ft){let yt=Lt.get(C.texture),Tt=F||0;L.framebufferTextureLayer(L.FRAMEBUFFER,L.COLOR_ATTACHMENT0,yt.__webglTexture,$||0,Tt)}P=-1},this.readRenderTargetPixels=function(C,F,$,W,z,ot,ft){if(!(C&&C.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let vt=Lt.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&ft!==void 0&&(vt=vt[ft]),vt){St.bindFramebuffer(L.FRAMEBUFFER,vt);try{let yt=C.texture,Tt=yt.format,Ct=yt.type;if(!Qt.textureFormatReadable(Tt)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!Qt.textureTypeReadable(Ct)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}F>=0&&F<=C.width-W&&$>=0&&$<=C.height-z&&L.readPixels(F,$,W,z,Nt.convert(Tt),Nt.convert(Ct),ot)}finally{let yt=T!==null?Lt.get(T).__webglFramebuffer:null;St.bindFramebuffer(L.FRAMEBUFFER,yt)}}},this.readRenderTargetPixelsAsync=async function(C,F,$,W,z,ot,ft){if(!(C&&C.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let vt=Lt.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&ft!==void 0&&(vt=vt[ft]),vt){St.bindFramebuffer(L.FRAMEBUFFER,vt);try{let yt=C.texture,Tt=yt.format,Ct=yt.type;if(!Qt.textureFormatReadable(Tt))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!Qt.textureTypeReadable(Ct))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");if(F>=0&&F<=C.width-W&&$>=0&&$<=C.height-z){let Et=L.createBuffer();L.bindBuffer(L.PIXEL_PACK_BUFFER,Et),L.bufferData(L.PIXEL_PACK_BUFFER,ot.byteLength,L.STREAM_READ),L.readPixels(F,$,W,z,Nt.convert(Tt),Nt.convert(Ct),0),L.flush();let Gt=L.fenceSync(L.SYNC_GPU_COMMANDS_COMPLETE,0);await Sm(L,Gt,4);try{L.bindBuffer(L.PIXEL_PACK_BUFFER,Et),L.getBufferSubData(L.PIXEL_PACK_BUFFER,0,ot)}finally{L.deleteBuffer(Et),L.deleteSync(Gt)}return ot}}finally{let yt=T!==null?Lt.get(T).__webglFramebuffer:null;St.bindFramebuffer(L.FRAMEBUFFER,yt)}}},this.copyFramebufferToTexture=function(C,F=null,$=0){C.isTexture!==!0&&(console.warn("WebGLRenderer: copyFramebufferToTexture function signature has changed."),F=arguments[0]||null,C=arguments[1]);let W=Math.pow(2,-$),z=Math.floor(C.image.width*W),ot=Math.floor(C.image.height*W),ft=F!==null?F.x:0,vt=F!==null?F.y:0;Dt.setTexture2D(C,0),L.copyTexSubImage2D(L.TEXTURE_2D,$,0,0,ft,vt,z,ot),St.unbindTexture()},this.copyTextureToTexture=function(C,F,$=null,W=null,z=0){C.isTexture!==!0&&(console.warn("WebGLRenderer: copyTextureToTexture function signature has changed."),W=arguments[0]||null,C=arguments[1],F=arguments[2],z=arguments[3]||0,$=null);let ot,ft,vt,yt,Tt,Ct;$!==null?(ot=$.max.x-$.min.x,ft=$.max.y-$.min.y,vt=$.min.x,yt=$.min.y):(ot=C.image.width,ft=C.image.height,vt=0,yt=0),W!==null?(Tt=W.x,Ct=W.y):(Tt=0,Ct=0);let Et=Nt.convert(F.format),Gt=Nt.convert(F.type);Dt.setTexture2D(F,0),L.pixelStorei(L.UNPACK_FLIP_Y_WEBGL,F.flipY),L.pixelStorei(L.UNPACK_PREMULTIPLY_ALPHA_WEBGL,F.premultiplyAlpha),L.pixelStorei(L.UNPACK_ALIGNMENT,F.unpackAlignment);let ce=L.getParameter(L.UNPACK_ROW_LENGTH),de=L.getParameter(L.UNPACK_IMAGE_HEIGHT),Oe=L.getParameter(L.UNPACK_SKIP_PIXELS),qt=L.getParameter(L.UNPACK_SKIP_ROWS),wt=L.getParameter(L.UNPACK_SKIP_IMAGES),Te=C.isCompressedTexture?C.mipmaps[z]:C.image;L.pixelStorei(L.UNPACK_ROW_LENGTH,Te.width),L.pixelStorei(L.UNPACK_IMAGE_HEIGHT,Te.height),L.pixelStorei(L.UNPACK_SKIP_PIXELS,vt),L.pixelStorei(L.UNPACK_SKIP_ROWS,yt),C.isDataTexture?L.texSubImage2D(L.TEXTURE_2D,z,Tt,Ct,ot,ft,Et,Gt,Te.data):C.isCompressedTexture?L.compressedTexSubImage2D(L.TEXTURE_2D,z,Tt,Ct,Te.width,Te.height,Et,Te.data):L.texSubImage2D(L.TEXTURE_2D,z,Tt,Ct,ot,ft,Et,Gt,Te),L.pixelStorei(L.UNPACK_ROW_LENGTH,ce),L.pixelStorei(L.UNPACK_IMAGE_HEIGHT,de),L.pixelStorei(L.UNPACK_SKIP_PIXELS,Oe),L.pixelStorei(L.UNPACK_SKIP_ROWS,qt),L.pixelStorei(L.UNPACK_SKIP_IMAGES,wt),z===0&&F.generateMipmaps&&L.generateMipmap(L.TEXTURE_2D),St.unbindTexture()},this.copyTextureToTexture3D=function(C,F,$=null,W=null,z=0){C.isTexture!==!0&&(console.warn("WebGLRenderer: copyTextureToTexture3D function signature has changed."),$=arguments[0]||null,W=arguments[1]||null,C=arguments[2],F=arguments[3],z=arguments[4]||0);let ot,ft,vt,yt,Tt,Ct,Et,Gt,ce,de=C.isCompressedTexture?C.mipmaps[z]:C.image;$!==null?(ot=$.max.x-$.min.x,ft=$.max.y-$.min.y,vt=$.max.z-$.min.z,yt=$.min.x,Tt=$.min.y,Ct=$.min.z):(ot=de.width,ft=de.height,vt=de.depth,yt=0,Tt=0,Ct=0),W!==null?(Et=W.x,Gt=W.y,ce=W.z):(Et=0,Gt=0,ce=0);let Oe=Nt.convert(F.format),qt=Nt.convert(F.type),wt;if(F.isData3DTexture)Dt.setTexture3D(F,0),wt=L.TEXTURE_3D;else if(F.isDataArrayTexture||F.isCompressedArrayTexture)Dt.setTexture2DArray(F,0),wt=L.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}L.pixelStorei(L.UNPACK_FLIP_Y_WEBGL,F.flipY),L.pixelStorei(L.UNPACK_PREMULTIPLY_ALPHA_WEBGL,F.premultiplyAlpha),L.pixelStorei(L.UNPACK_ALIGNMENT,F.unpackAlignment);let Te=L.getParameter(L.UNPACK_ROW_LENGTH),Xt=L.getParameter(L.UNPACK_IMAGE_HEIGHT),je=L.getParameter(L.UNPACK_SKIP_PIXELS),Vi=L.getParameter(L.UNPACK_SKIP_ROWS),ke=L.getParameter(L.UNPACK_SKIP_IMAGES);L.pixelStorei(L.UNPACK_ROW_LENGTH,de.width),L.pixelStorei(L.UNPACK_IMAGE_HEIGHT,de.height),L.pixelStorei(L.UNPACK_SKIP_PIXELS,yt),L.pixelStorei(L.UNPACK_SKIP_ROWS,Tt),L.pixelStorei(L.UNPACK_SKIP_IMAGES,Ct),C.isDataTexture||C.isData3DTexture?L.texSubImage3D(wt,z,Et,Gt,ce,ot,ft,vt,Oe,qt,de.data):F.isCompressedArrayTexture?L.compressedTexSubImage3D(wt,z,Et,Gt,ce,ot,ft,vt,Oe,de.data):L.texSubImage3D(wt,z,Et,Gt,ce,ot,ft,vt,Oe,qt,de),L.pixelStorei(L.UNPACK_ROW_LENGTH,Te),L.pixelStorei(L.UNPACK_IMAGE_HEIGHT,Xt),L.pixelStorei(L.UNPACK_SKIP_PIXELS,je),L.pixelStorei(L.UNPACK_SKIP_ROWS,Vi),L.pixelStorei(L.UNPACK_SKIP_IMAGES,ke),z===0&&F.generateMipmaps&&L.generateMipmap(wt),St.unbindTexture()},this.initRenderTarget=function(C){Lt.get(C).__webglFramebuffer===void 0&&Dt.setupRenderTarget(C)},this.initTexture=function(C){C.isCubeTexture?Dt.setTextureCube(C,0):C.isData3DTexture?Dt.setTexture3D(C,0):C.isDataArrayTexture||C.isCompressedArrayTexture?Dt.setTexture2DArray(C,0):Dt.setTexture2D(C,0),St.unbindTexture()},this.resetState=function(){S=0,A=0,T=null,St.reset(),Bt.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Bn}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(t){this._outputColorSpace=t;let e=this.getContext();e.drawingBufferColorSpace=t===Dc?"display-p3":"srgb",e.unpackColorSpace=Jt.workingColorSpace===Jo?"display-p3":"srgb"}};var sr=class n{constructor(t,e=1,i=1e3){this.isFog=!0,this.name="",this.color=new It(t),this.near=e,this.far=i}clone(){return new n(this.color,this.near,this.far)}toJSON(){return{type:"Fog",name:this.name,color:this.color.getHex(),near:this.near,far:this.far}}},rr=class extends be{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Mn,this.environmentIntensity=1,this.environmentRotation=new Mn,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(t,e){return super.copy(t,e),t.background!==null&&(this.background=t.background.clone()),t.environment!==null&&(this.environment=t.environment.clone()),t.fog!==null&&(this.fog=t.fog.clone()),this.backgroundBlurriness=t.backgroundBlurriness,this.backgroundIntensity=t.backgroundIntensity,this.backgroundRotation.copy(t.backgroundRotation),this.environmentIntensity=t.environmentIntensity,this.environmentRotation.copy(t.environmentRotation),t.overrideMaterial!==null&&(this.overrideMaterial=t.overrideMaterial.clone()),this.matrixAutoUpdate=t.matrixAutoUpdate,this}toJSON(t){let e=super.toJSON(t);return this.fog!==null&&(e.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(e.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(e.object.backgroundIntensity=this.backgroundIntensity),e.object.backgroundRotation=this.backgroundRotation.toArray(),this.environmentIntensity!==1&&(e.object.environmentIntensity=this.environmentIntensity),e.object.environmentRotation=this.environmentRotation.toArray(),e}},dc=class{constructor(t,e){this.isInterleavedBuffer=!0,this.array=t,this.stride=e,this.count=t!==void 0?t.length/e:0,this.usage=ql,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=oi()}onUploadCallback(){}set needsUpdate(t){t===!0&&this.version++}get updateRange(){return Uc("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.array=new t.array.constructor(t.array),this.count=t.count,this.stride=t.stride,this.usage=t.usage,this}copyAt(t,e,i){t*=this.stride,i*=e.stride;for(let s=0,r=this.stride;s<r;s++)this.array[t+s]=e.array[i+s];return this}set(t,e=0){return this.array.set(t,e),this}clone(t){t.arrayBuffers===void 0&&(t.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=oi()),t.arrayBuffers[this.array.buffer._uuid]===void 0&&(t.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let e=new this.array.constructor(t.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(e,this.stride);return i.setUsage(this.usage),i}onUpload(t){return this.onUploadCallback=t,this}toJSON(t){return t.arrayBuffers===void 0&&(t.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=oi()),t.arrayBuffers[this.array.buffer._uuid]===void 0&&(t.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},Pe=new B,Oo=class n{constructor(t,e,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=t,this.itemSize=e,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(t){this.data.needsUpdate=t}applyMatrix4(t){for(let e=0,i=this.data.count;e<i;e++)Pe.fromBufferAttribute(this,e),Pe.applyMatrix4(t),this.setXYZ(e,Pe.x,Pe.y,Pe.z);return this}applyNormalMatrix(t){for(let e=0,i=this.count;e<i;e++)Pe.fromBufferAttribute(this,e),Pe.applyNormalMatrix(t),this.setXYZ(e,Pe.x,Pe.y,Pe.z);return this}transformDirection(t){for(let e=0,i=this.count;e<i;e++)Pe.fromBufferAttribute(this,e),Pe.transformDirection(t),this.setXYZ(e,Pe.x,Pe.y,Pe.z);return this}getComponent(t,e){let i=this.array[t*this.data.stride+this.offset+e];return this.normalized&&(i=_n(i,this.array)),i}setComponent(t,e,i){return this.normalized&&(i=te(i,this.array)),this.data.array[t*this.data.stride+this.offset+e]=i,this}setX(t,e){return this.normalized&&(e=te(e,this.array)),this.data.array[t*this.data.stride+this.offset]=e,this}setY(t,e){return this.normalized&&(e=te(e,this.array)),this.data.array[t*this.data.stride+this.offset+1]=e,this}setZ(t,e){return this.normalized&&(e=te(e,this.array)),this.data.array[t*this.data.stride+this.offset+2]=e,this}setW(t,e){return this.normalized&&(e=te(e,this.array)),this.data.array[t*this.data.stride+this.offset+3]=e,this}getX(t){let e=this.data.array[t*this.data.stride+this.offset];return this.normalized&&(e=_n(e,this.array)),e}getY(t){let e=this.data.array[t*this.data.stride+this.offset+1];return this.normalized&&(e=_n(e,this.array)),e}getZ(t){let e=this.data.array[t*this.data.stride+this.offset+2];return this.normalized&&(e=_n(e,this.array)),e}getW(t){let e=this.data.array[t*this.data.stride+this.offset+3];return this.normalized&&(e=_n(e,this.array)),e}setXY(t,e,i){return t=t*this.data.stride+this.offset,this.normalized&&(e=te(e,this.array),i=te(i,this.array)),this.data.array[t+0]=e,this.data.array[t+1]=i,this}setXYZ(t,e,i,s){return t=t*this.data.stride+this.offset,this.normalized&&(e=te(e,this.array),i=te(i,this.array),s=te(s,this.array)),this.data.array[t+0]=e,this.data.array[t+1]=i,this.data.array[t+2]=s,this}setXYZW(t,e,i,s,r){return t=t*this.data.stride+this.offset,this.normalized&&(e=te(e,this.array),i=te(i,this.array),s=te(s,this.array),r=te(r,this.array)),this.data.array[t+0]=e,this.data.array[t+1]=i,this.data.array[t+2]=s,this.data.array[t+3]=r,this}clone(t){if(t===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let e=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return new We(new this.array.constructor(e),this.itemSize,this.normalized)}else return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.clone(t)),new n(t.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(t){if(t===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let e=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:e,normalized:this.normalized}}else return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.toJSON(t)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},or=class extends wn{constructor(t){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new It(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.alphaMap=t.alphaMap,this.rotation=t.rotation,this.sizeAttenuation=t.sizeAttenuation,this.fog=t.fog,this}},us,Ks=new B,fs=new B,ps=new B,ms=new Pt,Zs=new Pt,Gu=new ae,no=new B,Js=new B,io=new B,hu=new Pt,dl=new Pt,uu=new Pt,ko=class extends be{constructor(t=new or){if(super(),this.isSprite=!0,this.type="Sprite",us===void 0){us=new Ee;let e=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new dc(e,5);us.setIndex([0,1,2,0,2,3]),us.setAttribute("position",new Oo(i,3,0,!1)),us.setAttribute("uv",new Oo(i,2,3,!1))}this.geometry=us,this.material=t,this.center=new Pt(.5,.5)}raycast(t,e){t.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),fs.setFromMatrixScale(this.matrixWorld),Gu.copy(t.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(t.camera.matrixWorldInverse,this.matrixWorld),ps.setFromMatrixPosition(this.modelViewMatrix),t.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&fs.multiplyScalar(-ps.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;so(no.set(-.5,-.5,0),ps,o,fs,s,r),so(Js.set(.5,-.5,0),ps,o,fs,s,r),so(io.set(.5,.5,0),ps,o,fs,s,r),hu.set(0,0),dl.set(1,0),uu.set(1,1);let a=t.ray.intersectTriangle(no,Js,io,!1,Ks);if(a===null&&(so(Js.set(-.5,.5,0),ps,o,fs,s,r),dl.set(0,1),a=t.ray.intersectTriangle(no,io,Js,!1,Ks),a===null))return;let l=t.ray.origin.distanceTo(Ks);l<t.near||l>t.far||e.push({distance:l,point:Ks.clone(),uv:Li.getInterpolation(Ks,no,Js,io,hu,dl,uu,new Pt),face:null,object:this})}copy(t,e){return super.copy(t,e),t.center!==void 0&&this.center.copy(t.center),this.material=t.material,this}};function so(n,t,e,i,s,r){ms.subVectors(n,e).addScalar(.5).multiply(i),s!==void 0?(Zs.x=r*ms.x-s*ms.y,Zs.y=s*ms.x+r*ms.y):Zs.copy(ms),n.copy(t),n.x+=Zs.x,n.y+=Zs.y,n.applyMatrix4(Gu)}var Fo=class extends wn{constructor(t){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new It(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.linewidth=t.linewidth,this.linecap=t.linecap,this.linejoin=t.linejoin,this.fog=t.fog,this}},Bo=new B,zo=new B,fu=new ae,js=new nr,ro=new Ui,hl=new B,pu=new B,hc=class extends be{constructor(t=new Ee,e=new Fo){super(),this.isLine=!0,this.type="Line",this.geometry=t,this.material=e,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}computeLineDistances(){let t=this.geometry;if(t.index===null){let e=t.attributes.position,i=[0];for(let s=1,r=e.count;s<r;s++)Bo.fromBufferAttribute(e,s-1),zo.fromBufferAttribute(e,s),i[s]=i[s-1],i[s]+=Bo.distanceTo(zo);t.setAttribute("lineDistance",new Yt(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(t,e){let i=this.geometry,s=this.matrixWorld,r=t.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),ro.copy(i.boundingSphere),ro.applyMatrix4(s),ro.radius+=r,t.ray.intersectsSphere(ro)===!1)return;fu.copy(s).invert(),js.copy(t.ray).applyMatrix4(fu);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=this.isLineSegments?2:1,d=i.index,p=i.attributes.position;if(d!==null){let m=Math.max(0,o.start),v=Math.min(d.count,o.start+o.count);for(let y=m,u=v-1;y<u;y+=c){let g=d.getX(y),_=d.getX(y+1),M=oo(this,t,js,l,g,_);M&&e.push(M)}if(this.isLineLoop){let y=d.getX(v-1),u=d.getX(m),g=oo(this,t,js,l,y,u);g&&e.push(g)}}else{let m=Math.max(0,o.start),v=Math.min(p.count,o.start+o.count);for(let y=m,u=v-1;y<u;y+=c){let g=oo(this,t,js,l,y,y+1);g&&e.push(g)}if(this.isLineLoop){let y=oo(this,t,js,l,v-1,m);y&&e.push(y)}}}updateMorphTargets(){let e=this.geometry.morphAttributes,i=Object.keys(e);if(i.length>0){let s=e[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function oo(n,t,e,i,s,r){let o=n.geometry.attributes.position;if(Bo.fromBufferAttribute(o,s),zo.fromBufferAttribute(o,r),e.distanceSqToSegment(Bo,zo,hl,pu)>i)return;hl.applyMatrix4(n.matrixWorld);let l=t.ray.origin.distanceTo(hl);if(!(l<t.near||l>t.far))return{distance:l,point:pu.clone().applyMatrix4(n.matrixWorld),index:s,face:null,faceIndex:null,object:n}}var mu=new B,gu=new B,uc=class extends hc{constructor(t,e){super(t,e),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let t=this.geometry;if(t.index===null){let e=t.attributes.position,i=[];for(let s=0,r=e.count;s<r;s+=2)mu.fromBufferAttribute(e,s),gu.fromBufferAttribute(e,s+1),i[s]=s===0?0:i[s-1],i[s+1]=i[s]+mu.distanceTo(gu);t.setAttribute("lineDistance",new Yt(i,1))}else console.warn("THREE.LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}};var ar=class extends wn{constructor(t){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new It(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.alphaMap=t.alphaMap,this.size=t.size,this.sizeAttenuation=t.sizeAttenuation,this.fog=t.fog,this}},vu=new ae,fc=new nr,ao=new Ui,lo=new B,Ho=class extends be{constructor(t=new Ee,e=new ar){super(),this.isPoints=!0,this.type="Points",this.geometry=t,this.material=e,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}raycast(t,e){let i=this.geometry,s=this.matrixWorld,r=t.params.Points.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),ao.copy(i.boundingSphere),ao.applyMatrix4(s),ao.radius+=r,t.ray.intersectsSphere(ao)===!1)return;vu.copy(s).invert(),fc.copy(t.ray).applyMatrix4(vu);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=i.index,h=i.attributes.position;if(c!==null){let p=Math.max(0,o.start),m=Math.min(c.count,o.start+o.count);for(let v=p,y=m;v<y;v++){let u=c.getX(v);lo.fromBufferAttribute(h,u),yu(lo,u,l,s,t,e,this)}}else{let p=Math.max(0,o.start),m=Math.min(h.count,o.start+o.count);for(let v=p,y=m;v<y;v++)lo.fromBufferAttribute(h,v),yu(lo,v,l,s,t,e,this)}}updateMorphTargets(){let e=this.geometry.morphAttributes,i=Object.keys(e);if(i.length>0){let s=e[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function yu(n,t,e,i,s,r,o){let a=fc.distanceSqToPoint(n);if(a<e){let l=new B;fc.closestPointToPoint(n,l),l.applyMatrix4(i);let c=s.ray.origin.distanceTo(l);if(c<s.near||c>s.far)return;r.push({distance:c,distanceToRay:Math.sqrt(a),point:l,index:t,face:null,object:o})}}var Vo=class extends Ge{constructor(t,e,i,s,r,o,a,l,c){super(t,e,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}};var $o=class n extends Ee{constructor(t=1,e=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:t,segments:e,thetaStart:i,thetaLength:s},e=Math.max(3,e);let r=[],o=[],a=[],l=[],c=new B,d=new Pt;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let h=0,p=3;h<=e;h++,p+=3){let m=i+h/e*s;c.x=t*Math.cos(m),c.y=t*Math.sin(m),o.push(c.x,c.y,c.z),a.push(0,0,1),d.x=(o[p]/t+1)/2,d.y=(o[p+1]/t+1)/2,l.push(d.x,d.y)}for(let h=1;h<=e;h++)r.push(h,h+1,0);this.setIndex(r),this.setAttribute("position",new Yt(o,3)),this.setAttribute("normal",new Yt(a,3)),this.setAttribute("uv",new Yt(l,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.radius,t.segments,t.thetaStart,t.thetaLength)}},lr=class n extends Ee{constructor(t=1,e=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:t,radiusBottom:e,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let d=[],h=[],p=[],m=[],v=0,y=[],u=i/2,g=0;_(),o===!1&&(t>0&&M(!0),e>0&&M(!1)),this.setIndex(d),this.setAttribute("position",new Yt(h,3)),this.setAttribute("normal",new Yt(p,3)),this.setAttribute("uv",new Yt(m,2));function _(){let f=new B,S=new B,A=0,T=(e-t)/i;for(let P=0;P<=r;P++){let b=[],w=P/r,R=w*(e-t)+t;for(let D=0;D<=s;D++){let N=D/s,H=N*l+a,G=Math.sin(H),V=Math.cos(H);S.x=R*G,S.y=-w*i+u,S.z=R*V,h.push(S.x,S.y,S.z),f.set(G,T,V).normalize(),p.push(f.x,f.y,f.z),m.push(N,1-w),b.push(v++)}y.push(b)}for(let P=0;P<s;P++)for(let b=0;b<r;b++){let w=y[b][P],R=y[b+1][P],D=y[b+1][P+1],N=y[b][P+1];d.push(w,R,N),d.push(R,D,N),A+=6}c.addGroup(g,A,0),g+=A}function M(f){let S=v,A=new Pt,T=new B,P=0,b=f===!0?t:e,w=f===!0?1:-1;for(let D=1;D<=s;D++)h.push(0,u*w,0),p.push(0,w,0),m.push(.5,.5),v++;let R=v;for(let D=0;D<=s;D++){let H=D/s*l+a,G=Math.cos(H),V=Math.sin(H);T.x=b*V,T.y=u*w,T.z=b*G,h.push(T.x,T.y,T.z),p.push(0,w,0),A.x=G*.5+.5,A.y=V*.5*w+.5,m.push(A.x,A.y),v++}for(let D=0;D<s;D++){let N=S+D,H=R+D;f===!0?d.push(H,H+1,N):d.push(H+1,H,N),P+=3}c.addGroup(g,P,f===!0?1:2),g+=P}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.radiusTop,t.radiusBottom,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}};var pc=class n extends Ee{constructor(t=[],e=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:t,indices:e,radius:i,detail:s};let r=[],o=[];a(s),c(i),d(),this.setAttribute("position",new Yt(r,3)),this.setAttribute("normal",new Yt(r.slice(),3)),this.setAttribute("uv",new Yt(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(_){let M=new B,f=new B,S=new B;for(let A=0;A<e.length;A+=3)m(e[A+0],M),m(e[A+1],f),m(e[A+2],S),l(M,f,S,_)}function l(_,M,f,S){let A=S+1,T=[];for(let P=0;P<=A;P++){T[P]=[];let b=_.clone().lerp(f,P/A),w=M.clone().lerp(f,P/A),R=A-P;for(let D=0;D<=R;D++)D===0&&P===A?T[P][D]=b:T[P][D]=b.clone().lerp(w,D/R)}for(let P=0;P<A;P++)for(let b=0;b<2*(A-P)-1;b++){let w=Math.floor(b/2);b%2===0?(p(T[P][w+1]),p(T[P+1][w]),p(T[P][w])):(p(T[P][w+1]),p(T[P+1][w+1]),p(T[P+1][w]))}}function c(_){let M=new B;for(let f=0;f<r.length;f+=3)M.x=r[f+0],M.y=r[f+1],M.z=r[f+2],M.normalize().multiplyScalar(_),r[f+0]=M.x,r[f+1]=M.y,r[f+2]=M.z}function d(){let _=new B;for(let M=0;M<r.length;M+=3){_.x=r[M+0],_.y=r[M+1],_.z=r[M+2];let f=u(_)/2/Math.PI+.5,S=g(_)/Math.PI+.5;o.push(f,1-S)}v(),h()}function h(){for(let _=0;_<o.length;_+=6){let M=o[_+0],f=o[_+2],S=o[_+4],A=Math.max(M,f,S),T=Math.min(M,f,S);A>.9&&T<.1&&(M<.2&&(o[_+0]+=1),f<.2&&(o[_+2]+=1),S<.2&&(o[_+4]+=1))}}function p(_){r.push(_.x,_.y,_.z)}function m(_,M){let f=_*3;M.x=t[f+0],M.y=t[f+1],M.z=t[f+2]}function v(){let _=new B,M=new B,f=new B,S=new B,A=new Pt,T=new Pt,P=new Pt;for(let b=0,w=0;b<r.length;b+=9,w+=6){_.set(r[b+0],r[b+1],r[b+2]),M.set(r[b+3],r[b+4],r[b+5]),f.set(r[b+6],r[b+7],r[b+8]),A.set(o[w+0],o[w+1]),T.set(o[w+2],o[w+3]),P.set(o[w+4],o[w+5]),S.copy(_).add(M).add(f).divideScalar(3);let R=u(S);y(A,w+0,_,R),y(T,w+2,M,R),y(P,w+4,f,R)}}function y(_,M,f,S){S<0&&_.x===1&&(o[M]=_.x-1),f.x===0&&f.z===0&&(o[M]=S/2/Math.PI+.5)}function u(_){return Math.atan2(_.z,-_.x)}function g(_){return Math.atan2(-_.y,Math.sqrt(_.x*_.x+_.z*_.z))}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.vertices,t.indices,t.radius,t.details)}};var cr=class n extends pc{constructor(t=1,e=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,t,e),this.type="OctahedronGeometry",this.parameters={radius:t,detail:e}}static fromJSON(t){return new n(t.radius,t.detail)}};var bn=class n extends Ee{constructor(t=1,e=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:t,widthSegments:e,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},e=Math.max(3,Math.floor(e)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,d=[],h=new B,p=new B,m=[],v=[],y=[],u=[];for(let g=0;g<=i;g++){let _=[],M=g/i,f=0;g===0&&o===0?f=.5/e:g===i&&l===Math.PI&&(f=-.5/e);for(let S=0;S<=e;S++){let A=S/e;h.x=-t*Math.cos(s+A*r)*Math.sin(o+M*a),h.y=t*Math.cos(o+M*a),h.z=t*Math.sin(s+A*r)*Math.sin(o+M*a),v.push(h.x,h.y,h.z),p.copy(h).normalize(),y.push(p.x,p.y,p.z),u.push(A+f,1-M),_.push(c++)}d.push(_)}for(let g=0;g<i;g++)for(let _=0;_<e;_++){let M=d[g][_+1],f=d[g][_],S=d[g+1][_],A=d[g+1][_+1];(g!==0||o>0)&&m.push(M,f,A),(g!==i-1||l<Math.PI)&&m.push(f,S,A)}this.setIndex(m),this.setAttribute("position",new Yt(v,3)),this.setAttribute("normal",new Yt(y,3)),this.setAttribute("uv",new Yt(u,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.radius,t.widthSegments,t.heightSegments,t.phiStart,t.phiLength,t.thetaStart,t.thetaLength)}};var ki=class n extends Ee{constructor(t=1,e=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:t,tube:e,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],d=new B,h=new B,p=new B;for(let m=0;m<=i;m++)for(let v=0;v<=s;v++){let y=v/s*r,u=m/i*Math.PI*2;h.x=(t+e*Math.cos(u))*Math.cos(y),h.y=(t+e*Math.cos(u))*Math.sin(y),h.z=e*Math.sin(u),a.push(h.x,h.y,h.z),d.x=t*Math.cos(y),d.y=t*Math.sin(y),p.subVectors(h,d).normalize(),l.push(p.x,p.y,p.z),c.push(v/s),c.push(m/i)}for(let m=1;m<=i;m++)for(let v=1;v<=s;v++){let y=(s+1)*m+v-1,u=(s+1)*(m-1)+v-1,g=(s+1)*(m-1)+v,_=(s+1)*m+v;o.push(y,u,_),o.push(u,g,_)}this.setIndex(o),this.setAttribute("position",new Yt(a,3)),this.setAttribute("normal",new Yt(l,3)),this.setAttribute("uv",new Yt(c,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.radius,t.tube,t.radialSegments,t.tubularSegments,t.arc)}};var xe=class extends wn{constructor(t){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new It(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new It(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Uu,this.normalScale=new Pt(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Mn,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.defines={STANDARD:""},this.color.copy(t.color),this.roughness=t.roughness,this.metalness=t.metalness,this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.emissive.copy(t.emissive),this.emissiveMap=t.emissiveMap,this.emissiveIntensity=t.emissiveIntensity,this.bumpMap=t.bumpMap,this.bumpScale=t.bumpScale,this.normalMap=t.normalMap,this.normalMapType=t.normalMapType,this.normalScale.copy(t.normalScale),this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.roughnessMap=t.roughnessMap,this.metalnessMap=t.metalnessMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.envMapIntensity=t.envMapIntensity,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.flatShading=t.flatShading,this.fog=t.fog,this}};function co(n,t,e){return!n||!e&&n.constructor===t?n:typeof t.BYTES_PER_ELEMENT=="number"?new t(n):Array.prototype.slice.call(n)}function gx(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var Ts=class{constructor(t,e,i,s){this.parameterPositions=t,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new e.constructor(i),this.sampleValues=e,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(t){let e=this.parameterPositions,i=this._cachedIndex,s=e[i],r=e[i-1];n:{t:{let o;e:{i:if(!(t<s)){for(let a=i+2;;){if(s===void 0){if(t<r)break i;return i=e.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=e[++i],t<s)break t}o=e.length;break e}if(!(t>=r)){let a=e[1];t<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=e[--i-1],t>=r)break t}o=i,i=0;break e}break n}for(;i<o;){let a=i+o>>>1;t<e[a]?o=a:i=a+1}if(s=e[i],r=e[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=e.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,t,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(t){let e=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=t*s;for(let o=0;o!==s;++o)e[o]=i[r+o];return e}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},mc=class extends Ts{constructor(t,e,i,s){super(t,e,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:yh,endingEnd:yh}}intervalChanged_(t,e,i){let s=this.parameterPositions,r=t-2,o=t+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case xh:r=t,a=2*e-i;break;case _h:r=s.length-2,a=e+s[r]-s[r+1];break;default:r=t,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case xh:o=t,l=2*i-e;break;case _h:o=1,l=i+s[1]-s[0];break;default:o=t-1,l=e}let c=(i-e)*.5,d=this.valueSize;this._weightPrev=c/(e-a),this._weightNext=c/(l-i),this._offsetPrev=r*d,this._offsetNext=o*d}interpolate_(t,e,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=t*a,c=l-a,d=this._offsetPrev,h=this._offsetNext,p=this._weightPrev,m=this._weightNext,v=(i-e)/(s-e),y=v*v,u=y*v,g=-p*u+2*p*y-p*v,_=(1+p)*u+(-1.5-2*p)*y+(-.5+p)*v+1,M=(-1-m)*u+(1.5+m)*y+.5*v,f=m*u-m*y;for(let S=0;S!==a;++S)r[S]=g*o[d+S]+_*o[c+S]+M*o[l+S]+f*o[h+S];return r}},gc=class extends Ts{constructor(t,e,i,s){super(t,e,i,s)}interpolate_(t,e,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=t*a,c=l-a,d=(i-e)/(s-e),h=1-d;for(let p=0;p!==a;++p)r[p]=o[c+p]*h+o[l+p]*d;return r}},vc=class extends Ts{constructor(t,e,i,s){super(t,e,i,s)}interpolate_(t){return this.copySampleValue_(t-1)}},cn=class{constructor(t,e,i,s){if(t===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(e===void 0||e.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+t);this.name=t,this.times=co(e,this.TimeBufferType),this.values=co(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(t){let e=t.constructor,i;if(e.toJSON!==this.toJSON)i=e.toJSON(t);else{i={name:t.name,times:co(t.times,Array),values:co(t.values,Array)};let s=t.getInterpolation();s!==t.DefaultInterpolation&&(i.interpolation=s)}return i.type=t.ValueTypeName,i}InterpolantFactoryMethodDiscrete(t){return new vc(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodLinear(t){return new gc(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodSmooth(t){return new mc(this.times,this.values,this.getValueSize(),t)}setInterpolation(t){let e;switch(t){case vo:e=this.InterpolantFactoryMethodDiscrete;break;case Gl:e=this.InterpolantFactoryMethodLinear;break;case ka:e=this.InterpolantFactoryMethodSmooth;break}if(e===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(t!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=e,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return vo;case this.InterpolantFactoryMethodLinear:return Gl;case this.InterpolantFactoryMethodSmooth:return ka}}getValueSize(){return this.values.length/this.times.length}shift(t){if(t!==0){let e=this.times;for(let i=0,s=e.length;i!==s;++i)e[i]+=t}return this}scale(t){if(t!==1){let e=this.times;for(let i=0,s=e.length;i!==s;++i)e[i]*=t}return this}trim(t,e){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<t;)++r;for(;o!==-1&&i[o]>e;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let t=!0,e=this.getValueSize();e-Math.floor(e)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),t=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),t=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),t=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),t=!1;break}o=l}if(s!==void 0&&gx(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),t=!1;break}}return t}optimize(){let t=this.times.slice(),e=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===ka,r=t.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=t[a],d=t[a+1];if(c!==d&&(a!==1||c!==t[0]))if(s)l=!0;else{let h=a*i,p=h-i,m=h+i;for(let v=0;v!==i;++v){let y=e[h+v];if(y!==e[p+v]||y!==e[m+v]){l=!0;break}}}if(l){if(a!==o){t[o]=t[a];let h=a*i,p=o*i;for(let m=0;m!==i;++m)e[p+m]=e[h+m]}++o}}if(r>0){t[o]=t[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)e[l+c]=e[a+c];++o}return o!==t.length?(this.times=t.slice(0,o),this.values=e.slice(0,o*i)):(this.times=t,this.values=e),this}clone(){let t=this.times.slice(),e=this.values.slice(),i=this.constructor,s=new i(this.name,t,e);return s.createInterpolant=this.createInterpolant,s}};cn.prototype.TimeBufferType=Float32Array;cn.prototype.ValueBufferType=Float32Array;cn.prototype.DefaultInterpolation=Gl;var Fi=class extends cn{constructor(t,e,i){super(t,e,i)}};Fi.prototype.ValueTypeName="bool";Fi.prototype.ValueBufferType=Array;Fi.prototype.DefaultInterpolation=vo;Fi.prototype.InterpolantFactoryMethodLinear=void 0;Fi.prototype.InterpolantFactoryMethodSmooth=void 0;var yc=class extends cn{};yc.prototype.ValueTypeName="color";var xc=class extends cn{};xc.prototype.ValueTypeName="number";var _c=class extends Ts{constructor(t,e,i,s){super(t,e,i,s)}interpolate_(t,e,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-e)/(s-e),c=t*a;for(let d=c+a;c!==d;c+=4)ci.slerpFlat(r,0,o,c-a,o,c,l);return r}},Wo=class extends cn{InterpolantFactoryMethodLinear(t){return new _c(this.times,this.values,this.getValueSize(),t)}};Wo.prototype.ValueTypeName="quaternion";Wo.prototype.InterpolantFactoryMethodSmooth=void 0;var Bi=class extends cn{constructor(t,e,i){super(t,e,i)}};Bi.prototype.ValueTypeName="string";Bi.prototype.ValueBufferType=Array;Bi.prototype.DefaultInterpolation=vo;Bi.prototype.InterpolantFactoryMethodLinear=void 0;Bi.prototype.InterpolantFactoryMethodSmooth=void 0;var Mc=class extends cn{};Mc.prototype.ValueTypeName="vector";var wc=class{constructor(t,e,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=t,this.onProgress=e,this.onError=i,this.itemStart=function(d){a++,r===!1&&s.onStart!==void 0&&s.onStart(d,o,a),r=!0},this.itemEnd=function(d){o++,s.onProgress!==void 0&&s.onProgress(d,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(d){s.onError!==void 0&&s.onError(d)},this.resolveURL=function(d){return l?l(d):d},this.setURLModifier=function(d){return l=d,this},this.addHandler=function(d,h){return c.push(d,h),this},this.removeHandler=function(d){let h=c.indexOf(d);return h!==-1&&c.splice(h,2),this},this.getHandler=function(d){for(let h=0,p=c.length;h<p;h+=2){let m=c[h],v=c[h+1];if(m.global&&(m.lastIndex=0),m.test(d))return v}return null}}},vx=new wc,Sc=class{constructor(t){this.manager=t!==void 0?t:vx,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(t,e){let i=this;return new Promise(function(s,r){i.load(t,s,e,r)})}parse(){}setCrossOrigin(t){return this.crossOrigin=t,this}setWithCredentials(t){return this.withCredentials=t,this}setPath(t){return this.path=t,this}setResourcePath(t){return this.resourcePath=t,this}setRequestHeader(t){return this.requestHeader=t,this}};Sc.DEFAULT_MATERIAL_NAME="__DEFAULT";var Go=class extends be{constructor(t,e=1){super(),this.isLight=!0,this.type="Light",this.color=new It(t),this.intensity=e}dispose(){}copy(t,e){return super.copy(t,e),this.color.copy(t.color),this.intensity=t.intensity,this}toJSON(t){let e=super.toJSON(t);return e.object.color=this.color.getHex(),e.object.intensity=this.intensity,this.groundColor!==void 0&&(e.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(e.object.distance=this.distance),this.angle!==void 0&&(e.object.angle=this.angle),this.decay!==void 0&&(e.object.decay=this.decay),this.penumbra!==void 0&&(e.object.penumbra=this.penumbra),this.shadow!==void 0&&(e.object.shadow=this.shadow.toJSON()),this.target!==void 0&&(e.object.target=this.target.uuid),e}},qo=class extends Go{constructor(t,e,i){super(t,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(be.DEFAULT_UP),this.updateMatrix(),this.groundColor=new It(e)}copy(t,e){return super.copy(t,e),this.groundColor.copy(t.groundColor),this}},ul=new ae,xu=new B,_u=new B,bc=class{constructor(t){this.camera=t,this.intensity=1,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new Pt(512,512),this.map=null,this.mapPass=null,this.matrix=new ae,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new ir,this._frameExtents=new Pt(1,1),this._viewportCount=1,this._viewports=[new _e(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(t){let e=this.camera,i=this.matrix;xu.setFromMatrixPosition(t.matrixWorld),e.position.copy(xu),_u.setFromMatrixPosition(t.target.matrixWorld),e.lookAt(_u),e.updateMatrixWorld(),ul.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),this._frustum.setFromProjectionMatrix(ul),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(ul)}getViewport(t){return this._viewports[t]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(t){return this.camera=t.camera.clone(),this.intensity=t.intensity,this.bias=t.bias,this.radius=t.radius,this.mapSize.copy(t.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let t={};return this.intensity!==1&&(t.intensity=this.intensity),this.bias!==0&&(t.bias=this.bias),this.normalBias!==0&&(t.normalBias=this.normalBias),this.radius!==1&&(t.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(t.mapSize=this.mapSize.toArray()),t.camera=this.camera.toJSON(!1).object,delete t.camera.matrix,t}};var Ec=class extends bc{constructor(){super(new Lo(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Xo=class extends Go{constructor(t,e){super(t,e),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(be.DEFAULT_UP),this.updateMatrix(),this.target=new be,this.shadow=new Ec}dispose(){this.shadow.dispose()}copy(t){return super.copy(t),this.target=t.target.clone(),this.shadow=t.shadow.clone(),this}};var Yo=class{constructor(t=!0){this.autoStart=t,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=Mu(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let t=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let e=Mu();t=(e-this.oldTime)/1e3,this.oldTime=e,this.elapsedTime+=t}return t}};function Mu(){return(typeof performance>"u"?Date:performance).now()}var kc="\\[\\]\\.:\\/",yx=new RegExp("["+kc+"]","g"),Fc="[^"+kc+"]",xx="[^"+kc.replace("\\.","")+"]",_x=/((?:WC+[\/:])*)/.source.replace("WC",Fc),Mx=/(WCOD+)?/.source.replace("WCOD",xx),wx=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Fc),Sx=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Fc),bx=new RegExp("^"+_x+Mx+wx+Sx+"$"),Ex=["material","materials","bones","map"],Ac=class{constructor(t,e,i){let s=i||se.parseTrackName(e);this._targetGroup=t,this._bindings=t.subscribe_(e,s)}getValue(t,e){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(t,e)}setValue(t,e){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(t,e)}bind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,i=t.length;e!==i;++e)t[e].bind()}unbind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,i=t.length;e!==i;++e)t[e].unbind()}},se=class n{constructor(t,e,i){this.path=e,this.parsedPath=i||n.parseTrackName(e),this.node=n.findNode(t,this.parsedPath.nodeName),this.rootNode=t,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(t,e,i){return t&&t.isAnimationObjectGroup?new n.Composite(t,e,i):new n(t,e,i)}static sanitizeNodeName(t){return t.replace(/\s/g,"_").replace(yx,"")}static parseTrackName(t){let e=bx.exec(t);if(e===null)throw new Error("PropertyBinding: Cannot parse trackName: "+t);let i={nodeName:e[2],objectName:e[3],objectIndex:e[4],propertyName:e[5],propertyIndex:e[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);Ex.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+t);return i}static findNode(t,e){if(e===void 0||e===""||e==="."||e===-1||e===t.name||e===t.uuid)return t;if(t.skeleton){let i=t.skeleton.getBoneByName(e);if(i!==void 0)return i}if(t.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===e||a.uuid===e)return a;let l=i(a.children);if(l)return l}return null},s=i(t.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(t,e){t[e]=this.targetObject[this.propertyName]}_getValue_array(t,e){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)t[e++]=i[s]}_getValue_arrayElement(t,e){t[e]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(t,e){this.resolvedProperty.toArray(t,e)}_setValue_direct(t,e){this.targetObject[this.propertyName]=t[e]}_setValue_direct_setNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(t,e){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=t[e++]}_setValue_array_setNeedsUpdate(t,e){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=t[e++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(t,e){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=t[e++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(t,e){this.resolvedProperty[this.propertyIndex]=t[e]}_setValue_arrayElement_setNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(t,e){this.resolvedProperty.fromArray(t,e)}_setValue_fromArray_setNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(t,e){this.bind(),this.getValue(t,e)}_setValue_unbound(t,e){this.bind(),this.setValue(t,e)}bind(){let t=this.node,e=this.parsedPath,i=e.objectName,s=e.propertyName,r=e.propertyIndex;if(t||(t=n.findNode(this.rootNode,e.nodeName),this.node=t),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!t){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=e.objectIndex;switch(i){case"materials":if(!t.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}t=t.material.materials;break;case"bones":if(!t.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}t=t.skeleton.bones;for(let d=0;d<t.length;d++)if(t[d].name===c){c=d;break}break;case"map":if("map"in t){t=t.map;break}if(!t.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}t=t.material.map;break;default:if(t[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}t=t[i]}if(c!==void 0){if(t[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,t);return}t=t[c]}}let o=t[s];if(o===void 0){let c=e.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",t);return}let a=this.Versioning.None;this.targetObject=t,t.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:t.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!t.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!t.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}t.morphTargetDictionary[r]!==void 0&&(r=t.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};se.Composite=Ac;se.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};se.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};se.prototype.GetterByBindingType=[se.prototype._getValue_direct,se.prototype._getValue_array,se.prototype._getValue_arrayElement,se.prototype._getValue_toArray];se.prototype.SetterByBindingTypeAndVersioning=[[se.prototype._setValue_direct,se.prototype._setValue_direct_setNeedsUpdate,se.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[se.prototype._setValue_array,se.prototype._setValue_array_setNeedsUpdate,se.prototype._setValue_array_setMatrixWorldNeedsUpdate],[se.prototype._setValue_arrayElement,se.prototype._setValue_arrayElement_setNeedsUpdate,se.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[se.prototype._setValue_fromArray,se.prototype._setValue_fromArray_setNeedsUpdate,se.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var wM=new Float32Array(1);var Ko=class extends uc{constructor(t=10,e=10,i=4473924,s=8947848){i=new It(i),s=new It(s);let r=e/2,o=t/e,a=t/2,l=[],c=[];for(let p=0,m=0,v=-a;p<=e;p++,v+=o){l.push(-a,0,v,a,0,v),l.push(v,0,-a,v,0,a);let y=p===r?i:s;y.toArray(c,m),m+=3,y.toArray(c,m),m+=3,y.toArray(c,m),m+=3,y.toArray(c,m),m+=3}let d=new Ee;d.setAttribute("position",new Yt(l,3)),d.setAttribute("color",new Yt(c,3));let h=new Fo({vertexColors:!0,toneMapped:!1});super(d,h),this.type="GridHelper"}dispose(){this.geometry.dispose(),this.material.dispose()}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:Tc}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=Tc);var Bc={community:5999871,education:3134660,commerce:16765531,entertainment:16747099,science:10181631,gallery:16739229,meeting:7066879};function Xu(n){return Bc[n]||5999871}function Yu(n,t=857382,e=60){let i=new jt(new $o(e,48),new xe({color:t,roughness:1}));i.rotation.x=-Math.PI/2,n.add(i);let s=new Ko(e*2,40,2572398,1450815);s.position.y=.01,n.add(s)}function Ku(n){let t=new Ee,e=[];for(let s=0;s<400;s++)e.push((Math.random()-.5)*300,25+Math.random()*120,(Math.random()-.5)*300);t.setAttribute("position",new Yt(e,3));let i=new ar({color:11191551,size:.35,transparent:!0});return n.add(new Ho(t,i)),i}function Zu(n){n.add(new qo(9417727,1708080,1.15));let t=new Xo(16777215,.7);t.position.set(5,10,4),n.add(t)}function he(n,t,e,i,s,r,o,a,l=0){let c=new jt(new Oi(t,e,i),new xe({color:a,emissive:a,emissiveIntensity:l}));return c.position.set(s,r,o),n.add(c),c}function dn(n,t,e,i,s,r,o,a,l=20){let c=new jt(new lr(t,e,i,l),new xe({color:a}));return c.position.set(s,r,o),n.add(c),c}function Ju(n,t){n.background=new It(659230),n.fog=new sr(659230,25,80),Zu(n),Ku(n);let e=Xu(t.kind);Yu(n,791330,34);let i=[],s=new jt(new lr(33,33,4,48,1,!0),new xe({color:e,emissive:e,emissiveIntensity:.25,transparent:!0,opacity:.28,side:on}));s.position.y=2,n.add(s);let r=t.kind;if(r==="community"){dn(n,4,4.6,.5,0,.25,0,1713986);let o=new jt(new cr(1.2),new xe({color:e,emissive:e,emissiveIntensity:.8,wireframe:!0}));o.position.y=3,n.add(o),i.push(a=>{o.rotation.y+=a*.6});for(let a=0;a<8;a++){let l=a/8*Math.PI*2;dn(n,.35,.45,3.2,Math.cos(l)*10,1.6,Math.sin(l)*10,2241628),he(n,.7,.7,.7,Math.cos(l)*10,3.6,Math.sin(l)*10,e,.7)}}else if(r==="education"){he(n,8,.4,5,0,.2,-8,1713986),he(n,7,3,.25,0,2.4,-10.2,923696),he(n,6.4,2.4,.1,0,2.4,-10.05,e,.5);for(let o=0;o<3;o++)for(let a=-2;a<=2;a++)he(n,1.1,.5,.8,a*2.1,.25,-2+o*2.2,2241628);for(let o=-2;o<=2;o++)dn(n,.18,.18,4.5,o*4,2.25,8,2241628)}else if(r==="commerce"){for(let a=0;a<6;a++){let l=a/6*Math.PI*2,c=Math.cos(l)*9,d=Math.sin(l)*9;he(n,3,2.2,2,c,1.1,d,1713986),he(n,3.4,.25,2.4,c,2.4,d,e,.5).lookAt(0,2.4,0),he(n,2.2,.9,.4,c*.82,.45,d*.82,2241628)}let o=new jt(new bn(1.4,24,18),new xe({color:e,emissive:e,emissiveIntensity:.55}));o.position.y=4,n.add(o),i.push(a=>{o.rotation.y+=a,o.position.y=4+Math.sin(Date.now()/700)*.25}),dn(n,2,2.4,.4,0,.2,0,1713986)}else if(r==="entertainment"){he(n,10,.5,6,0,.25,-9,1713986),he(n,10.5,4.5,.3,0,2.5,-12,923696);let o=he(n,9.4,3.6,.15,0,2.5,-11.8,e,.9);i.push(a=>{o.material.emissiveIntensity=.6+Math.sin(Date.now()/300)*.3});for(let a=0;a<4;a++){let l=new jt(new bn(.35,14,10),new xe({color:[16747099,5999871,3134660,16765531][a],emissiveIntensity:.9,emissive:[16747099,5999871,3134660,16765531][a]}));n.add(l),i.push(c=>{let d=Date.now()/900+a*1.7;l.position.set(Math.cos(d)*7,4.5+Math.sin(d*1.4)*1.2,Math.sin(d)*7)})}}else if(r==="science"){dn(n,3,3.4,.5,0,.25,0,1713986);let o=new jt(new ki(2.2,.12,10,40),new xe({color:e,emissive:e,emissiveIntensity:.8}));o.position.y=3,n.add(o);let a=o.clone();a.rotation.x=Math.PI/2.4,n.add(a);let l=new jt(new bn(.8,18,14),new xe({color:16777215,emissive:e,emissiveIntensity:1}));l.position.y=3,n.add(l),i.push(c=>{o.rotation.z+=c,a.rotation.z-=c*.7});for(let c=0;c<5;c++){let d=c/5*Math.PI*2;he(n,1.6,1,.9,Math.cos(d)*8,.5,Math.sin(d)*8,2241628),dn(n,.22,.22,1.4,Math.cos(d)*8,1.7,Math.sin(d)*8,e)}}else{dn(n,2.4,2.8,.5,0,.25,0,1713986);for(let o=0;o<6;o++){let a=o/6*Math.PI*2,l=Math.cos(a)*11,c=Math.sin(a)*11;he(n,2.6,1.8,.15,l,2,c,e,.35).lookAt(0,2,0),he(n,3,2.2,.1,l,2,c,923696).lookAt(0,2,0)}}for(let o of t.layout||[])Ax(n,o,e);return{update(o){for(let a of i)a(o)}}}function Ax(n,t,e){let i=t.color||e||5999871;switch(t.type){case"stage":he(n,4,.4,3,t.x,.2,t.z,1713986),he(n,4.4,.15,3.4,t.x,.47,t.z,i,.4);break;case"seats":for(let s=-1;s<=1;s++)he(n,.9,.45,.7,t.x+s*1.3,.23,t.z,2241628);break;case"stall":he(n,2.4,1.8,1.6,t.x,.9,t.z,1713986),he(n,2.8,.2,2,t.x,2,t.z,i,.5);break;case"screen":he(n,3,2,.12,t.x,1.6,t.z,i,.7);break;case"pillar":dn(n,.25,.3,3.4,t.x,1.7,t.z,2241628),he(n,.6,.6,.6,t.x,3.7,t.z,i,.7);break;case"plant":dn(n,.3,.4,.5,t.x,.25,t.z,2898526);{let s=new jt(new bn(.55,10,8),new xe({color:3120750}));s.position.set(t.x,.95,t.z),n.add(s)}break;case"light":dn(n,.08,.08,2.6,t.x,1.3,t.z,2898526);{let s=new jt(new bn(.28,10,8),new xe({color:i,emissive:i,emissiveIntensity:1}));s.position.set(t.x,2.8,t.z),n.add(s)}break;default:he(n,1,1,1,t.x,.5,t.z,i,.3)}}function Tx(n,t="#aac4ff"){let e=document.createElement("canvas");e.width=512,e.height=128;let i=e.getContext("2d");i.font="bold 56px system-ui, sans-serif",i.textAlign="center",i.textBaseline="middle",i.shadowColor="rgba(0,0,0,.8)",i.shadowBlur=12,i.fillStyle=t,i.fillText(n.slice(0,24),256,64);let s=new Vo(e),r=new ko(new or({map:s,transparent:!0,depthWrite:!1}));return r.scale.set(4,1,1),r}function ju(n,t){n.background=new It(461590),n.fog=new sr(461590,20,90),Zu(n);let e=Ku(n);Yu(n);let i=new jt(new bn(2.2,20,20),new xe({color:16765531,emissive:16765531,emissiveIntensity:1})),s=new jt(new bn(1.6,20,20),new xe({color:14674175,emissive:9414877,emissiveIntensity:.7}));n.add(i),n.add(s);let r=new It(2574982),o=new It(461590),a=0;function l(p){a+=p*.02;let m=a%(Math.PI*2);i.position.set(Math.cos(m)*70,Math.sin(m)*45,-40),s.position.set(Math.cos(m+Math.PI)*70,Math.sin(m+Math.PI)*45,-40);let v=Math.max(0,Math.sin(m));n.background.copy(o).lerp(r,v*.85),n.fog&&n.fog.color.copy(n.background),e.opacity=1-v*.9}l(0);let c=[],d=Math.max(7,t.length*2.2);t.forEach((p,m)=>{let v=m/t.length*Math.PI*2,y=Math.cos(v)*d,u=Math.sin(v)*d,g=Xu(p.kind),_=new jt(new ki(1.4,.18,12,40),new xe({color:g,emissive:g,emissiveIntensity:.7}));_.position.set(y,1.9,u),_.lookAt(0,1.9,0),n.add(_);let M=dn(n,1.1,1.3,.25,y,.12,u,1713986,24),f=Tx(p.name);f.position.set(y,4.1,u),n.add(f),c.push({mesh:_,world:p})});let h=new jt(new cr(1),new xe({color:5999871,emissive:5999871,emissiveIntensity:.9,wireframe:!0}));return h.position.y=3.2,n.add(h),{portals:c,beacon:h,update:l}}function Qu(n,t={},e){let i=t.world?"3d":"map",s=null,r=t.world||null,o=()=>{let l=Xn();n.innerHTML=`
    <div class="world-app">
      <div class="wa-tabs">
        <button class="wa-tab ${i==="map"?"cur":""}" data-m="map">\u{1F5FA} ${x("2D Map")}</button>
        <button class="wa-tab ${i==="3d"?"cur":""}" data-m="3d">\u{1F30D} ${x("3D World")}</button>
      </div>
      <div class="wa-body" id="wa-body"></div>
      <p class="muted small pad">${x("Worlds render on this device. The shared directory is live in OMNI BROWSER; multiplayer presence comes later.")}</p>
    </div>`,n.querySelectorAll(".wa-tab").forEach(d=>d.onclick=()=>{i=d.dataset.m,r=null,s&&(s(),s=null),o()});let c=n.querySelector("#wa-body");i==="map"?a(c,l):s=Cx(c,l,r),r=null},a=(l,c)=>{l.innerHTML=`<div class="wmap">
      ${c.map(d=>`
        <button class="wmap-card" data-address="${d.address}">
          <span class="wc-kind">${ze(d.kind)}</span><b>${d.name}</b>
          <span class="wc-addr">${d.address}</span>
          ${d.demo?`<span class="badge demo">${x("DEMO")}</span>`:`<span class="badge local">${x("LOCAL")}</span>`}
        </button>`).join("")}
    </div>`,l.querySelectorAll("[data-address]").forEach(d=>d.onclick=()=>{window.__omni.openAddress(d.dataset.address)})};return o(),l=>{l&&l.world&&(i="3d",r=l.world),s&&(s(),s=null),o()}}function Cx(n,t,e){n.innerHTML=`
    <div class="w3d-wrap">
      <canvas class="w3d"></canvas>
      <div class="w3d-hud">
        <span class="badge demo" id="w3d-badge">${x("HUB")}</span>
        <span id="w3d-msg"></span>
      </div>
      <canvas class="w3d-minimap" width="132" height="132"></canvas>
      <div class="w3d-controls">
        <button data-dir="f">\u25B2</button>
        <div><button data-dir="l">\u25C0</button><button data-dir="b">\u25BC</button><button data-dir="r">\u25B6</button></div>
      </div>
      <p class="w3d-help muted small">${x("Drag to look around. Use the arrows or WASD to walk. Step into a portal to travel.")}</p>
    </div>`;let i=n.querySelector("canvas"),s=n.querySelector(".w3d-minimap"),r=s.getContext("2d"),o=n.querySelector("#w3d-badge"),a=n.querySelector("#w3d-msg"),l=new Uo({canvas:i,antialias:!0}),c=new Ne(70,1,.1,200);c.position.set(0,1.7,8);let d=null,h=[],p=null,m=null,v=null,y=null;function u(){d&&(d.traverse(Z=>{Z.geometry&&Z.geometry.dispose(),Z.material&&(Array.isArray(Z.material)?Z.material:[Z.material]).forEach(xt=>xt.dispose())}),d=null)}function g(){u(),d=new rr,y=null;let Z=ju(d,t);h=Z.portals,p=Z.beacon,v=Z.update||null,m=null,c.position.set(0,1.7,8),o.textContent=x("HUB")}function _(Z){u(),d=new rr,y=Z,v=null,m=Ju(d,Z).update;let X=new jt(new ki(1.1,.15,12,36),new xe({color:16777215,emissive:9417727,emissiveIntensity:.8}));X.position.set(0,1.7,12),d.add(X),h=[{mesh:X,world:null,back:!0}],p=null,c.position.set(0,1.7,17),o.textContent=Z.name,wr(Z.id)}if(e){let Z=t.find(xt=>xt.id===e);Z?_(Z):g()}else g();let M=0,f=0,S={f:!1,b:!1,l:!1,r:!1},A=(Z,xt)=>{S[Z]=xt};n.querySelectorAll("[data-dir]").forEach(Z=>{let xt=Z.dataset.dir;Z.addEventListener("pointerdown",()=>A(xt,!0)),Z.addEventListener("pointerup",()=>A(xt,!1)),Z.addEventListener("pointerleave",()=>A(xt,!1))});let T=Z=>b(Z,!0),P=Z=>b(Z,!1);function b(Z,xt){let X={KeyW:"f",ArrowUp:"f",KeyS:"b",ArrowDown:"b",KeyA:"l",ArrowLeft:"l",KeyD:"r",ArrowRight:"r"}[Z.code];X&&(S[X]=xt,Z.preventDefault())}window.addEventListener("keydown",T),window.addEventListener("keyup",P);let w=!1,R=0,D=0;i.addEventListener("pointerdown",Z=>{w=!0,R=Z.clientX,D=Z.clientY}),window.addEventListener("pointerup",()=>w=!1),i.addEventListener("pointermove",Z=>{w&&(M-=(Z.clientX-R)*.004,f=Math.max(-1.2,Math.min(1.2,f-(Z.clientY-D)*.004)),R=Z.clientX,D=Z.clientY)});let N=0,H=!0,G=new Yo;function V(){let Z=n.clientWidth||600,xt=Math.max(320,n.clientHeight-40)||420;l.setSize(Z,xt,!1),c.aspect=Z/xt,c.updateProjectionMatrix()}V(),window.addEventListener("resize",V);let Y=0,U=null;function j(){let Z=s.width,xt=y?30:55,X=(Z/2-8)/xt,et=_t=>Z/2+_t*X,ut=_t=>Z/2+_t*X;if(r.clearRect(0,0,Z,Z),r.fillStyle="rgba(8,14,30,.72)",r.beginPath(),r.arc(Z/2,Z/2,Z/2-1,0,Math.PI*2),r.fill(),r.strokeStyle="rgba(120,150,220,.35)",r.beginPath(),r.arc(Z/2,Z/2,Z/2-4,0,Math.PI*2),r.stroke(),y&&Array.isArray(y.layout)){r.fillStyle="rgba(160,190,255,.75)";for(let _t of y.layout)r.fillRect(et(_t.x)-2,ut(_t.z)-2,4,4)}for(let _t of h)r.fillStyle=_t.back?"#ffffff":"#7fd4ff",r.beginPath(),r.arc(et(_t.mesh.position.x),ut(_t.mesh.position.z),3.5,0,Math.PI*2),r.fill();let dt=et(c.position.x),Mt=ut(c.position.z);r.save(),r.translate(dt,Mt),r.rotate(-M),r.fillStyle="#ffd25b",r.beginPath(),r.moveTo(0,-6),r.lineTo(4,5),r.lineTo(-4,5),r.closePath(),r.fill(),r.restore()}function nt(){if(!H)return;N=requestAnimationFrame(nt);let Z=Math.min(.05,G.getDelta());Y=Math.max(0,Y-Z);let xt=6*Z,X=Math.sin(M),et=Math.cos(M);S.f&&(c.position.x-=X*xt,c.position.z-=et*xt),S.b&&(c.position.x+=X*xt,c.position.z+=et*xt),S.l&&(c.position.x-=et*xt,c.position.z+=X*xt),S.r&&(c.position.x+=et*xt,c.position.z-=X*xt);let ut=y?30:55,dt=Math.hypot(c.position.x,c.position.z);dt>ut&&(c.position.x*=ut/dt,c.position.z*=ut/dt),c.position.y=1.7,c.rotation.set(0,0,0),c.rotateY(M),c.rotateX(f),p&&(p.rotation.y+=Z*.6);for(let _t of h)_t.mesh.rotation.z+=Z*.4;m&&m(Z),v&&v(Z),j();let Mt=null;for(let _t of h)if(c.position.distanceTo(_t.mesh.position)<2.2){Mt=_t;break}if(Mt!==U)if(U=Mt,Mt){let _t=Mt.back?"":Mt.world.desc||(Mt.world.descKey?x(Mt.world.descKey):"");a.innerHTML=`<button class="cta small" id="w3d-enter">${Mt.back?x("Return to hub"):x("Enter")+" "+Mt.world.name}</button>`+(_t?`<p class="w3d-portal-desc muted small">${_t}</p>`:""),a.querySelector("#w3d-enter").onclick=()=>ht(Mt)}else a.textContent="";l.render(d,c)}function ht(Z){Y>0||(Y=1,U=null,a.textContent="",Z.back?g():_(Z.world))}return nt(),()=>{H=!1,cancelAnimationFrame(N),window.removeEventListener("keydown",T),window.removeEventListener("keyup",P),window.removeEventListener("resize",V),u(),l.dispose()}}ee();ne();function tf(n,t,e){let i=()=>{let o=k.get("identity",null),a=Be(),l=a&&o&&a.handle===o.handle;o?(n.innerHTML=`
      <div class="pad">
        <div class="id-card">
          <div class="id-avatar">${(o.name||"?").slice(0,1).toUpperCase()}</div>
          <h2>${o.name}</h2>
          <p class="mono">omni://user/${o.handle}</p>
          ${l?`<p class="badge net">${x("NETWORK IDENTITY - listed in the OMNI directory")}</p>`:`<p class="badge local">${x("LOCAL IDENTITY - this device")}</p>`}
        </div>
        <p class="muted">${l?x("Your identity and published spaces are listed in the early OMNI NETWORK directory. The key that controls them stays on this device; full sign-in across devices comes later."):x("This identity lives only in this browser. A shared account with single sign-on across OMNIVERSE services comes with the OMNI IDENTITY server milestone.")}</p>
        <div class="row">
          <button class="ghost" id="id-copy">${x("Copy address")}</button>
          <button class="danger" id="id-del">${x("Delete local identity")}</button>
        </div>
      </div>`,n.querySelector("#id-copy").onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(`omni://user/${o.handle}`),n.querySelector("#id-copy").textContent=x("Copied")},n.querySelector("#id-del").onclick=()=>{k.remove("identity"),i()}):(n.innerHTML=`
      <div class="pad">
        <h2>${x("Create your OMNI identity")}</h2>
        <p class="muted">${x("One identity for every world and service. In this build it is saved on this device only.")}</p>
        <label>${x("Display name")}<input id="id-name" maxlength="40" placeholder="AETHON Explorer"></label>
        <label>${x("Handle (your omni:// address)")}<input id="id-handle" maxlength="24" placeholder="explorer"></label>
        <button class="cta" id="id-save">${x("Create identity")}</button>
        <p class="badge local">${x("LOCAL \u2014 no server account yet")}</p>
      </div>`,n.querySelector("#id-save").onclick=()=>{let c=n.querySelector("#id-name").value.trim(),d=n.querySelector("#id-handle").value.trim().toLowerCase().replace(/[^a-z0-9_-]/g,"");if(!c||!d){n.querySelector("#id-save").textContent=x("Name and handle are required");return}k.set("identity",{name:c,handle:d,created:Date.now()}),va(c,d).then(h=>{h.ok&&(k.get("worlds",[]).forEach(p=>fn(p)),i())}),i()})};i();let s=k.get("identity",null),r=Be();return s&&(!r||r.handle!==s.handle)&&va(s.name,s.handle).then(o=>{o.ok&&(k.get("worlds",[]).forEach(a=>fn(a)),i())}),i}ee();ne();var ef=[{id:"community",icon:"\u{1F3DB}",nameKey:"Community space",descKey:"A gathering place with rooms and announcements."},{id:"commerce",icon:"\u{1F6CD}",nameKey:"Storefront",descKey:"A shop front for products. Trading is not enabled in this build."},{id:"education",icon:"\u{1F393}",nameKey:"Classroom",descKey:"A teaching space with a stage and seats."},{id:"gallery",icon:"\u{1F5BC}",nameKey:"Gallery",descKey:"A showroom for images and creations."},{id:"meeting",icon:"\u{1F4AC}",nameKey:"Meeting room",descKey:"A private room for your team."}],nf=[{id:"stage",icon:"\u{1F3A4}",nameKey:"Stage"},{id:"seats",icon:"\u{1FA91}",nameKey:"Seats"},{id:"stall",icon:"\u{1F6CD}",nameKey:"Stall"},{id:"screen",icon:"\u{1F5A5}",nameKey:"Screen"},{id:"pillar",icon:"\u{1F3DB}",nameKey:"Pillar"},{id:"plant",icon:"\u{1F33F}",nameKey:"Plant"},{id:"light",icon:"\u{1F4A1}",nameKey:"Light"}],En=12,Qo=30;function sf(n,t={},e){e.setBadge(x("QUICK BUILDER"));let i=()=>{if(t.edit)return r(t.edit);let o=k.get("worlds",[]);n.innerHTML=`
    <div class="pad">
      <h2>${x("Create a space")}</h2>
      <p class="muted">${x("Quick Builder: pick a template and get a shareable omni:// address. Saved on this device in this build.")}</p>
      <div class="tpl-grid">
        ${ef.map(a=>`<button class="tpl" data-tp="${a.id}">
          <span class="tpl-icon">${a.icon}</span><b>${x(a.nameKey)}</b><p>${x(a.descKey)}</p>
        </button>`).join("")}
      </div>
      <h3>${x("Your spaces")}</h3>
      ${o.length?`<div class="mine">${o.map(a=>`
        <div class="mine-row" data-addr="${a.address}">
          <span>${ze(a.kind)}</span><b>${a.name}</b>
          <span class="mono small">${a.address}</span>
          <span class="badge local" data-role="netstate">${x("LOCAL")}</span>
          ${Be()?`<button class="ghost small" data-pub="${a.id}">${x("Publish")}</button>`:""}
          <button class="ghost small" data-edit="${a.id}">${x("Edit")}</button>
          <button class="ghost small" data-open="${a.address}">${x("Open")}</button>
          <button class="danger small" data-del="${a.id}">${x("Delete")}</button>
        </div>`).join("")}</div>`:`<p class="muted">${x("Nothing created yet.")}</p>`}
      <p class="muted small">${x("Visual Studio is an early top-down editor; Developer Studio (SDK/API) is a planned milestone.")}</p>
    </div>`,n.querySelectorAll("[data-tp]").forEach(a=>a.onclick=()=>s(a.dataset.tp)),n.querySelectorAll("[data-open]").forEach(a=>a.onclick=()=>window.__omni.openAddress(a.dataset.open)),n.querySelectorAll("[data-edit]").forEach(a=>a.onclick=()=>r(a.dataset.edit)),n.querySelectorAll("[data-del]").forEach(a=>a.onclick=()=>{if(!confirm(x("Delete this space and its layout?")))return;let l=o.find(c=>c.id===a.dataset.del);l&&Be()&&Bs(l.address),Rd(a.dataset.del),i()}),n.querySelectorAll("[data-pub]").forEach(a=>a.onclick=async()=>{let l=o.find(m=>m.id===a.dataset.pub);if(!l)return;let c=n.querySelector(`[data-addr="${l.address}"]`),d=c&&c.querySelector('[data-role="netstate"]'),h=d&&d.dataset.pub==="1";a.disabled=!0;let p=h?await Bs(l.address):await fn(l);if(a.disabled=!1,p.ok){i();return}d&&(d.textContent=h?x("NETWORK"):x("LOCAL"))}),Be()&&o.length&&Gi().then(a=>{if(!a)return;let l=Be();for(let c of o){let d=n.querySelector(`[data-addr="${c.address}"]`);if(!d)continue;let h=d.querySelector('[data-role="netstate"]'),p=a.find(m=>m.address===c.address);if(p){h.className="badge net",h.dataset.pub="1",h.textContent=x("NETWORK")+" \xB7 "+(p.visits||0)+" "+x("visits");let m=d.querySelector("[data-pub]");m&&(m.textContent=x("Unpublish"))}else h.className="badge local",h.dataset.pub="",h.textContent=x("LOCAL")}})},s=o=>{let a=ef.find(l=>l.id===o);n.innerHTML=`
    <div class="pad">
      <h2>${a.icon} ${x(a.nameKey)}</h2>
      <label>${x("Name your space")}<input id="cw-name" maxlength="40"></label>
      <div class="row">
        <button class="cta" id="cw-create">${x("Create")}</button>
        <button class="ghost" id="cw-back">${x("Back")}</button>
      </div>
    </div>`,n.querySelector("#cw-back").onclick=()=>{t.edit=null,i()},n.querySelector("#cw-create").onclick=()=>{let l=n.querySelector("#cw-name").value.trim();if(!l){n.querySelector("#cw-create").textContent=x("A name is required");return}let c=Mr({name:l,template:o});n.innerHTML=`<div class="pad">
        <h2>\u2705 ${x("Space created")}</h2>
        <p class="mono">${c.address}</p>
        <p class="badge local" id="cw-badge">${Be()?x("Publishing to the OMNI NETWORK..."):x("LOCAL \u2014 saved on this device")}</p>
        <div class="row">
          <button class="cta" id="cw-edit">${x("Build it in Visual Studio")}</button>
          <button class="ghost" id="cw-more">${x("Create another")}</button>
        </div>
      </div>`,Be()&&fn(c).then(d=>{let h=n.querySelector("#cw-badge");h&&(d.ok?(h.className="badge net",h.textContent=x("NETWORK - listed in the shared directory")):h.textContent=x("Saved on this device; network publish will retry on the next edit."))}),n.querySelector("#cw-edit").onclick=()=>r(c.id),n.querySelector("#cw-more").onclick=()=>{t.edit=null,i()}}},r=o=>{let a=ya(o);if(!a)return t.edit=null,i();let l=[...a.layout||[]],c="stage",d=!1,h="#"+(Bc[a.kind]||5999871).toString(16).padStart(6,"0");e.setBadge(x("VISUAL STUDIO")),n.innerHTML=`
    <div class="pad vs">
      <h2>\u{1F6E0} ${a.name}</h2>
      <label>${x("Name")}<input id="vs-name" maxlength="40" value="${a.name.replace(/"/g,"&quot;")}"></label>
      <label>${x("Description")}<input id="vs-desc" maxlength="120" value="${(a.desc||"").replace(/"/g,"&quot;")}" placeholder="${x("What is this space about?")}"></label>
      <div class="vs-tools">
        ${nf.map(f=>`<button class="vs-tool" data-tool="${f.id}" title="${x(f.nameKey)}">${f.icon}</button>`).join("")}
        <button class="vs-tool" data-erase="1" title="${x("Erase")}">\u{1F9FD}</button>
        <input type="color" id="vs-color" value="${h}" title="${x("Accent color")}">
      </div>
      <canvas id="vs-canvas" class="vs-canvas" width="480" height="480"></canvas>
      <div class="row">
        <button class="cta small" id="vs-save">${x("Save layout")}</button>
        <button class="ghost small" id="vs-clear">${x("Clear all")}</button>
        <button class="ghost small" id="vs-view">\u{1F30D} ${x("View in 3D")}</button>
        <button class="ghost small" id="vs-back">${x("Back")}</button>
      </div>
      <p class="muted small" id="vs-count"></p>
    </div>`;let p=n.querySelector("#vs-canvas"),m=p.getContext("2d"),v=p.width/En,y=f=>(f+.5)/En*Qo-Qo/2,u=f=>Math.floor((f+Qo/2)/Qo*En);function g(){m.fillStyle="#0b1226",m.fillRect(0,0,p.width,p.height),m.strokeStyle="rgba(120,150,220,.18)";for(let f=0;f<=En;f++)m.beginPath(),m.moveTo(f*v,0),m.lineTo(f*v,p.height),m.stroke(),m.beginPath(),m.moveTo(0,f*v),m.lineTo(p.width,f*v),m.stroke();for(let f of l){let S=u(f.x),A=u(f.z);m.fillStyle=f.color||h,m.globalAlpha=.85,m.fillRect(S*v+3,A*v+3,v-6,v-6),m.globalAlpha=1,m.font=`${v*.55}px serif`,m.textAlign="center",m.textBaseline="middle";let T=nf.find(P=>P.id===f.type);m.fillText(T?T.icon:"\u25A6",S*v+v/2,A*v+v/2+1)}n.querySelector("#vs-count").textContent=l.length+" "+x("objects placed")}g(),n.querySelectorAll("[data-tool]").forEach(f=>f.onclick=()=>{c=f.dataset.tool,d=!1,n.querySelectorAll(".vs-tool").forEach(S=>S.classList.remove("cur")),f.classList.add("cur")}),n.querySelector("[data-erase]").onclick=f=>{d=!0,n.querySelectorAll(".vs-tool").forEach(S=>S.classList.remove("cur")),f.target.classList.add("cur")},n.querySelector(`[data-tool="${c}"]`).classList.add("cur"),n.querySelector("#vs-color").oninput=f=>{h=f.target.value};let _=-1;p.addEventListener("pointerdown",f=>{let S=p.getBoundingClientRect(),A=Math.floor((f.clientX-S.left)/S.width*En),T=Math.floor((f.clientY-S.top)/S.height*En),P=y(A),b=y(T),w=l.findIndex(N=>u(N.x)===A&&u(N.z)===T);d?w>=0&&l.splice(w,1):w>=0?_=w:(l.push({type:c,x:P,z:b,color:h}),_=l.length-1),g();let R=N=>{if(_<0)return;let H=Math.floor((N.clientX-S.left)/S.width*En),G=Math.floor((N.clientY-S.top)/S.height*En);H<0||G<0||H>=En||G>=En||(l[_].x=y(H),l[_].z=y(G),g())},D=()=>{_=-1,window.removeEventListener("pointermove",R),window.removeEventListener("pointerup",D)};window.addEventListener("pointermove",R),window.addEventListener("pointerup",D)}),n.querySelector("#vs-save").onclick=()=>{let f=n.querySelector("#vs-name").value.trim()||a.name,S=n.querySelector("#vs-desc").value.trim();xa(a.id,{layout:l,name:f,desc:S}),M(f,S),n.querySelector("#vs-save").textContent=x("Saved")},n.querySelector("#vs-clear").onclick=()=>{l=[],g()},n.querySelector("#vs-view").onclick=()=>{let f=n.querySelector("#vs-name").value.trim()||a.name,S=n.querySelector("#vs-desc").value.trim();xa(a.id,{layout:l,name:f,desc:S}),window.__omni.wm.openApp("world",{params:{world:a.id}})};let M=(f,S)=>{if(!Be())return;let A=n.querySelector("#vs-count");fn({...a,name:f,desc:S}).then(T=>{A&&(A.textContent+=T.ok?" \xB7 "+x("Synced to the network"):" \xB7 "+x("Saved on this device"))})};n.querySelector("#vs-back").onclick=()=>{t.edit=null,e.setBadge(x("QUICK BUILDER")),i()}};return i(),o=>{t={...t,...o||{}},i()}}ee();ne();var rf=[{id:"tpl-stage",icon:"\u{1F3A4}",nameKey:"Event Stage",price:"Free",kind:"entertainment"},{id:"tpl-office",icon:"\u{1F3E2}",nameKey:"Office Hub",price:"Free",kind:"community"},{id:"tpl-lab",icon:"\u{1F52C}",nameKey:"Science Lab",price:"Free",kind:"science"},{id:"tpl-arena",icon:"\u{1F3DF}",nameKey:"Game Arena",price:"Creator Pro",kind:"entertainment",locked:!0},{id:"tpl-campus",icon:"\u{1F3EB}",nameKey:"Full Campus",price:"Business",kind:"education",locked:!0}],Rx=[{id:"free",nameKey:"Free",descKey:"Account, exploration, basic creation, community."},{id:"pro",nameKey:"Creator Pro",descKey:"Advanced tools, larger spaces, statistics."},{id:"biz",nameKey:"Business",descKey:"Team management, brand identity, advanced tools."},{id:"ent",nameKey:"Enterprise",descKey:"Extended administration, integrations, institutional support."}];function of(n){let t=()=>{n.innerHTML=`
    <div class="pad">
      <div class="banner demo-banner">\u{1F6A7} ${x("Design preview \u2014 payments are not enabled and nothing is charged.")}</div>
      <h2>${x("Templates")}</h2>
      <div class="tpl-grid">
        ${rf.map(e=>`<div class="tpl">
          <span class="tpl-icon">${e.icon}</span><b>${x(e.nameKey)}</b>
          <p><span class="badge ${e.locked?"plan":"free"}">${e.locked?x("Plan")+": "+e.price:x("Free")}</span></p>
          <button class="${e.locked?"ghost":"cta"} small" data-it="${e.id}" ${e.locked?"disabled":""}>
            ${e.locked?x("Not available yet"):x("Use in Creator")}
          </button>
        </div>`).join("")}
      </div>
      <h2>${x("Freemium plans")}</h2>
      <p class="muted small">${x("The free tier will always include basic access. Paid plans buy extra tools and resources, never basic access.")}</p>
      <div class="plans">
        ${Rx.map((e,i)=>`<div class="plan-card ${i===0?"cur":""}">
          <h3>${x(e.nameKey)}</h3><p>${x(e.descKey)}</p>
          ${i===0?`<span class="badge free">${x("Active in this build")}</span>`:`<span class="badge plan">${x("Not enabled")}</span>`}
        </div>`).join("")}
      </div>
    </div>`,n.querySelectorAll("[data-it]:not([disabled])").forEach(e=>e.onclick=()=>{let i=rf.find(r=>r.id===e.dataset.it),s=Mr({name:x(i.nameKey),template:i.kind});window.__omni.openAddress(s.address)})};return t(),t}ee();ne();var Tn=null;function Px(n){return Cr(n.id,90,160)}function Lx(n){return`<div class="ph-ed"><div class="ph-prev" id="ph-prev"></div><div class="ph-ctl">
    <div class="row">${[["cover","Fill"],["contain","Fit"]].map(([t,e])=>`<button class="chip ${n.fit===t?"cur":""}" data-fit="${t}">${x(e)}</button>`).join("")}</div>
    <label class="muted small">${x("Zoom")}<input type="range" id="ph-zoom" min="100" max="300" value="${n.zoom}"></label>
    <label class="muted small">${x("Left / right")}<input type="range" id="ph-x" min="0" max="100" value="${n.x}"></label>
    <label class="muted small">${x("Up / down")}<input type="range" id="ph-y" min="0" max="100" value="${n.y}"></label>
    <button class="cta small" id="ph-home">${x("Use as home wallpaper")}</button>
    <p class="muted small">${x("Use on page")}</p>
    <div class="row">${[0,1,2,3,4,5].map(t=>`<button class="chip ${(k.get("pageWallMap",{})||{})[t]==="my:"+n.id?"cur":""}" data-pp="${t}">${t+1}</button>`).join("")}</div>
    <button class="ghost small" id="ph-del">${x("Delete this photo")}</button></div></div>`}var hf=["#5b8cff","#9b5bff","#2fd4c4","#ff8a5b","#ffd25b"],Nx=[["glass","Aurora Glass","#274a86,#14c8b4"],["neon","Midnight Neon","#8a2bff,#ff2e93"],["frost","Light Frost","#cfe0ff,#bff5ea"],["sunset","Sunset","#ff7a45,#c2185b"],["forest","Forest","#1f8a5b,#0b3d2e"],["ocean","Ocean","#0a6cff,#00d4ff"],["amoled","AMOLED Black","#000000,#1a1a1a"],["sakura","Sakura","#ff8fb8,#b86bff"],["crimson","Crimson Arena","#ff2d55,#5a0a1c"],["gold","Royal Gold","#ffcf4d,#6a4a00"],["mint","Mint Fresh","#2fe0b4,#0b8fd6"],["lavender","Lavender","#b9a2ff,#6a4bd8"],["graphite","Graphite","#5a6275,#1b1f2a"],["cyber","Cyber Yellow","#fff200,#1a1a00"],["desert","Desert Sand","#e0a85a,#6a3a0a"],["arctic","Arctic Blue","#bfe6ff,#3a86c8"]];function uf(n){let t=()=>{let e=k.get("accent",hf[0]),i=k.get("wallpaper","aurora"),s=k.get("uiMode","auto"),r=k.get("theme","glass"),o=k.get("startApp","home"),a=["home",...Object.keys(window.__omni.APPS).filter(f=>f!=="home"&&f!=="about")],l=k.get("favApps",["browser","world","files","creator","market","identity"]);n.innerHTML=`
    <div class="pad">
      <h2>${x("Settings")}</h2>
      <h3>${x("Language")}</h3>
      <button class="ghost" id="st-lang"><b class="lang-glyph">A<small>\u6587</small></b> ${x("Change language")}</button>
      <h3>${x("Home screen")}</h3>
      <p class="muted small">${x("Choose the style of the home screen and which app opens first.")}</p>
      <div class="row">${Nx.map(([f,S,A])=>`<button class="chip ${f===r?"cur":""}" data-theme="${f}"><i class="chip-dot" style="background:linear-gradient(135deg,${A.split(",")[0]},${A.split(",")[1]})"></i>${x(S)}</button>`).join("")}</div>
      <label class="muted small" style="display:block;margin-top:10px">${x("Open at start")}
        <select id="st-start" class="start-sel">${a.map(f=>`<option value="${f}" ${f===o?"selected":""}>${f==="home"?x("Home screen"):x(window.__omni.APPS[f].nameKey)}</option>`).join("")}</select></label>
      <h3>${x("Interface")}</h3>
      <p class="muted small">${x("Desktop mode has movable windows, a Start menu and keyboard shortcuts. Phone mode has full-screen apps and an app switcher. OMNIVERSE is a web OS in your browser, not a native operating system.")}</p>
      <div class="row">${[["auto","Auto"],["desktop","Desktop"],["phone","Phone"],["tv","TV"]].map(([f,S])=>`<button class="chip ${f===s?"cur":""}" data-ui="${f}">${x(S)}</button>`).join("")}</div>
      <p class="muted small">${x("Desktop style")}</p>
      <div class="row">${[["classic","Classic"],["orbit","Orbit"],["lanes","Lanes"],["deck","Deck"],["mosaic","Mosaic"],["carousel","Carousel"],["panels","Panels"]].map(([f,S])=>`<button class="chip ${f===k.get("deskMode","classic")?"cur":""}" data-dk="${f}">${x(S)}</button>`).join("")}</div>
      <p class="muted small">${x("Orbit: floating cards on an endless canvas. Lanes: windows in horizontal lanes. Deck: a hand of cards. Applies in desktop mode.")}</p>
      <p class="muted small">${x("Shortcuts: Ctrl+K Start and search, Alt+W close window, Alt+Q next window, double-click a title bar to maximize.")}</p>
      ${tn()?`<button class="ghost" id="st-homeapp">${x("Set OMNIVERSE as the default home app")}</button>
        <p class="muted small">${Od()?x("OMNIVERSE is running as a launcher shell."):x("Opens Android settings so you can choose OMNIVERSE as the home app.")}</p>`:""}
      <h3>${x("Apps layout")}</h3>
      <p class="muted small">${x("Choose how your phone apps are arranged on the home screen.")}</p>
      <div class="row">${[["all","All apps on home"],["picked","Only my picked apps"],["drawer","Drawer only"]].map(([f,S])=>`<button class="chip ${f===k.get("appsLayout","all")?"cur":""}" data-al="${f}">${x(S)}</button>`).join("")}</div>
      <p class="muted small">${x("Dock position")}</p>
      <div class="row">${[["bottom","Bottom"],["top","Top"]].map(([f,S])=>`<button class="chip ${f===k.get("dockPos","bottom")?"cur":""}" data-dp="${f}">${x(S)}</button>`).join("")}</div>
      <h3>${x("Home scroll")}</h3>
      <p class="muted small">${x("Scroll your apps up and down, or swipe sideways between pages.")}</p>
      <div class="row">${[["vertical","Vertical"],["pages","Horizontal pages"]].map(([f,S])=>`<button class="chip ${f===k.get("homeScroll","vertical")?"cur":""}" data-hsc="${f}">${x(S)}</button>`).join("")}</div>
      <p class="muted small">${x("Page effect")}</p>
      <div class="row">${oh.map(([f,S])=>`<button class="chip ${f===k.get("pageEffect","slide")?"cur":""}" data-pe="${f}">${x(S)}</button>`).join("")}</div>
      <p class="muted small">${x("Icon size")}</p>
      <div class="row">${[["s","Small"],["m","Medium"],["l","Large"]].map(([f,S])=>`<button class="chip ${f===k.get("pgSize","m")?"cur":""}" data-pgz="${f}">${x(S)}</button>`).join("")}</div>
      <p class="muted small">${x("Columns")}</p>
      <div class="row">${[3,4,5,6].map(f=>`<button class="chip ${f===k.get("pgCols",4)?"cur":""}" data-pgc="${f}">${f}</button>`).join("")}</div>
      <p class="muted small">${x("Rows per page")}</p>
      <div class="row">${["auto",4,5,6,7,8].map(f=>`<button class="chip ${String(f)===String(k.get("pgRows","auto"))?"cur":""}" data-pgr="${f}">${f==="auto"?x("Auto (fill screen)"):f}</button>`).join("")}</div>
      <p class="muted small">${x("Changing backgrounds")}</p>
      <div class="row">${[["same","Off"],["perpage","Different on each page"],["custom","My choice per page"],["auto","Slideshow"]].map(([f,S])=>`<button class="chip ${f===k.get("pageWall","same")?"cur":""}" data-pw="${f}">${x(S)}</button>`).join("")}</div>
      <div class="row">${[8,15,30,60].map(f=>`<button class="chip ${f===k.get("pageWallSec",15)?"cur":""}" data-ps="${f}">${f} ${x("sec")}</button>`).join("")}</div>
      <h3>${x("My photos as wallpaper")}</h3>
      <p class="muted small">${x("Pick photos from your phone gallery. They stay on this device. Tap a photo to adjust it and choose where to use it.")}</p>
      <div class="row">${yi().map(f=>`<span class="mw"><button class="wall-th ${Tn===f.id?"cur":""}" data-ph="${f.id}"></button></span>`).join("")}<label class="chip">+ ${x("Add photos")}<input type="file" accept="image/*" multiple id="st-mywall" hidden></label></div>
      ${Tn&&Vs(Tn)?Lx(Vs(Tn)):""}
      <div class="row"><button class="ghost small" id="ph-reset">${x("Reset to default wallpaper")}</button>${yi().length?`<button class="ghost small" id="ph-clear">${x("Delete all my photos")}</button>`:""}</div>
      <h3>${x("Pinned sites")}</h3>
      <p class="muted small">${x("Pinned sites appear as icons on your home screen. OMNIVERSE cannot read the pins or bookmarks inside Chrome, Firefox or other browsers. Export your bookmarks from that browser and import the file here, paste links, or add a site by address.")}</p>
      <div class="row"><input id="ps-url" placeholder="${x("Site address, for example youm7.com")}" autocomplete="off"><button class="cta small" id="ps-add">${x("Pin")}</button></div>
      <div class="row"><label class="chip">${x("Import bookmarks file")}<input type="file" accept=".html,.htm,.txt,text/html,text/plain" id="ps-file" hidden></label></div>
      <textarea id="ps-paste" rows="3" placeholder="${x("Or paste links here, one per line")}"></textarea>
      <div class="row"><button class="ghost small" id="ps-imp">${x("Import pasted links")}</button> <span class="muted small" id="ps-msg"></span></div>
      <div class="ps-list">${vn().map((f,S)=>`<div class="ps-it"><b></b><span class="mono small"></span><u data-pr="${S}">\u2715</u></div>`).join("")}</div>
      <h3>${x("Volume panel")}</h3>
      <p class="muted small">${x("The look of the panel that appears when you change the volume. It follows the home screen style.")}</p>
      <div class="row">${[["pill","Pill"],["side","Side bar"],["ring","Ring"]].map(([f,S])=>`<button class="chip ${f===k.get("volstyle","pill")?"cur":""}" data-vs="${f}">${x(S)}</button>`).join("")}<button class="ghost small" id="st-volprev">${x("Preview")}</button></div>
      <h3>${x("Accent color")}</h3>
      <div class="row">${hf.map(f=>`<button class="swatch ${f===e?"cur":""}" style="--sw:${f}" data-c="${f}"></button>`).join("")}</div>
      <h3>${x("Wallpaper")}</h3>
      <div class="row"><button class="chip ${i==="aurora"||!gn(i)?"cur":""}" data-w="aurora">${x("Theme default")}</button></div>
      ${[...new Set(xi.map(f=>f[2]))].map(f=>`<div class="wall-cat">${x(f)}</div><div class="wall-grid">${xi.filter(S=>S[2]===f).map(([S,A])=>`<button class="wall-th ${S===i?"cur":""}" data-w="${S}"><span>${x(A)}</span></button>`).join("")}</div>`).join("")}
      <h3>${x("Icon shape")}</h3>
      <div class="row">${[["auto","Theme default"],["circle","Circle"],["squircle","Squircle"],["square","Square"],["leaf","Leaf"],["hex","Hexagon"]].map(([f,S])=>`<button class="chip ${f===k.get("iconShape","auto")?"cur":""}" data-is="${f}">${x(S)}</button>`).join("")}</div>
      <h3>${x("TV hero panel")}</h3>
      <div class="row">${[["gradient","Gradient"],["pitch","Match night pitch"],["arena","Arena (red and white)"],["victory","Victory rays"],["nebula","Nebula"],["city-night","City night"],["mount-dusk","Mountains dusk"]].map(([f,S])=>`<button class="chip ${f===k.get("heroStyle","gradient")?"cur":""}" data-hs="${f}">${x(S)}</button>`).join("")}</div>
      <h3>${x("App")}</h3>
      <p class="muted small">${x("OMNIVERSE works offline: the apps you opened and your language stay available without a connection.")}</p>
      <button class="ghost" id="st-install" ${ff()?"":"disabled"}>${x("Install as an app")}</button>
      <p class="muted small" id="st-install-note">${Dx()}</p>
      <h3>${x("Favorite apps")}</h3>
      <div class="fav-edit">
        ${Object.entries(window.__omni.APPS).map(([f,S])=>`
          <label class="fav-row"><input type="checkbox" data-fav="${f}" ${l.includes(f)?"checked":""}> ${Zt(f,"mini")} ${x(S.nameKey)}</label>
        `).join("")}
      </div>
      <h3>${x("Data")}</h3>
      <p class="muted small">${x("All OMNIVERSE data in this build is stored in this browser only.")}</p>
      <button class="danger" id="st-reset">${x("Erase all local OMNIVERSE data")}</button>
    </div>`,n.querySelector("#st-lang").onclick=()=>{document.getElementById("lang-modal").hidden=!1},n.querySelectorAll("[data-theme]").forEach(f=>f.onclick=()=>{k.set("theme",f.dataset.theme),k.set("accent",""),document.dispatchEvent(new CustomEvent("omni:theme")),t()}),n.querySelectorAll("[data-al]").forEach(f=>f.onclick=()=>{k.set("appsLayout",f.dataset.al),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),t()}),n.querySelectorAll("[data-dp]").forEach(f=>f.onclick=()=>{k.set("dockPos",f.dataset.dp),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),t()}),n.querySelectorAll("[data-vs]").forEach(f=>f.onclick=()=>{k.set("volstyle",f.dataset.vs),t(),Promise.resolve().then(()=>(ta(),qc)).then(S=>S.showVolume(.6))}),n.querySelector("#st-volprev").onclick=()=>Promise.resolve().then(()=>(ta(),qc)).then(f=>f.showVolume(.6)),n.querySelectorAll("[data-dk]").forEach(f=>f.onclick=()=>{k.set("deskMode",f.dataset.dk),document.dispatchEvent(new CustomEvent("omni:ui"))}),n.querySelectorAll("[data-ui]").forEach(f=>f.onclick=()=>{k.set("uiMode",f.dataset.ui),document.dispatchEvent(new CustomEvent("omni:ui"))});let c=n.querySelector("#st-homeapp");c&&(c.onclick=()=>Ud()),n.querySelector("#st-start").onchange=f=>k.set("startApp",f.target.value),n.querySelectorAll(".swatch").forEach(f=>f.onclick=()=>{k.set("accent",f.dataset.c),document.dispatchEvent(new CustomEvent("omni:accent")),t()}),n.querySelectorAll(".wall-th").forEach(f=>{f.style.background=gn(f.dataset.w)});let d=(f,S,A)=>{k.set(f,S),document.dispatchEvent(new CustomEvent(A?"omni:ui":"omni:wallpaper",{detail:{keep:!0}})),t()};n.querySelectorAll("[data-hsc]").forEach(f=>f.onclick=()=>d("homeScroll",f.dataset.hsc,!0)),n.querySelectorAll("[data-pe]").forEach(f=>f.onclick=()=>d("pageEffect",f.dataset.pe,!0)),n.querySelectorAll("[data-pgz]").forEach(f=>f.onclick=()=>d("pgSize",f.dataset.pgz,!0)),n.querySelectorAll("[data-pgc]").forEach(f=>f.onclick=()=>d("pgCols",+f.dataset.pgc,!0)),n.querySelectorAll("[data-pgr]").forEach(f=>f.onclick=()=>d("pgRows",f.dataset.pgr==="auto"?"auto":+f.dataset.pgr,!0)),n.querySelectorAll("[data-pw]").forEach(f=>f.onclick=()=>d("pageWall",f.dataset.pw,!0)),n.querySelectorAll("[data-ps]").forEach(f=>f.onclick=()=>d("pageWallSec",+f.dataset.ps,!0)),n.querySelectorAll(".wall-th[data-ph]").forEach(f=>{let S=Vs(f.dataset.ph);S&&(f.style.background=`url("${S.url}") center/cover`),f.onclick=()=>{Tn=Tn===+f.dataset.ph?null:+f.dataset.ph,t()}});let h=Vs(Tn),p=()=>document.dispatchEvent(new CustomEvent("omni:wallpaper")),m=n.querySelector("#ph-prev"),v=()=>{m&&h&&(m.style.background=Px(h))};v(),n.querySelectorAll("[data-fit]").forEach(f=>f.onclick=async()=>{await Sa(h.id,{fit:f.dataset.fit}),p(),t()}),["zoom","x","y"].forEach(f=>{let S=n.querySelector("#ph-"+f);S&&(S.oninput=()=>{h[f]=+S.value,v(),k.get("wallpaper","")==="my:"+h.id&&p()},S.onchange=()=>Sa(h.id,{[f]:+S.value}))});let y=n.querySelector("#ph-home");y&&(y.onclick=()=>{k.set("wallpaper","my:"+h.id),p(),t()}),n.querySelectorAll("[data-pp]").forEach(f=>f.onclick=()=>{let S=k.get("pageWallMap",{})||{},A=f.dataset.pp;S[A]==="my:"+h.id?delete S[A]:S[A]="my:"+h.id,k.set("pageWallMap",S),k.get("pageWall","same")!=="custom"&&k.set("pageWall","custom"),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),t()});let u=n.querySelector("#ph-del");u&&(u.onclick=async()=>{await ba(h.id),Tn=null,p(),t()}),n.querySelector("#ph-reset").onclick=()=>{k.set("wallpaper","aurora"),k.set("pageWall","same"),k.set("pageWallMap",{}),p(),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),t()};let g=n.querySelector("#ph-clear");g&&(g.onclick=async()=>{await Xd(),Tn=null,p(),t()});let _=n.querySelector("#st-mywall");_&&(_.onchange=async()=>{let f=null;for(let S of[..._.files])try{f=await qd(S)}catch{}f&&(Tn=f.id),t()});let M=f=>{let S=n.querySelector("#ps-msg");S&&(S.textContent=f+" "+x("sites pinned"))};n.querySelectorAll(".ps-it").forEach((f,S)=>{let A=vn()[S];f.querySelector("b").textContent=A.name,f.querySelector("span").textContent=A.url}),n.querySelectorAll("[data-pr]").forEach(f=>f.onclick=()=>{Ir(vn()[+f.dataset.pr].url),t()}),n.querySelector("#ps-add").onclick=()=>{_i(n.querySelector("#ps-url").value)?t():M(0)},n.querySelector("#ps-imp").onclick=()=>{let f=Na(n.querySelector("#ps-paste").value);t(),setTimeout(()=>M(f),0)},n.querySelector("#ps-file").onchange=f=>{let S=f.target.files[0];if(!S)return;let A=new FileReader;A.onload=()=>{let T=Na(String(A.result));t(),setTimeout(()=>M(T),0)},A.readAsText(S)},n.querySelectorAll("[data-is]").forEach(f=>f.onclick=()=>{k.set("iconShape",f.dataset.is),document.dispatchEvent(new CustomEvent("omni:wallpaper")),t()}),n.querySelectorAll("[data-hs]").forEach(f=>f.onclick=()=>{k.set("heroStyle",f.dataset.hs),t()}),n.querySelectorAll(".wallpick, [data-w]").forEach(f=>f.onclick=()=>{k.set("wallpaper",f.dataset.w),document.dispatchEvent(new CustomEvent("omni:wallpaper")),t()}),n.querySelectorAll("[data-fav]").forEach(f=>f.onchange=()=>{let S=[...n.querySelectorAll("[data-fav]:checked")].map(A=>A.dataset.fav);k.set("favApps",S.length?S:["browser"])}),n.querySelector("#st-install").onclick=async()=>{let f=window.__omni.installPrompt;f&&(f.prompt(),await f.userChoice.catch(()=>null),window.__omni.installPrompt=null,t())},n.querySelector("#st-reset").onclick=()=>{confirm(x("Erase every local world, file, identity and setting?"))&&(Object.keys(localStorage).filter(f=>f.startsWith("omni.")).forEach(f=>localStorage.removeItem(f)),location.reload())}};return t(),t}function ff(){return!!window.__omni.installPrompt}function Dx(){return k.get("pwaInstalled",!1)?x("Installed on this device."):ff()?x("Your browser can install OMNIVERSE to the home screen."):x("Install is offered by the browser when it is ready; on most phones: browser menu, then Add to Home screen.")}ee();ne();var Ux="omni-tv";function mf(){return new Promise((n,t)=>{let e=indexedDB.open(Ux,1);e.onupgradeneeded=()=>e.result.createObjectStore("kv"),e.onsuccess=()=>n(e.result),e.onerror=()=>t(e.error)})}async function Ox(n){try{let t=await mf();return await new Promise(e=>{let i=t.transaction("kv").objectStore("kv").get(n);i.onsuccess=()=>e(i.result),i.onerror=()=>e(null)})}catch{return null}}async function pf(n,t){try{let e=await mf();await new Promise(i=>{let s=e.transaction("kv","readwrite");s.objectStore("kv").put(t,n),s.oncomplete=i,s.onerror=i})}catch{}}function kx(n){n=String(n||"").replace(/^\uFEFF/,"");let t=[],e=n.trim();if(e[0]==="["||e[0]==="{")try{let r=JSON.parse(e);return Array.isArray(r)||(r=r.channels||r.items||[]),r.forEach(o=>{let a=o.url||o.stream||o.link;a&&t.push({n:String(o.name||o.title||a),u:String(a),g:String(o.group||o.category||""),l:String(o.logo||o.icon||"")})}),t}catch{}let i=null,s="";for(let r of n.split(/\r?\n/)){let o=r.trim();if(o)if(o.startsWith("#EXTINF")){let a=o.includes(",")?o.slice(o.lastIndexOf(",")+1).trim():"",l=c=>{let d=o.match(new RegExp(c+'="([^"]*)"',"i"));return d?d[1]:""};i={n:a||l("tvg-name")||"",g:l("group-title")||s,l:l("tvg-logo")}}else if(o.startsWith("#EXTGRP:"))s=o.slice(8).trim(),i&&(i.g=i.g||s);else{if(o[0]==="#")continue;if(/^[a-z][a-z0-9+.-]*:\/\//i.test(o))t.push({n:i&&i.n||o.split("/").pop().slice(0,40)||o,u:o,g:i&&i.g||"",l:i&&i.l||""}),i=null;else if(o.includes(",")&&/https?:\/\//i.test(o)){let a=o.indexOf(","),l=o.slice(0,a),c=o.slice(a+1),[d,h]=/^https?:/i.test(l)?[c,l]:[l,c];t.push({n:d.trim(),u:h.trim(),g:"",l:""})}}}return t}var Xc=null;function Fx(){return window.Hls?Promise.resolve(window.Hls):(Xc||(Xc=new Promise((n,t)=>{let e=document.createElement("script");e.src="/hls.min.js",e.onload=()=>n(window.Hls),e.onerror=t,document.head.appendChild(e)})),Xc)}function gf(n){let t=[],e="all",i="",s=150,r=null,o=()=>new Set(k.get("tvfav",[])),a=_=>{let M=o();M.has(_)?M.delete(_):M.add(_),k.set("tvfav",[...M])},l=()=>{let _=new Map;return t.forEach(M=>_.set(M.g||x("Other"),(_.get(M.g||x("Other"))||0)+1)),[..._.entries()]},c=()=>{let _=o(),M=i.trim().toLowerCase();return t.filter(f=>(e==="all"||(e==="fav"?_.has(f.u):(f.g||x("Other"))===e))&&(!M||f.n.toLowerCase().includes(M)))};async function d(_,M){let f=kx(_);if(!f.length){h(x("No channels found in this file."));return}t=f,await pf("channels",f),await pf("name",M||""),k.set("tvname",M||""),e="all",s=150,p()}function h(_){let M=n.querySelector(".tv-msg");M&&(M.textContent=_)}function p(){let _=o(),M=c(),f=l();n.innerHTML=`<div class="iptv">
      <div class="ip-top"><b>${x("OMNI TV")}</b><span class="muted small">${k.get("tvname",""),""}</span>
        <input class="ip-q" placeholder="${x("Search channels")}" autocomplete="off">
        <label class="ghost small ip-imp">${x("Import playlist")}<input type="file" id="ip-file" accept=".m3u,.m3u8,.txt,.json,audio/x-mpegurl,application/vnd.apple.mpegurl" hidden></label>
        <button class="ghost small" id="ip-url">${x("From link")}</button><button class="ghost small" id="ip-paste">${x("Paste text")}</button></div>
      <div class="tv-msg muted small"></div>
      ${t.length?`<div class="ip-body">
        <div class="ip-cats"><button class="ip-cat ${e==="all"?"cur":""}" data-cat="all">${x("All channels")} <i>${t.length}</i></button>
          <button class="ip-cat ${e==="fav"?"cur":""}" data-cat="fav">\u2605 ${x("Favorites")} <i>${_.size}</i></button>
          ${f.map(([S,A])=>`<button class="ip-cat ${e===S?"cur":""}" data-g="${encodeURIComponent(S)}"><span class="ip-gn"></span> <i>${A}</i></button>`).join("")}</div>
        <div class="ip-list">${M.slice(0,s).map((S,A)=>`<button class="ip-ch" data-i="${A}"><span class="ip-no">${t.indexOf(S)+1}</span><img class="ip-logo" alt="" loading="lazy"><b class="ip-n"></b>${_.has(S.u)?'<span class="ip-star">\u2605</span>':""}</button>`).join("")||`<p class="muted pad">${x("No channels here.")}</p>`}
          ${M.length>s?`<button class="ghost ip-more">${x("Show more")} (${M.length-s})</button>`:""}</div></div>`:`<div class="ip-empty"><h2>${x("Add your channels")}</h2>
          <p class="muted">${x("OMNI TV plays your own playlist (M3U, M3U8 or JSON). OMNIVERSE does not provide any channels. Import a file, paste a link, or paste the playlist text.")}</p>
          <div class="ip-bundled"></div></div>`}
    </div>`,n.querySelector(".ip-q").value=i,n.querySelector(".ip-q").oninput=S=>{i=S.target.value,s=150,m()},n.querySelector("#ip-file").onchange=S=>{let A=S.target.files[0];if(!A)return;let T=new FileReader;T.onload=()=>d(T.result,A.name),T.readAsText(A)},n.querySelector("#ip-url").onclick=async()=>{let S=prompt(x("Playlist link (https://...)"));if(S)try{let A=await fetch(S);if(!A.ok)throw 0;d(await A.text(),S)}catch{h(x("Could not load this link (blocked or offline). Import the file instead."))}},n.querySelector("#ip-paste").onclick=()=>{let S=prompt(x("Paste the playlist text"));S&&d(S,x("Pasted playlist"))},v(M,f),t.length||y()}function m(){p();let _=n.querySelector(".ip-q");_.focus(),_.setSelectionRange(_.value.length,_.value.length)}function v(_,M){n.querySelectorAll("[data-cat]").forEach(S=>S.onclick=()=>{e=S.dataset.cat,s=150,p()}),n.querySelectorAll("[data-g]").forEach(S=>{let A=decodeURIComponent(S.dataset.g);S.querySelector(".ip-gn").textContent=A,S.onclick=()=>{e=A,s=150,p()}}),n.querySelectorAll(".ip-ch").forEach(S=>{let A=_[+S.dataset.i];S.querySelector(".ip-n").textContent=A.n;let T=S.querySelector("img");A.l&&/^https?:/i.test(A.l)?(T.src=A.l,T.onerror=()=>T.remove()):T.remove(),S.onclick=()=>u(_,+S.dataset.i)});let f=n.querySelector(".ip-more");f&&(f.onclick=()=>{s+=300,p()})}async function y(){try{let _=await fetch("/playlists/index.json",{cache:"no-store"});if(!_.ok)return;let M=await _.json(),f=n.querySelector(".ip-bundled");if(!f||!Array.isArray(M)||!M.length)return;f.innerHTML=`<h3>${x("Included with this install")}</h3>`+M.map((S,A)=>`<button class="cta" data-b="${A}"></button>`).join(" "),f.querySelectorAll("[data-b]").forEach(S=>{let A=M[+S.dataset.b];S.textContent=A.name||A.file,S.onclick=async()=>{let T=await fetch("/playlists/"+A.file);d(await T.text(),A.name||A.file)}})}catch{}}function u(_,M){g();let f=document.createElement("div");f.className="ip-player",f.innerHTML=`<video playsinline autoplay></video><div class="ip-hud"><div class="ip-info"><b class="ip-pn"></b><span class="ip-pg muted"></span><span class="ip-st muted"></span></div>
      <div class="ip-ctl"><button class="ghost" data-a="prev">\u25B2 ${x("Prev")}</button><button class="ghost" data-a="next">\u25BC ${x("Next")}</button><button class="ghost" data-a="fav">\u2605</button><button class="ghost" data-a="full">\u26F6</button><button class="ghost" data-a="x">\u2715</button></div></div><div class="ip-num" hidden></div>`,n.appendChild(f);let S=f.querySelector("video"),A=f.querySelector(".ip-hud"),T=f.querySelector(".ip-num"),P=null,b="",w=null,R=null,D=M,N=()=>{A.classList.add("on"),clearTimeout(P),P=setTimeout(()=>A.classList.remove("on"),3500)},H=Y=>{f.querySelector(".ip-st").textContent=Y||""},G=async Y=>{D=(Y+_.length)%_.length;let U=_[D];f.querySelector(".ip-pn").textContent=t.indexOf(U)+1+"  "+U.n,f.querySelector(".ip-pg").textContent=U.g||"",k.set("tvlast",U.u),H(x("Loading...")),N(),R&&(R.destroy(),R=null);let j=/\.m3u8(\?|$)/i.test(U.u);try{if(j&&!S.canPlayType("application/vnd.apple.mpegurl")){let nt=await Fx();nt&&nt.isSupported()?(R=new nt({lowLatencyMode:!0}),R.on(nt.Events.ERROR,(ht,Z)=>{Z.fatal&&H(x("Stream failed. Press next."))}),R.loadSource(U.u),R.attachMedia(S)):S.src=U.u}else S.src=U.u;await S.play()}catch{H(x("Cannot play this stream."))}};S.onplaying=()=>H(""),S.onwaiting=()=>H(x("Buffering...")),S.onerror=()=>H(x("Stream failed. Press next.")),f.onclick=Y=>{let U=Y.target.closest("[data-a]");if(!U){A.classList.contains("on")?A.classList.remove("on"):N();return}let j=U.dataset.a;N(),j==="next"?G(D+1):j==="prev"?G(D-1):j==="x"?g():j==="fav"?a(_[D].u):j==="full"&&(f.requestFullscreen?f.requestFullscreen():S.webkitEnterFullscreen&&S.webkitEnterFullscreen())};let V=Y=>{if(!f.isConnected)return document.removeEventListener("keydown",V,!0);let U=Y.key,j=!0;if(U==="ArrowUp"||U==="ChannelUp"||U==="PageUp")G(D+1);else if(U==="ArrowDown"||U==="ChannelDown"||U==="PageDown")G(D-1);else if(U==="Enter"||U===" ")A.classList.contains("on")?document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.a?document.activeElement.click():A.classList.remove("on"):N();else if(U==="ArrowLeft"||U==="ArrowRight"){N();let nt=[...f.querySelectorAll("[data-a]")],ht=nt.indexOf(document.activeElement),Z=ht<0?0:(ht+(U==="ArrowRight"?1:-1)+nt.length)%nt.length;nt[Z].focus()}else U==="Escape"||U==="Backspace"||U==="BrowserBack"||U==="GoBack"?g():U==="f"||U==="F"?(a(_[D].u),N()):/^\d$/.test(U)?(b+=U,T.hidden=!1,T.textContent=b,clearTimeout(w),w=setTimeout(()=>{let nt=+b-1;b="",T.hidden=!0;let ht=_.findIndex(Z=>t.indexOf(Z)===nt);ht>=0&&G(ht)},1400)):j=!1;j&&(Y.preventDefault(),Y.stopImmediatePropagation())};document.addEventListener("keydown",V,!0),r={el:f,v:S,close(){document.removeEventListener("keydown",V,!0),R&&R.destroy();try{S.pause(),S.removeAttribute("src"),S.load()}catch{}f.remove(),document.fullscreenElement&&document.exitFullscreen().catch(()=>{})}},G(M)}function g(){r&&(r.close(),r=null,p())}return(async()=>{let _=await Ox("channels");Array.isArray(_)&&_.length&&(t=_),p()})(),p}ee();ne();ee();ne();function Bx(n){let t=()=>{n.innerHTML=`
    <div class="pad calc">
      <div class="calc-display" id="calc-out">0</div>
      <div class="calc-grid">
        ${["C","(",")","\xF7","7","8","9","\xD7","4","5","6","\u2212","1","2","3","+","0",".","\u232B","="].map(o=>`<button class="calc-key" data-k="${o}">${o}</button>`).join("")}
      </div>
    </div>`;let e=n.querySelector("#calc-out"),i="",s=()=>{e.textContent=i||"0"},r=o=>{let a=o.match(/(\d+\.?\d*)|[+\-*/()]/g);if(!a)throw 0;let l=0,c=()=>a[l],d=()=>{let v=h();for(;c()==="*"||c()==="/";){let y=a[l++],u=h();v=y==="*"?v*u:v/u}return v},h=()=>{if(c()==="("){l++;let y=p();return c()===")"&&l++,y}if(c()==="-")return l++,-h();let v=a[l++];if(v===void 0||isNaN(+v))throw 0;return+v},p=()=>{let v=d();for(;c()==="+"||c()==="-";){let y=a[l++],u=d();v=y==="+"?v+u:v-u}return v},m=p();if(l!==a.length||!isFinite(m))throw 0;return Math.round(m*1e10)/1e10};n.querySelectorAll(".calc-key").forEach(o=>o.onclick=()=>{let a=o.dataset.k;if(a==="C")i="";else if(a==="\u232B")i=i.slice(0,-1);else if(a==="=")try{i=String(r(i.replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-")))}catch{i="",e.textContent=x("Error");return}else i+=a;s()})};return t(),t}function zx(n){let t=()=>{let e=k.get("notes",[]);n.innerHTML=`
    <div class="pad notes">
      <div class="row"><input id="note-new" maxlength="200" placeholder="${x("Write a note...")}"><button class="cta small" id="note-add">${x("Add")}</button></div>
      <div class="note-list">
        ${e.map((i,s)=>`<div class="note-item"><p>${i.text}</p><span class="np-time">${new Date(i.time).toLocaleDateString()}</span><button class="ghost small" data-del="${s}">${x("Delete")}</button></div>`).join("")||`<p class="muted">${x("No notes yet.")}</p>`}
      </div>
      <p class="muted small">${x("Notes are saved on this device only.")}</p>
    </div>`,n.querySelector("#note-add").onclick=()=>{let i=n.querySelector("#note-new").value.trim();if(!i)return;let s=k.get("notes",[]);s.unshift({text:i.replace(/</g,"&lt;"),time:Date.now()}),k.set("notes",s.slice(0,100)),t()},n.querySelectorAll("[data-del]").forEach(i=>i.onclick=()=>{let s=k.get("notes",[]);s.splice(+i.dataset.del,1),k.set("notes",s),t()})};return t(),t}var vf=[{nameKey:"Cairo",tz:"Africa/Cairo"},{nameKey:"London",tz:"Europe/London"},{nameKey:"New York",tz:"America/New_York"},{nameKey:"Dubai",tz:"Asia/Dubai"},{nameKey:"Tokyo",tz:"Asia/Tokyo"}];function Hx(n){let t=0,e=()=>{n.innerHTML=`
    <div class="pad">
      <div class="clock-list">
        ${vf.map((s,r)=>`<div class="clock-row"><b>${x(s.nameKey)}</b><span class="clock-time" data-i="${r}">--:--</span></div>`).join("")}
      </div>
    </div>`;let i=()=>{n.querySelectorAll(".clock-time").forEach(s=>{let r=vf[+s.dataset.i];try{s.textContent=new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",timeZone:r.tz})}catch{s.textContent="--:--"}})};i(),clearInterval(t),t=setInterval(i,1e4)};return e(),e}var ea={calc:{icon:"\u{1F9EE}",nameKey:"Calculator",descKey:"A safe on-device calculator.",render:Bx},notes:{icon:"\u{1F4DD}",nameKey:"Notes",descKey:"Quick notes saved on this device.",render:zx},clock:{icon:"\u{1F550}",nameKey:"World Clock",descKey:"Time in five cities, live.",render:Hx}};function yf(n){let t=()=>{let e=k.get("installedApplets",[]);n.innerHTML=`
    <div class="pad">
      <h2>\u{1F3EA} ${x("OMNI STORE")}</h2>
      <p class="muted">${x("Install built-in apps onto your OMNI HOME. Free; everything runs on this device.")}</p>
      <div class="banner demo-banner">\u{1F9EA} ${x("Early catalog: apps are built-in modules. Third-party developer publishing and paid apps arrive with OMNI ECOSYSTEM milestones.")}</div>
      <div class="store-list">
        ${Object.entries(ea).map(([i,s])=>`
          <div class="store-item">
            <span class="store-icon">${Zt(i)}</span>
            <div class="store-meta"><b>${x(s.nameKey)}</b><p>${x(s.descKey)}</p>
              <span class="badge net">${x("FREE")}</span></div>
            ${e.includes(i)?`<div class="store-actions"><button class="cta small" data-open="${i}">${x("Open")}</button>
                 <button class="ghost small" data-un="${i}">${x("Remove")}</button></div>`:`<div class="store-actions"><button class="cta small" data-in="${i}">${x("Install")}</button></div>`}
          </div>`).join("")}
      </div>
    </div>`,n.querySelectorAll("[data-in]").forEach(i=>i.onclick=()=>{let s=i.dataset.in,r=k.get("installedApplets",[]);r.includes(s)||r.push(s),k.set("installedApplets",r);let o=k.get("favApps",["browser","world","files","creator","market","identity","store"]);o.includes(s)||o.push(s),k.set("favApps",o),t()}),n.querySelectorAll("[data-un]").forEach(i=>i.onclick=()=>{let s=i.dataset.un;k.set("installedApplets",(k.get("installedApplets",[])||[]).filter(r=>r!==s)),k.set("favApps",(k.get("favApps",[])||[]).filter(r=>r!==s)),t()}),n.querySelectorAll("[data-open]").forEach(i=>i.onclick=()=>Ft(i.dataset.open))};return t(),t}ee();ne();var Vx=[{nameKey:"Foundation",descKey:"Identity, accounts, database, permissions, digital addresses, search, main interface.",state:"building"},{nameKey:"OMNI OS",descKey:"Desktop, windows, browser, files, apps, notifications, settings, sync.",state:"building"},{nameKey:"OMNI WORLD",descKey:"2D maps, the 3D world, navigation, places, portals.",state:"building"},{nameKey:"OMNI CREATOR",descKey:"Create and manage spaces, stores, apps and worlds.",state:"building"},{nameKey:"OMNI NETWORK",descKey:"Shared omni:// directory live; external integration and developer interfaces planned.",state:"building"},{nameKey:"OMNI ECOSYSTEM",descKey:"Market, communities, education, work, subscription plans, developer system.",state:"planned"},{nameKey:"AETHON GLOBAL",descKey:"Performance, geographic expansion, many languages, enterprise support, a standalone OS release when the platform matures.",state:"planned"}];function xf(n,t={}){let e=()=>{n.innerHTML=`
    <div class="pad about">
      <h1>\u25EE AETHON <b>OMNIVERSE</b></h1>
      <p class="tagline">${x("The Next Digital Civilization.")}</p>
      <p>${x("OMNIVERSE is an integrated digital environment: one identity, one address space (omni://), and six connected systems \u2014 OMNI OS, WORLD, NETWORK, IDENTITY, CREATOR and MARKET.")}</p>
      <div class="banner demo-banner">\u{1F9EA} ${x("This is an early web build (PWA). It runs on your device; spaces you publish also sync to the early OMNI NETWORK directory. No payments. Anything marked DEMO or LOCAL is not a live network service.")}</div>
      <h2>${x("All apps")}</h2>
      <div class="app-grid small">
        ${Object.entries(na).filter(([i,s])=>i!=="home"&&!(s.applet&&!(k.get("installedApplets",[])||[]).includes(i))).map(([i,s])=>`
          <button class="app-icon" data-app="${i}">${Zt(i)}<span class="ai-name">${x(s.nameKey)}</span></button>`).join("")}
      </div>
      <h2>${x("Roadmap")}</h2>
      <div class="phases">
        ${Vx.map(i=>`<div class="phase ${i.state}">
          <span class="ph-dot"></span>
          <div><b>${x(i.nameKey)}</b><p>${x(i.descKey)}</p></div>
          <span class="badge ${i.state==="building"?"local":"plan"}">${x(i.state==="building"?"In progress":"Planned")}</span>
        </div>`).join("")}
      </div>
      <h2>${x("Open to everyone")}</h2>
      <p>${x("Anyone will be able to create a world or a service under clear content and safety policies, with reporting and review. Freemium: the basic experience stays free; professional tools are paid later, never basic access.")}</p>
      <p class="muted small">A PRODUCT OF AETHON TECHNOLOGY GROUP</p>
    </div>`,n.querySelectorAll("[data-app]").forEach(i=>i.onclick=()=>Ft(i.dataset.app))};return e(),e}Fs();ee();function _f(){let n=document.getElementById("lang-modal");n.addEventListener("click",async t=>{if(t.target===n||t.target.closest(".lm-close")){n.hidden=!0;return}let e=t.target.closest("[data-lang]");e&&(n.hidden=!0,await ha(e.dataset.lang)||qn({icon:"\u{1F310}",titleKey:"Language unavailable",bodyKey:"This language file could not be loaded. Staying on English."}))}),document.addEventListener("omni:lang",()=>{n.hidden||Mf(n)})}async function Mf(n){let e=["en","ar",...((await od()).languages||[]).filter(s=>s!=="en"&&s!=="ar")],i=document.documentElement.lang||"en";n.innerHTML=`<div class="lm-card">
    <div class="lm-head"><span>${x("Language")}</span><button class="lm-close">\u2715</button></div>
    <div class="lm-note">${x("English and Arabic are hand-written. The other languages are machine translated and may contain errors.")}</div>
    <div class="lm-grid">${e.map(s=>`
      <button data-lang="${s}" class="lm-item ${s===i?"cur":""}">
        <span class="lm-native">${ad(s)}</span>
        <span class="lm-code">${s}${ca.includes(s)?" \xB7 RTL":""}</span>
      </button>`).join("")}</div>
  </div>`}var wf=new MutationObserver(()=>{let n=document.getElementById("lang-modal");n&&!n.hidden&&!n.querySelector(".lm-card")&&Mf(n)});document.addEventListener("DOMContentLoaded",()=>{let n=document.getElementById("lang-modal");n&&wf.observe(n,{attributes:!0,attributeFilter:["hidden"]})});if(document.readyState!=="loading"){let n=document.getElementById("lang-modal");n&&wf.observe(n,{attributes:!0,attributeFilter:["hidden"]})}Fs();ta();ee();ne();var Yc=()=>window.__omni.APPS,Hi=()=>Object.keys(Yc()).filter(n=>n!=="home"&&n!=="about"&&n!=="search"),hr=n=>x(Yc()[n].nameKey),fr=(n,t="dk-app")=>{let e=document.createElement("button");return e.className=t,e.title=hr(n),e.innerHTML=Zt(n,"dock")+`<span>${hr(n)}</span>`,e.onclick=()=>Ft(n),e},ur=()=>ve().find(n=>n.el.classList.contains("focus"))||null;var pi={},fi=null,Sf=null,Vt=null,Ef={active:()=>!!document.body.dataset.desk&&!!Vt,host:()=>Vt&&Vt.host()||document.getElementById("screen"),onOpen:n=>Vt&&Vt.onOpen&&Vt.onOpen(n),sync:()=>Vt&&Vt.sync&&Vt.sync(),onMax:n=>Vt&&Vt.onMax&&Vt.onMax(n),get noDrag(){return!!(Vt&&Vt.noDrag)},scale:()=>Vt&&Vt.scale?Vt.scale():1,onMoved:()=>Vt&&Vt.onMoved&&Vt.onMoved()};Object.defineProperty(Ef,"scale",{value:()=>Vt&&Vt.scale?Vt.scale():null});function bf(){let n=document.body.dataset.desk;fi&&(fi.remove(),fi=null),Vt=null,Sf=null,!(!n||!pi[n])&&(Sf=n,eh(),fi=document.createElement("div"),fi.id="deskroot",fi.className="desk-"+n,document.getElementById("root").appendChild(fi),Vt=pi[n](fi),Vt.sync&&Vt.sync())}function Af(){window.__omniDesk=Ef,bf(),document.addEventListener("omni:ui",()=>setTimeout(bf,0)),document.getElementById("tb-home").addEventListener("click",n=>{if(!Vt)return;n.stopImmediatePropagation(),n.preventDefault();let t=ve(),e=t.some(i=>!i.el.classList.contains("min"));t.forEach(i=>i.el.classList.toggle("min",e)),!e&&t[0]?Fe(t[t.length-1].id):Vt.sync&&Vt.sync()},!0),window.addEventListener("keydown",n=>{Vt&&Vt.key&&Vt.key(n)&&(n.preventDefault(),n.stopImmediatePropagation())},!0)}function Tf(){return new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}function Kc(n){try{let t=JSON.parse(localStorage.getItem(n)||"null");return t&&t.v}catch{return null}}function Cf(){let n=Kc("omni.tvpray."+new Date().toISOString().slice(0,10));if(!n)return"\u2026";let t=new Date;for(let e of["Fajr","Dhuhr","Asr","Maghrib","Isha"]){let[i,s]=n[e].split(":"),r=new Date;if(r.setHours(+i,+s,0,0),r>t)return x(e)+" "+n[e]}return x("Fajr")+" "+n.Fajr}function $x(n,t){n.innerHTML="",ve().forEach(e=>{let i=document.createElement("button");i.className="dk-chip"+(e.el.classList.contains("focus")&&!e.el.classList.contains("min")?" on":"")+(e.el.classList.contains("min")?" min":""),i.innerHTML=Zt(e.appId,"mini")+`<span>${x(e.titleKey)}</span>`,i.onclick=()=>{e.el.classList.contains("focus")&&!e.el.classList.contains("min")?(e.el.classList.add("min"),Vt.sync()):Fe(e.id)},n.appendChild(i)})}pi.orbit=n=>{n.innerHTML=`<div class="ob-shell"><div class="ob-layer"></div><div class="ob-tray"></div><div class="ob-ring" hidden></div><button class="ob-orb" aria-label="Apps"><i></i></button><div class="ob-mini g"></div><div class="ob-hint muted small">${x("Drag the background to pan. Ctrl + wheel zooms. Hold the orb and flick toward an app.")}</div></div>`;let t=n.querySelector(".ob-shell"),e=n.querySelector(".ob-layer"),i=n.querySelector(".ob-ring"),s=n.querySelector(".ob-orb"),r=n.querySelector(".ob-mini"),o=n.querySelector(".ob-tray"),a=0,l=0,c=1,d=null,h=()=>t.clientWidth,p=()=>t.clientHeight,m=T=>{e.style.transition=T?"transform .45s cubic-bezier(.2,.9,.25,1)":"none",e.style.transform=`translate(${a}px,${l}px) scale(${c})`,t.style.backgroundPosition=`${a}px ${l}px`,t.style.backgroundSize=`${40*c}px ${40*c}px`,g()},v=T=>({x:T.el.offsetLeft,y:T.el.offsetTop,w:T.el.offsetWidth,h:T.el.offsetHeight}),y=T=>{let P=v(T);a=h()/2-(P.x+P.w/2)*c,l=p()/2-(P.y+P.h/2)*c,m(!0)},u=T=>{let P=v(T);c=Math.min(1.5,Math.max(.35,Math.min(h()/(P.w+80),p()/(P.h+120)))),y(T)};function g(){let T=ve(),P=-a/c,b=-l/c,w=P+h()/c,R=b+p()/c,D=P,N=b,H=w,G=R;T.forEach(j=>{let nt=v(j);D=Math.min(D,nt.x),N=Math.min(N,nt.y),H=Math.max(H,nt.x+nt.w),G=Math.max(G,nt.y+nt.h)});let V=190,Y=116,U=Math.min(V/(H-D),Y/(G-N));r.innerHTML=T.map(j=>{let nt=v(j);return`<i style="left:${(nt.x-D)*U}px;top:${(nt.y-N)*U}px;width:${nt.w*U}px;height:${nt.h*U}px" class="${j.el.classList.contains("focus")?"f":""}"></i>`}).join("")+`<i class="vp" style="left:${(P-D)*U}px;top:${(b-N)*U}px;width:${(w-P)*U}px;height:${(R-b)*U}px"></i>`,r._m={x0:D,y0:N,k:U}}r.onpointerdown=T=>{let P=r._m;if(!P)return;let b=r.getBoundingClientRect(),w=N=>{let H=(N.clientX-b.left)/P.k+P.x0,G=(N.clientY-b.top)/P.k+P.y0;a=h()/2-H*c,l=p()/2-G*c,m(!1)};w(T);let R=N=>w(N),D=()=>{removeEventListener("pointermove",R),removeEventListener("pointerup",D)};addEventListener("pointermove",R),addEventListener("pointerup",D)},t.addEventListener("pointerdown",T=>{if(T.target!==t&&T.target!==e)return;let P=T.clientX-a,b=T.clientY-l;i.hidden=!0;let w=D=>{a=D.clientX-P,l=D.clientY-b,m(!1)},R=()=>{removeEventListener("pointermove",w),removeEventListener("pointerup",R)};addEventListener("pointermove",w),addEventListener("pointerup",R)}),t.addEventListener("wheel",T=>{if(!T.target.closest(".window .w-body")){if(T.preventDefault(),T.ctrlKey){let P=Math.min(1.6,Math.max(.3,c*(T.deltaY<0?1.1:.9))),b=(T.clientX-a)/c,w=(T.clientY-48-l)/c;c=P,a=T.clientX-b*c,l=T.clientY-48-w*c}else a-=T.deltaX,l-=T.deltaY;m(!1)}},{passive:!1});let _=Hi().slice(0,14);(()=>{i.innerHTML="",_.forEach((T,P)=>{let b=(200+140*P/(_.length-1))*Math.PI/180,w=Math.min(220,120+_.length*8),R=fr(T,"ob-app");R.style.left=`calc(50% + ${(w*Math.cos(b)).toFixed(0)}px)`,R.style.bottom=`${(-w*Math.sin(b)+12).toFixed(0)}px`,R.style.transitionDelay=P*18+"ms",R.dataset.id=T,R.onclick=()=>{Ft(T),i.hidden=!0},i.appendChild(R)})})();let f=!1,S=!1;s.onpointerdown=T=>{S=!1,f=i.hidden,i.hidden=!1,requestAnimationFrame(()=>i.classList.add("on"));let P=T.clientX,b=T.clientY,w=D=>{if(Math.hypot(D.clientX-P,D.clientY-b)>10&&(S=!0),S){let N=document.elementFromPoint(D.clientX,D.clientY);i.querySelectorAll(".ob-app").forEach(H=>H.classList.toggle("hot",H===(N&&N.closest(".ob-app"))))}},R=D=>{if(removeEventListener("pointermove",w),removeEventListener("pointerup",R),S){let N=document.elementFromPoint(D.clientX,D.clientY),H=N&&N.closest(".ob-app");H&&Ft(H.dataset.id),i.hidden=!0,i.classList.remove("on")}else f||(i.hidden=!0,i.classList.remove("on"))};addEventListener("pointermove",w),addEventListener("pointerup",R)};let A={host:()=>e,noDrag:!1,scale:()=>c,onMoved:g,onOpen(T){let P=ve().length-1,b=(h()/2-a)/c,w=(p()/2-l)/c;T.el.style.left=b-380+P%4*46-60+"px",T.el.style.top=w-260+P%4*36-30+"px"},onMax(T){u(T)},sync(){$x(o);let T=ur();if(T&&T!==d){d=T;let P=v(T),b=P.x*c+a,w=P.y*c+l;(b<0||w<0||b+P.w*c>h()||w+P.h*c>p())&&y(T)}g()},key(T){return T.ctrlKey&&T.key.toLowerCase()==="k"||T.key===" "&&T.altKey?(i.hidden=!i.hidden,i.classList.toggle("on",!i.hidden),!0):T.key==="Escape"&&!i.hidden?(i.hidden=!0,!0):!1}};return m(!1),A};pi.lanes=n=>{let t=["WORK","WORLD","MEDIA"],e={browser:0,files:0,market:0,store:0,settings:0,world:1,creator:1,identity:1,tv:2,notes:2,clock:2,calc:2};n.innerHTML=`<div class="ln-shell"><div class="ln-bar g"><span>\u2318</span><input class="ln-q" placeholder="${x("Search apps, windows, worlds, or type an omni:// address")}" autocomplete="off"><kbd>Ctrl+K</kbd></div><div class="ln-res g" hidden></div><div class="ln-lanes">${t.map((h,p)=>`<section class="ln-lane empty" data-l="${p}"><div class="ln-h"><b>${x(h)}</b><span class="ln-chips"></span><span class="ln-sug"></span></div><div class="ln-row"></div></section>`).join("")}</div></div>`;let i=[...n.querySelectorAll(".ln-lane")],s=n.querySelector(".ln-q"),r=n.querySelector(".ln-res"),o=h=>k.get("laneOf",{})[h]??e[h]??0,a=["browser world files","world creator identity","tv notes clock"];i.forEach((h,p)=>{let m=h.querySelector(".ln-sug");a[p].split(" ").filter(v=>Yc()[v]).forEach(v=>{let y=document.createElement("button");y.className="dk-chip",y.innerHTML=Zt(v,"mini")+`<span>${hr(v)}</span>`,y.onclick=()=>{let u=k.get("laneOf",{});u[v]=p,k.set("laneOf",u),Ft(v)},m.appendChild(y)})});let l=(h,p,m)=>{let v=h.el.parentElement,y=i.findIndex(u=>u.contains(h.el));if(m){let u=Math.min(i.length-1,Math.max(0,y+m));i[u].querySelector(".ln-row").appendChild(h.el);let g=k.get("laneOf",{});g[h.appId]=u,k.set("laneOf",g)}else{let u=p<0?h.el.previousElementSibling:h.el.nextElementSibling;u&&(p<0?v.insertBefore(h.el,u):v.insertBefore(u,h.el))}d.sync(),h.el.scrollIntoView({inline:"nearest",block:"nearest",behavior:"smooth"})},c=()=>{let h=s.value.trim().toLowerCase();if(!h){r.hidden=!0;return}let p=[];ve().filter(m=>x(m.titleKey).toLowerCase().includes(h)).forEach(m=>p.push({k:x("Switch to"),n:x(m.titleKey),f:()=>Fe(m.id)})),Hi().filter(m=>hr(m).toLowerCase().includes(h)).forEach(m=>p.push({k:x("Open"),n:hr(m),f:()=>Ft(m)})),Qe(h).filter(m=>m.type!=="app").slice(0,6).forEach(m=>p.push({k:x("Go"),n:m.title,f:()=>m.address&&window.__omni.openAddress(m.address)})),h.startsWith("omni://")&&p.unshift({k:x("Go"),n:h,f:()=>window.__omni.openAddress(h)}),r.hidden=!p.length,r.innerHTML=p.slice(0,9).map((m,v)=>`<button data-i="${v}"><em>${m.k}</em><span></span></button>`).join(""),r.querySelectorAll("button").forEach((m,v)=>{m.querySelector("span").textContent=p[v].n,m.onclick=()=>{p[v].f(),s.value="",r.hidden=!0}}),r._items=p};s.oninput=c,s.onkeydown=h=>{h.key==="Enter"&&r._items&&r._items[0]&&(r._items[0].f(),s.value="",r.hidden=!0),h.key==="Escape"&&(s.value="",r.hidden=!0,s.blur())};let d={host:()=>i[0].querySelector(".ln-row"),noDrag:!0,onOpen(h){let p=o(h.appId);i[p].querySelector(".ln-row").appendChild(h.el);let m=h.el.querySelector(".w-actions");m.insertAdjacentHTML("afterbegin",'<button class="ln-mv" data-m="l" title="\u2190">\u25C0</button><button class="ln-mv" data-m="r" title="\u2192">\u25B6</button><button class="ln-mv" data-m="u" title="\u2191">\u25B2</button><button class="ln-mv" data-m="d" title="\u2193">\u25BC</button>'),m.querySelectorAll(".ln-mv").forEach(v=>v.onclick=y=>{y.stopPropagation();let u=v.dataset.m;l(h,u==="l"?-1:u==="r"?1:0,u==="u"?-1:u==="d"?1:0)})},onMax(h){h.el.classList.toggle("wide"),h.el.scrollIntoView({inline:"nearest",behavior:"smooth"})},sync(){i.forEach(p=>{let m=[...p.querySelectorAll(".window")];p.classList.toggle("empty",m.filter(y=>!y.classList.contains("min")).length===0);let v=p.querySelector(".ln-chips");v.innerHTML="",m.filter(y=>y.classList.contains("min")).forEach(y=>{let u=ve().find(_=>_.el===y);if(!u)return;let g=document.createElement("button");g.className="dk-chip min",g.innerHTML=Zt(u.appId,"mini")+`<span>${x(u.titleKey)}</span>`,g.onclick=()=>Fe(u.id),v.appendChild(g)}),p.classList.toggle("on",m.some(y=>y.classList.contains("focus")&&!y.classList.contains("min")))});let h=ur();h&&!h.el.classList.contains("min")&&h.el.scrollIntoView({inline:"nearest",block:"nearest",behavior:"smooth"})},key(h){if(h.ctrlKey&&h.key.toLowerCase()==="k")return s.focus(),s.select(),!0;if(h.altKey&&h.shiftKey&&h.key.startsWith("Arrow")){let p=ur();if(p){let m=h.key;return l(p,m==="ArrowLeft"?-1:m==="ArrowRight"?1:0,m==="ArrowUp"?-1:m==="ArrowDown"?1:0),!0}}return!1}};return d};pi.deck=n=>{n.innerHTML=`<div class="dc-shell"><div class="dc-ribbon"><div class="g wd"><span>${x("Time")}</span><b class="dc-t"></b></div><div class="g wd"><span>${x("Next prayer")}</span><b class="dc-p"></b></div><div class="g wd"><span>${x("Weather")}</span><b class="dc-w"></b></div><div class="g wd dc-ctx"><span>${x("Front card")}</span><b class="dc-c"></b></div></div><div class="dc-main"></div><div class="dc-hand"></div></div>`;let t=n.querySelector(".dc-main"),e=n.querySelector(".dc-hand"),i=new Set,s=[],r=()=>{n.querySelector(".dc-t").textContent=Tf(),n.querySelector(".dc-p").textContent=Cf();let c=Kc("omni.tvwx");n.querySelector(".dc-w").textContent=c?c.c+"\xB0C":"\u2026"};r();let o=setInterval(()=>{if(!n.isConnected)return clearInterval(o);r()},2e4),a=()=>{let c=t.querySelector(".dc-empty");return c||(c=document.createElement("div"),c.className="dc-empty g",c.innerHTML=`<h2>${x("Pick an app to deal your first card")}</h2><div class="dc-grid"></div>`,Hi().forEach(d=>c.querySelector(".dc-grid").appendChild(fr(d))),t.appendChild(c)),c},l={host:()=>t,noDrag:!0,onOpen(c){let d=c.el.querySelector(".w-actions");d.insertAdjacentHTML("afterbegin",`<button class="dc-pin" title="${x("Pin side by side")}">\u21C5</button>`),d.querySelector(".dc-pin").onclick=h=>{h.stopPropagation(),l.onMax(c)}},onMax(c){i.has(c.id)?i.delete(c.id):i.add(c.id),l.sync()},sync(){let c=ve(),d=ur(),h=d&&!d.el.classList.contains("min")?d:null;if(h){let u=s.indexOf(h.id);u>=0&&s.splice(u,1),s.push(h.id)}let p=new Set;c.forEach(u=>{!u.el.classList.contains("min")&&(i.has(u.id)||u===h)&&p.add(u.id)}),c.forEach(u=>{u.el.classList.toggle("deck-off",!p.has(u.id)),u.el.classList.toggle("deck-front",u===h)}),t.classList.toggle("has",p.size>0);let m=t.querySelector(".dc-empty");p.size?m&&(m.hidden=!0):a().hidden=!1;let v=c.filter(u=>!p.has(u.id)).sort((u,g)=>s.indexOf(g.id)-s.indexOf(u.id));e.innerHTML="";let y=v.length;v.forEach((u,g)=>{let _=document.createElement("button");_.className="g dc-card";let M=g-(y-1)/2;_.style.cssText=`left:calc(50% + ${M*112-80}px);transform:rotate(${M*5}deg) translateY(${Math.abs(M)*7}px);z-index:${10-Math.abs(Math.round(M))}`,_.innerHTML=`${Zt(u.appId,"mini")}<b>${x(u.titleKey)}</b><i></i><i></i><i style="width:60%"></i><u class="dc-x" title="${x("Close")}">\u2715</u>`;let f=0;_.onpointerdown=S=>{f=S.clientY},_.onpointerup=S=>{if(S.target.closest(".dc-x")){Gn(u.id);return}f-S.clientY>50?(i.add(u.id),u.el.classList.remove("min"),Fe(u.id)):Fe(u.id)},e.appendChild(_)}),n.querySelector(".dc-c").textContent=h?x(h.titleKey)+(p.size>1?` + ${p.size-1}`:""):"\u2014"},key(c){if(c.altKey&&(c.key==="ArrowLeft"||c.key==="ArrowRight")){let d=ve();if(d.length<2)return!0;let h=ur(),p=d.indexOf(h);return Fe(d[(p+(c.key==="ArrowRight"?1:-1)+d.length)%d.length].id),!0}return!1}};return l};pi.mosaic=n=>{n.innerHTML=`<div class="ms-shell"><nav class="ms-dock g"></nav><div class="ms-grid"></div><div class="ms-empty g"><h2>${x("Windows tile themselves")}</h2><p class="muted">${x("Open apps from the left dock. They share the screen automatically. Double-click a title to make it the main tile.")}</p></div></div>`;let t=n.querySelector(".ms-dock"),e=n.querySelector(".ms-grid"),i=n.querySelector(".ms-empty");return Hi().forEach(s=>{let r=fr(s,"ms-ico");r.innerHTML=Zt(s,"dock"),t.appendChild(r)}),{host:()=>e,noDrag:!0,onMax(s){e.insertBefore(s.el,e.firstChild),this.sync()},sync(){let s=[...e.children].filter(a=>!a.classList.contains("min")),r=s.length;i.hidden=r>0,e.dataset.n=Math.min(r,6);let o=Math.ceil(Math.sqrt(r));e.style.gridTemplateColumns=r===3?"1.35fr 1fr":r>3?`repeat(${o}, 1fr)`:r===2?"1fr 1fr":"1fr",e.style.gridTemplateRows=r===3?"1fr 1fr":r>3?`repeat(${Math.ceil(r/o)}, 1fr)`:"1fr",s.forEach((a,l)=>{a.style.gridRow=r===3&&l===0?"1 / span 2":""}),t.querySelectorAll(".ms-ico").forEach((a,l)=>{let c=Hi()[l];a.classList.toggle("run",ve().some(d=>d.appId===c))})}}};pi.carousel=n=>{n.innerHTML=`<div class="cr-shell"><div class="cr-stage"></div><div class="cr-empty g"><h2>${x("Flip through your windows")}</h2><p class="muted">${x("Open an app from the bar below. Use Alt + Left and Right, or tap a side window, to flip.")}</p></div><div class="cr-bar g"></div></div>`;let t=n.querySelector(".cr-stage"),e=n.querySelector(".cr-bar"),i=n.querySelector(".cr-empty");return Hi().forEach(s=>{let r=fr(s,"cr-app");r.innerHTML=Zt(s,"dock"),e.appendChild(r)}),t.addEventListener("click",s=>{let r=s.target.closest(".window");if(r&&!r.classList.contains("focus")){s.stopPropagation(),s.preventDefault();let o=ve().find(a=>a.el===r);o&&Fe(o.id)}},!0),{host:()=>t,noDrag:!0,onMax(){},sync(){let s=ve().filter(o=>!o.el.classList.contains("min"));i.hidden=s.length>0;let r=Math.max(0,s.findIndex(o=>o.el.classList.contains("focus")));s.forEach((o,a)=>{let l=a-r,c=o.el;c.style.transform=`translateX(${l*62}%) translateZ(${-Math.abs(l)*120}px) rotateY(${-Math.sign(l)*30}deg)`,c.style.opacity=Math.abs(l)>2?0:1-Math.abs(l)*.25,c.style.zIndex=50-Math.abs(l),c.style.pointerEvents=Math.abs(l)>2?"none":"",c.classList.toggle("cr-side",l!==0)})},key(s){if(s.altKey&&(s.key==="ArrowLeft"||s.key==="ArrowRight")){let r=ve().filter(a=>!a.el.classList.contains("min"));if(r.length<2)return!0;let o=r.findIndex(a=>a.el.classList.contains("focus"));return Fe(r[(o+(s.key==="ArrowRight"?1:-1)+r.length)%r.length].id),!0}return!1}}};pi.panels=n=>{n.innerHTML=`<div class="pn-shell"><div class="pn-board"><div class="g pn-w"><span>${x("Time")}</span><b class="pn-t"></b></div><div class="g pn-w"><span>${x("Next prayer")}</span><b class="pn-p"></b></div><div class="g pn-w"><span>${x("Weather")}</span><b class="pn-wx"></b></div><div class="pn-apps"></div></div><div class="pn-stack"></div></div>`;let t=n.querySelector(".pn-stack"),e=n.querySelector(".pn-apps");Hi().forEach(r=>e.appendChild(fr(r)));let i=()=>{n.querySelector(".pn-t").textContent=Tf(),n.querySelector(".pn-p").textContent=Cf();let r=Kc("omni.tvwx");n.querySelector(".pn-wx").textContent=r?r.c+"\xB0C":"\u2026"};i();let s=setInterval(()=>{if(!n.isConnected)return clearInterval(s);i()},2e4);return{host:()=>t,noDrag:!0,onMax(r){r.el.classList.toggle("pn-full")},sync(){let r=ve().filter(l=>!l.el.classList.contains("min")),o=r.findIndex(l=>l.el.classList.contains("focus")),a=r.map((l,c)=>({w:l,i:c})).sort((l,c)=>(l.i===o)-(c.i===o));a.forEach(({w:l},c)=>{let d=a.length-1-c;l.el.style.setProperty("--back",d),l.el.style.zIndex=30+c,l.el.classList.toggle("pn-back",d>0)}),n.querySelector(".pn-board").classList.toggle("dim",r.length>0)},key(r){return!1}}};function Rf(){window.__omni=window.__omni||{},window.__omni.openAddress=Wx,window.addEventListener("hashchange",Pf)}function If(){Pf()}function Pf(){let n=location.hash;n.startsWith("#/app/")&&Ft(n.slice(6))}function Wx(n){if(/^https?:\/\//.test(n)){Ft("browser",{params:{address:n}});return}let t=zs(n);t&&(t.type==="home"?en(document.getElementById("screen")):t.type==="app"?Ft(t.app):Ft("browser",{params:{address:n}}))}ee();function Lf(n,t){let e=document.getElementById(n);return e||(e=document.createElement("div"),e.id=n,e.className=t,e.hidden=!0,document.getElementById("root").appendChild(e)),e}function Nf(){let n=Lf("start-menu","glass"),t=Lf("switcher","glass-wrap"),e=()=>{n.hidden=!0,t.hidden=!0};function i(){let{APPS:o}=window.__omni,a=Object.keys(o).filter(c=>c!=="home");n.innerHTML=`
      <input id="sm-q" placeholder="${x("Search apps, worlds, files, or type an omni:// address")}" autocomplete="off">
      <div class="sm-grid" id="sm-grid">${a.map(c=>`<button class="app-icon" data-app="${c}">${Zt(c)}<span class="ai-name">${x(o[c].nameKey)}</span></button>`).join("")}</div>
      ${tn()?`<h3 class="os-sec">${x("Phone apps")}</h3><div class="sm-grid" id="sm-native">${Rn().map(vi).join("")}</div>`:""}
      <div class="sm-foot"><span class="muted small">${x("OMNIVERSE is a web OS that runs in your browser, not a native operating system.")}</span>
        <span class="sm-actions"><button class="ghost small" id="sm-home">${x("Home screen")}</button><button class="ghost small" id="sm-reload">${x("Restart")}</button></span></div>`,qi(n,null),n.querySelectorAll("[data-app]").forEach(c=>c.onclick=()=>{e(),Ft(c.dataset.app)}),n.querySelectorAll(".app-icon.native").forEach(c=>c.addEventListener("click",()=>e())),n.querySelector("#sm-home").onclick=()=>{e(),un(),document.getElementById("tb-home").click()},n.querySelector("#sm-reload").onclick=()=>location.reload();let l=n.querySelector("#sm-q");l.oninput=()=>{let c=l.value.trim(),d=n.querySelector("#sm-grid");if(!c){i(),n.querySelector("#sm-q").focus();return}let h=Qe(c),p=n.querySelector("#sm-native");p&&(p.hidden=!0);let m=Er(c);d.innerHTML=m.map(v=>`<button class="sr block" data-pkg2="${v.pkg}"><b></b><span class="sr-type">${x("Phone app")}</span></button>`).join("")+(h.length?h.slice(0,12).map((v,y)=>`<button class="sr block" data-i="${y}"><span>${v.icon}</span><b>${v.title}</b></button>`).join(""):m.length?"":`<p class="muted">${x("No results.")}</p>`),d.querySelectorAll("[data-pkg2]").forEach((v,y)=>{v.querySelector("b").textContent=m[y].label,v.onclick=()=>{e(),pn(m[y].pkg)}}),d.className="sm-list",d.querySelectorAll("[data-i]").forEach(v=>v.onclick=()=>{let y=h[+v.dataset.i];e(),y.type==="app"?Ft(y.id):y.address&&window.__omni.openAddress(y.address)})},l.onkeydown=c=>{if(c.key!=="Enter")return;let d=l.value.trim();if(d.startsWith("omni://")){e(),window.__omni.openAddress(d);return}let h=n.querySelector("[data-i]");h&&h.click()}}function s(){t.hidden=!0,n.hidden?(i(),n.hidden=!1):n.hidden=!0}document.addEventListener("omni:start",s);function r(){let o=ve();t.innerHTML=`<div class="sw-head"><b>${x("Open apps")}</b><button class="ghost small" id="sw-clear">${x("Close all")}</button></div>
      <div class="sw-cards">${o.length?o.map(a=>`<div class="sw-card glass" data-id="${a.id}">
        ${Zt(a.appId)}<b>${x(a.titleKey)}</b><button class="sw-x" data-x="${a.id}" aria-label="${x("Close")}">\u2715</button></div>`).join(""):`<p class="muted">${x("No apps are open.")}</p>`}</div>`,t.querySelectorAll(".sw-card").forEach(a=>a.onclick=l=>{l.target.closest("[data-x]")||(t.hidden=!0,Fe(a.dataset.id))}),t.querySelectorAll("[data-x]").forEach(a=>a.onclick=()=>{Gn(a.dataset.x),r()}),t.querySelector("#sw-clear").onclick=()=>{un(),t.hidden=!0}}document.getElementById("tb-switch").onclick=()=>{n.hidden=!0,t.hidden?(r(),t.hidden=!1):t.hidden=!0},t.addEventListener("click",o=>{o.target===t&&(t.hidden=!0)}),window.addEventListener("keydown",o=>{if((o.ctrlKey||o.metaKey)&&o.key.toLowerCase()==="k"){o.preventDefault(),s();return}if(o.key==="Escape"){e();return}o.altKey&&o.key.toLowerCase()==="w"&&(o.preventDefault(),Ps()),o.altKey&&o.key.toLowerCase()==="q"&&(o.preventDefault(),vd())}),document.addEventListener("pointerdown",o=>{!n.hidden&&!o.target.closest("#start-menu")&&!o.target.closest("#start-btn")&&(n.hidden=!0)},!0)}function Df(){let n=navigator.userAgent||"",t=s=>window.matchMedia&&window.matchMedia(s).matches;if(!(/; wv\)/.test(n)||/Version\/[\d.]+ Chrome/.test(n)&&/Android/.test(n)&&/wv/.test(n)||t("(display-mode: standalone)")||t("(display-mode: fullscreen)")||new URL(location.href).searchParams.has("launcher")))return;document.body.classList.add("launcher");try{window.OmniNative&&window.OmniNative.setImmersive&&window.OmniNative.setImmersive(!0)}catch{}let i=()=>{try{history.pushState({omniGuard:1},"")}catch{}};try{history.replaceState({omniBase:1},"")}catch{}i(),i(),window.addEventListener("popstate",()=>{let s=document.getElementById("start-menu"),r=document.getElementById("switcher"),o=document.getElementById("lang-modal"),a=document.getElementById("notif-panel"),l=document.getElementById("shade");l&&l.classList.contains("open")?document.getElementById("sh-close").click():o&&!o.hidden?o.hidden=!0:a&&!a.hidden?a.hidden=!0:s&&!s.hidden?s.hidden=!0:r&&!r.hidden?r.hidden=!0:ve().length&&Ps(),i()})}var na={home:{icon:"\u25EE",nameKey:"OMNI HOME",render:en},browser:{icon:"\u{1F310}",nameKey:"OMNI BROWSER",render:dh},files:{icon:"\u{1F5C2}",nameKey:"OMNI FILES",render:uh},search:{icon:"\u{1F50D}",nameKey:"OMNI SEARCH",render:fh},world:{icon:"\u{1F30D}",nameKey:"OMNI WORLD",render:Qu},identity:{icon:"\u{1FAAA}",nameKey:"OMNI IDENTITY",render:tf},creator:{icon:"\u{1F6E0}",nameKey:"OMNI CREATOR",render:sf},market:{icon:"\u{1F6D2}",nameKey:"OMNI MARKET",render:of},tv:{icon:"\u{1F4FA}",nameKey:"OMNI TV",render:gf},store:{icon:"\u{1F3EA}",nameKey:"OMNI STORE",render:yf},settings:{icon:"\u2699\uFE0F",nameKey:"OMNI SETTINGS",render:uf},about:{icon:"\u2139\uFE0F",nameKey:"About OMNIVERSE",render:xf},...Object.fromEntries(Object.entries(ea).map(([n,t])=>[n,{icon:t.icon,nameKey:t.nameKey,render:t.render,applet:!0}]))};window.__omni=window.__omni||{};window.__omni.APPS=na;window.__omni.t=x;window.__omni.wm={openApp:Ft};var Gx={glass:"#5b8cff",neon:"#c04bff",frost:"#3b6bff",sunset:"#ff7a45",forest:"#2fd48a",ocean:"#2aa8ff",amoled:"#ffffff",sakura:"#ff6fa8",crimson:"#ff2d55",gold:"#ffcf4d",mint:"#2fe0b4",lavender:"#b9a2ff",graphite:"#8a93a8",cyber:"#fff200",desert:"#e0a85a",arctic:"#3a86c8"};function ia(){let n=k.get("accent",null)||Gx[k.get("theme","glass")]||"#5b8cff";document.documentElement.style.setProperty("--accent",n)}function Uf(){document.body.dataset.theme=k.get("theme","glass"),ia()}function sa(){let n=k.get("wallpaper","aurora");document.body.dataset.wallpaper=n;let t=document.getElementById("wp");t||(t=document.createElement("div"),t.id="wp",document.body.prepend(t));let e=gn(n);t.style.background=e,t.hidden=!e,document.body.classList.toggle("has-wp",!!e),document.body.dataset.icons=k.get("iconShape","auto")}async function qx(){await ld(),await $d(),ia(),sa(),Uf(),yr(),window.addEventListener("resize",yr),document.addEventListener("omni:ui",o=>{let a=!!(o.detail&&o.detail.keep);yr(),a||un(),en(document.getElementById("screen"),a)}),_f(),bd(),Gc(),ud(),Af(),rh(),Nf(),Df();let n=async()=>{await Dd(),document.dispatchEvent(new CustomEvent("omni:nativeapps"))};window.addEventListener("omni-apps-changed",n),window.addEventListener("omni-home",()=>{["lang-modal","notif-panel","start-menu","switcher"].forEach(o=>{let a=document.getElementById(o);a&&(a.hidden=!0)}),document.querySelector(".nt-sheet")?.remove(),un(),en(document.getElementById("screen"))}),n(),Rf();let t=document.getElementById("root"),e=document.getElementById("screen");document.getElementById("tb-home").onclick=()=>{un(),en(e)},document.getElementById("tb-full").onclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{})},document.getElementById("tb-lang").onclick=()=>document.getElementById("lang-modal").hidden=!1;let i=()=>{let o=new Date;document.getElementById("tb-clock").textContent=o.toLocaleTimeString([document.documentElement.lang||"en"].map(a=>a+"-u-nu-latn"),{hour:"2-digit",minute:"2-digit"})};i(),setInterval(i,2e4),setTimeout(()=>{document.getElementById("boot").classList.add("done"),t.hidden=!1,en(e),If();let o=k.get("startApp","home");o!=="home"&&na[o]&&!location.hash&&location.pathname==="/"&&Ft(o),wd(),setTimeout(()=>document.getElementById("boot").remove(),700)},Math.max(250,1500-Math.round(performance.now()))),"serviceWorker"in navigator&&navigator.serviceWorker.register("/sw.js").catch(()=>{});let s=document.getElementById("tb-offline"),r=()=>{s&&(s.hidden=navigator.onLine)};window.addEventListener("online",r),window.addEventListener("offline",r),r(),window.addEventListener("beforeinstallprompt",o=>{o.preventDefault(),window.__omni.installPrompt=o,document.dispatchEvent(new CustomEvent("omni:installable"))}),window.addEventListener("appinstalled",()=>{window.__omni.installPrompt=null,k.set("pwaInstalled",!0),document.dispatchEvent(new CustomEvent("omni:installable"))})}document.addEventListener("omni:lang",()=>{let n=(e,i)=>{let s=document.getElementById(e);s&&(s.title=x(i))};n("tb-home","OMNI HOME"),n("tb-notif","Notifications"),n("tb-lang","Language"),n("tb-full","Fullscreen"),n("tb-switch","Open apps");let t=document.getElementById("tb-offline");t&&(t.textContent=x("OFFLINE")),ia(),sa(),un(),en(document.getElementById("screen"))});document.addEventListener("omni:nativeapps",()=>{!document.querySelector(".window:not(.min)")&&document.querySelector(".home.os")&&en(document.getElementById("screen"))});document.addEventListener("omni:accent",ia);document.addEventListener("omni:theme",Uf);document.addEventListener("omni:wallpaper",sa);window.addEventListener("resize",()=>{String(k.get("wallpaper","")).startsWith("my:")&&sa()});qx();})();
/*! Bundled license information:

three/build/three.module.js:
  (**
   * @license
   * Copyright 2010-2024 Three.js Authors
   * SPDX-License-Identifier: MIT
   *)
*/
