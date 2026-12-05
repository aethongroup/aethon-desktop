(()=>{var $0=Object.defineProperty;var Hr=(n,e)=>()=>(n&&(e=n(n=0)),e);var Yp=(n,e)=>{for(var t in e)$0(n,t,{get:e[t],enumerable:!0})};var Kp,jp=Hr(()=>{Kp=["en","ar","af","sq","am","hy","az","eu","be","bn","bs","bg","ca","ceb","ny","zh-CN","zh-TW","hr","cs","da","nl","et","tl","fi","fr","fy","gl","ka","de","el","gu","ht","ha","he","hi","hu","is","ig","id","ga","it","ja","jw","kn","kk","km","rw","ko","ku","ky","lo","la","lv","lt","mk","mg","ms","ml","mt","mi","mr","mn","my","ne","no","ps","fa","pl","pt","pa","ro","ru","gd","sr","sn","sd","si","sk","sl","so","es","su","sw","sv","tg","ta","te","th","tr","uk","ur","ug","uz","vi","yi","or","co","haw"]});function Jn(){return cd}function l(n){return cd==="en"||!Vr?n:Vr[n]||n}async function Jp(n){let e=["/i18n/"+n,"i18n/"+n,"./i18n/"+n];for(let t of e)try{let i=await fetch(t);if(i.ok)return await i.json()}catch{}for(let t of e)try{let i=await new Promise((s,r)=>{let o=new XMLHttpRequest;o.open("GET",t),o.onload=()=>(o.status===200||o.status===0)&&o.responseText?s(o.responseText):r(),o.onerror=r,o.send()});return JSON.parse(i)}catch{}return null}async function Zp(){if(ia)return ia;let n=await Jp("index.json");return ia=n&&n.languages&&n.languages.length>2?n:{languages:Kp},ia}function Qp(n){try{return new Intl.DisplayNames([n],{type:"language"}).of(n)||n}catch{return n}}async function dd(n,e=!0){let t=!0;if(n!=="en"){let s=await Jp(n+".json");if(s)try{localStorage.setItem("omni.dict."+n,JSON.stringify(s))}catch{}else try{s=JSON.parse(localStorage.getItem("omni.dict."+n)||"null")}catch{s=null}s?Vr=s:(t=!1,Vr=null,n="en")}else Vr=null;cd=n;let i=ld.includes(n);return document.documentElement.dir=i?"rtl":"ltr",document.documentElement.lang=n,e&&localStorage.setItem("omni.lang",n),document.dispatchEvent(new CustomEvent("omni:lang",{detail:{ok:t}})),t}async function ef(){let t=new URL(location.href).searchParams.get("lang")||localStorage.getItem("omni.lang")||"en";t&&t!=="en"?await dd(t,!0):document.documentElement.dir="ltr"}var ld,Vr,cd,ia,Oe=Hr(()=>{jp();ld=["ar","he","fa","ur","ps","ku","sd","yi","ug"],Vr=null,cd="en",ia=null});var hd,L,qe=Hr(()=>{hd="omni.",L={get(n,e){try{let t=localStorage.getItem(hd+n);return t==null?e:JSON.parse(t)}catch{return e}},set(n,e){localStorage.setItem(hd+n,JSON.stringify(e)),document.dispatchEvent(new CustomEvent("omni:store:"+n))},remove(n){localStorage.removeItem(hd+n)}}});function Vf(){L.get("notifs",null)||(L.set("notifs",[]),no())}function bi({icon:n="\u{1F514}",titleKey:e,bodyKey:t,app:i="CORTEX"}){let s=L.get("notifs",[]);s.unshift({id:"n"+Date.now().toString(36),time:Date.now(),icon:n,titleKey:e,bodyKey:t,app:i,read:!1}),L.set("notifs",s.slice(0,50)),no()}function rs(){return L.get("notifs",[])}function io(n){L.set("notifs",n),no()}function qf(){io(rs().map(n=>({...n,read:!0})))}function no(){let n=L.get("notifs",[]),e=document.getElementById("notif-dot");e&&(e.hidden=!n.some(t=>!t.read))}function Wf(){let n=document.getElementById("tb-notif"),e=document.getElementById("notif-panel");document.addEventListener("click",t=>{!e.hidden&&!t.target.closest("#notif-panel")&&!t.target.closest("#tb-notif")&&(e.hidden=!0)}),document.addEventListener("omni:lang",()=>{e.hidden||Gf(e)})}function xa(n){if(n==null||!isFinite(+n)||+n<=0)return"";let e=Math.max(0,Math.round((Date.now()-+n)/6e4));if(e<1)return l("just now");if(e<60)return e+" "+l("min ago");let t=Math.round(e/60);return t<24?t+" "+l("h ago"):Math.round(t/24)+" "+l("d ago")}function Gf(n){let e=L.get("notifs",[]);n.innerHTML=`<div class="np-card">
    <div class="np-head">${l("Notifications")}
      ${e.length?`<button class="ghost small" id="np-clear">${l("Clear all")}</button>`:""}</div>
    ${e.map(i=>`<div class="np-item">
      <span class="np-icon">${i.icon}</span>
      <div><b>${l(i.titleKey)}</b><p>${l(i.bodyKey)}</p><span class="np-time">${xa(i.time)}</span></div>
    </div>`).join("")||`<div class="np-item">${l("No notifications.")}</div>`}
  </div>`;let t=n.querySelector("#np-clear");t&&(t.onclick=()=>{L.set("notifs",[]),no(),Gf(n)}),L.set("notifs",e.map(i=>({...i,read:!0}))),no()}var js=Hr(()=>{Oe();qe()});var vp={};Yp(vp,{close:()=>Vi,dev:()=>$t,initShade:()=>gp,isOpen:()=>wn,open:()=>fp,showVolume:()=>mp,toggle:()=>Bv});function aE(){fi=document.createElement("div"),fi.id="shade-scrim",fi.hidden=!0,lt=document.createElement("div"),lt.id="shade",lt.setAttribute("aria-hidden","true"),document.getElementById("root").append(fi,lt),fi.onclick=()=>Vi()}function wn(){return lt&&lt.classList.contains("open")}function fp(){Hi=0,Os=!1,qn(),fi.hidden=!1,requestAnimationFrame(()=>{lt.classList.add("open"),fi.classList.add("open"),lt.style.transform=""}),lt.setAttribute("aria-hidden","false"),qf()}function Vi(){lt&&(Hi=0,Os=!1,lt.classList.remove("open"),fi.classList.remove("open"),lt.style.transform="",lt.setAttribute("aria-hidden","true"),setTimeout(()=>{wn()||(fi.hidden=!0)},320))}function Bv(){wn()?Vi():fp()}function Uv(n,e,t,i,s){return`<div class="qs-slider ${s?"":"off"}" data-s="${n}"><span class="qs-ic">${e}</span><div class="qs-track"><i style="width:${Math.round((i??.5)*100)}%"></i><input type="range" min="0" max="100" value="${Math.round((i??.5)*100)}" ${s?"":"disabled"} aria-label="${t}"></div></div>`}function lE(n,e){n=n||{};let t=n.package||n.packageName||n.pkg||"";return{key:n.key!=null?String(n.key):n.id!=null?String(n.id):t+":"+Ov(n.time||n.timeStamp||n.postTime)+":"+e,pkg:t,app:n.app||n.appName||n.appLabel||t||l("Phone"),title:n.title||n.notificationTitle||"",text:n.text||n.body||n.content||n.bigText||"",time:Ov(n.time||n.timeStamp||n.postTime||n.when),clearable:n.clearable!==!1&&!(n.ongoing&&n.clearable!==!0),hasIntent:n.hasIntent===void 0?!0:!!n.hasIntent,raw:n}}function $v(n){let e={};return n.forEach(t=>{var i;(e[i=t.app]||(e[i]=[])).push(t)}),e}function qn(){if(Hi){Os=!0;return}let n=rs(),e={};n.forEach(g=>{var v;(e[v=g.app||"CORTEX"]||(e[v]=[])).push(g)});let t=$t.getVolume(),i=$t.getBrightness(),s=!!pp(),r=hp(gt("getBattery")),o=gt("isWifiEnabled"),a=$s("listNotifications"),d=$t.notifAccess(),c=d?$t.notifs().map(lE).filter(g=>g.clearable):[],u=new Date,m=(()=>{try{return[document.documentElement.lang||void 0]}catch{return[]}})();lt.innerHTML=`<div class="shade-in">
    <div class="shade-head"><div><div class="sh-time">${u.toLocaleTimeString(m,{hour:"2-digit",minute:"2-digit"})}</div><div class="sh-date">${u.toLocaleDateString(m,{weekday:"long",day:"numeric",month:"long"})}</div>${r?`<div class="sh-bat">${r.percent}%${r.charging?" \u26A1":""}${o===!0?" \xB7 Wi-Fi":""}</div>`:""}</div>
      <button class="sh-x" id="sh-close" aria-label="${l("Close")}">${en.x}</button></div>
    <div class="qs-tiles">
      <button class="qs-tile" data-q="theme">${en.palette}<span>${l("Style")}</span></button>
      <button class="qs-tile" data-q="lang">${en.lang}<span>${l("Language")}</span></button>
      <button class="qs-tile" data-q="full">${en.full}<span>${l("Fullscreen")}</span></button>
      <button class="qs-tile" data-q="home">${en.home}<span>${l("Home screen")}</span></button>
      <button class="qs-tile" data-q="settings">${en.gear}<span>${l("Settings")}</span></button>
      ${s?`<button class="qs-tile" data-q="android">${en.phone}<span>${l("Phone settings")}</span></button>`:""}
      ${$s("setFlashlight")?`<button class="qs-tile ${gt("isFlashlightOn")?"on":""}" data-q="flash">${en.sun}<span>${l("Flashlight")}</span></button>`:""}
      ${$s("openPanel")?[["internet","Internet"],["bluetooth","Bluetooth"],["airplane","Airplane"],["hotspot","Hotspot"],["dnd","Do not disturb"],["display","Display"]].map(([g,v])=>`<button class="qs-tile" data-q="panel:${g}">${en.gear}<span>${l(v)}</span></button>`).join(""):""}
    </div>
    <div class="qs-sliders">
      ${Uv("vol",en.vol,l("Volume"),t,$t.hasVolume())}
      ${Uv("bri",en.sun,l("Brightness"),i,$t.hasBrightness()&&$t.canWrite())}
      ${$t.hasBrightness()&&!$t.canWrite()?`<button class="ghost small" id="bri-grant">${l("Allow brightness control")}</button>`:""}
      ${!$t.hasVolume()&&!$t.hasBrightness()?`<p class="muted small">${l("Volume and brightness control the phone only inside the CORTEX Android app.")}</p>`:""}
    </div>
    <div class="nt-head"><b>${l("Notifications")}</b>${n.length||c.length?`<button class="ghost small" id="nt-clear">${l("Clear all")}</button>`:""}</div>
    ${a&&!d?`<div class="nt-group nt-access"><p>${l("Show your phone notifications here by allowing notification access.")}</p><button class="cta small" id="nt-grant">${l("Allow notification access")}</button><p class="muted small">${l("If access is greyed out on Android 13 or newer: open the CORTEX app info, tap the three dots, then Allow restricted settings.")}</p><button class="ghost small" id="nt-appinfo">${l("Open app info")}</button></div>`:""}
    ${Object.entries($v(c)).map(([g,v])=>`<section class="nt-group nat" data-napp="${g.replace(/"/g,"")}"><div class="nt-gh"><span class="g-name"></span></div>${v.map((x,_)=>`<div class="nt-card nat-card" data-key="${x.key}"><span class="nt-ic"><img alt=""></span><div class="nt-tx"><b></b><p></p></div><span class="nt-ago"></span></div>`).join("")}</section>`).join("")}
    <div class="nt-groups">${Object.entries(e).map(([g,v])=>`<section class="nt-group" data-app="${g}">
      <div class="nt-gh"><span>${g}</span><button class="nt-gx" data-clear="${g}">${l("Clear")}</button></div>
      ${v.map(x=>`<div class="nt-card" data-id="${x.id}"><span class="nt-ic">${x.icon}</span><div class="nt-tx"><b>${x.title||l(x.titleKey)}</b><p>${x.body||l(x.bodyKey)}</p></div><span class="nt-ago">${xa(x.time)}</span></div>`).join("")}
    </section>`).join("")||`<p class="muted nt-none">${l("No notifications.")}</p>`}</div>
    <div class="sh-grab"></div>
  </div>`,lt.querySelector("#sh-close").onclick=Vi;let p=lt.querySelector("#nt-grant");p&&(p.onclick=()=>gt("requestNotificationAccess"));let h=lt.querySelector("#nt-appinfo");h&&(h.onclick=()=>gt("appInfo","com.aethon.omniverse"));let f=lt.querySelector("#bri-grant");f&&(f.onclick=()=>gt("requestWriteSettings")),lt.querySelectorAll(".nt-group.nat").forEach(g=>{let v=$v(c)[g.dataset.napp]||[];g.querySelector(".g-name").textContent=g.dataset.napp,g.querySelectorAll(".nat-card").forEach((x,_)=>{let b=v[_];if(!b)return;x.querySelector("b").textContent=b.title||"",x.querySelector("p").textContent=b.text||"",x.querySelector(".nt-ago").textContent=b.time?xa(b.time):"";let A=x.querySelector("img");try{let T=gt("getIcon",b.pkg,64);T?A.src=/^data:|^https?:/.test(T)?T:"data:image/png;base64,"+T:A.remove()}catch{A.remove()}x.dataset.key=b.key,x.onclick=()=>{x.__sw||b.hasIntent&&(Vi(),gt("openNotification",b.key))},x.dataset.id="n:"+b.key,x.dataset.clearable=b.clearable?"1":""})});let y=lt.querySelector("#nt-clear");y&&(y.onclick=()=>{io([]),gt("dismissAllNotifications"),qn()}),lt.querySelectorAll("[data-clear]").forEach(g=>g.onclick=()=>{io(rs().filter(v=>(v.app||"CORTEX")!==g.dataset.clear)),qn()}),lt.querySelectorAll(".qs-tile").forEach(g=>g.onclick=()=>{let v=g.dataset.q;if(v==="theme"){let x=L.get("theme","emerald");L.set("theme",up[(up.indexOf(x)+1)%up.length]),L.set("accent",""),document.dispatchEvent(new CustomEvent("omni:theme"));return}if(v==="flash"){let x=!gt("isFlashlightOn");gt("setFlashlight",x),g.classList.toggle("on",x);return}if(Vi(),v.startsWith("panel:"))gt("openPanel",v.slice(6));else if(v==="lang")document.getElementById("lang-modal").hidden=!1;else if(v==="full")document.getElementById("tb-full").click();else if(v==="home")document.getElementById("tb-home").click();else if(v==="settings")try{(window.__omni.wm&&window.__omni.wm.openApp?window.__omni.wm:window.__omni).openApp("settings")}catch{}else v==="android"&&gt("openSettings")}),lt.querySelectorAll(".qs-slider input").forEach(g=>{let v=g.closest(".qs-slider").dataset.s;g.oninput=()=>{let x=g.value/100;g.previousElementSibling.style.width=g.value+"%",v==="vol"?($t.setVolume(x),mp(x,!0)):$t.setBrightness(x)}}),lt.querySelectorAll(".nt-card").forEach(g=>{let v=0,x=0,_=!1;g.addEventListener("pointerdown",A=>{v=A.clientX,x=0,_=!0}),g.addEventListener("pointermove",A=>{_&&(x=A.clientX-v,Math.abs(x)>8&&(g.style.transition="none",g.style.transform=`translateX(${x}px)`,g.style.opacity=String(1-Math.min(1,Math.abs(x)/220))))});let b=()=>{_&&(_=!1,g.style.transition="",Math.abs(x)>90?(g.classList.add("gone"),g.style.transform=`translateX(${x>0?400:-400}px)`,g.style.opacity="0",setTimeout(()=>{g.dataset.key?gt("dismissNotification",g.dataset.key):io(rs().filter(A=>A.id!==g.dataset.id)),qn()},220)):(g.style.transform="",g.style.opacity=""))};g.addEventListener("pointerup",b),g.addEventListener("pointercancel",b),g.addEventListener("pointerleave",b)})}function mp(n,e){n==null&&(n=$t.getVolume()??.5),Vn||(Vn=document.createElement("div"),Vn.id="vol-panel",document.getElementById("root").appendChild(Vn)),Vn.dataset.style=L.get("volstyle","pill");let t=Math.round(n*100);Vn.style.setProperty("--v",t+"%"),Vn.style.setProperty("--vn",n),Vn.innerHTML=`<span class="vp-ic">${t===0?en.mute:en.vol}</span><div class="vp-bar"><i></i></div><b class="vp-n">${t}</b>
    <svg class="vp-ring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" /><circle class="vp-arc" cx="22" cy="22" r="18" style="stroke-dasharray:${(113*n).toFixed(1)} 113"/></svg>`,Vn.classList.add("show"),clearTimeout(Fv),Fv=setTimeout(()=>Vn.classList.remove("show"),1800)}function gp(){aE();let n=document.getElementById("tb-notif");n&&(n.onclick=c=>{c.stopPropagation(),Bv()});let e=null,t=0,i="",s=()=>Math.max(64,Math.min(150,Math.round(window.innerHeight*.16))),r=c=>document.querySelector(".window:not(.min)")?!1:!(c&&c.closest&&c.closest(".app-icon, .os-dock, button, .qs-tile"));document.addEventListener("touchstart",c=>{let u=c.touches[0];if(u){if(wn()){e=u.clientY,t=u.clientX,i="close";return}if(u.clientY<s()&&r(c.target)){e=u.clientY,t=u.clientX,i="open";return}e=null}},{passive:!0}),document.addEventListener("touchmove",c=>{if(e==null)return;let u=c.touches[0].clientY-e;if(i==="open"&&u>50&&Math.abs(c.touches[0].clientX-t)<u){e=null;try{document.activeElement&&document.activeElement.blur&&document.activeElement.blur()}catch{}fp()}else i==="close"&&u<-70&&!c.target.closest(".nt-groups")&&(e=null,Vi())},{passive:!0}),document.addEventListener("touchend",()=>{e=null},{passive:!0}),document.addEventListener("keydown",c=>{c.key==="Escape"&&wn()&&Vi()});let o=0,a=c=>{!wn()||!(c.target&&c.target.closest&&c.target.closest("#shade"))||(Hi++,clearTimeout(o),o=setTimeout(()=>{Hi=0,Os&&(Os=!1,qn())},4e3))},d=()=>{Hi&&(Hi=0,clearTimeout(o),Os&&(Os=!1,setTimeout(()=>{!Hi&&wn()&&qn()},80)))};document.addEventListener("pointerdown",a,!0),document.addEventListener("pointerup",d,!0),document.addEventListener("pointercancel",d,!0),window.addEventListener("omni-volume",c=>{let u=c.detail||{},m=u.percent!=null?u.percent/100:u.max?u.level/u.max:$t.getVolume();mp(m??void 0)}),window.addEventListener("omni-notifications",()=>{wn()&&qn()}),window.addEventListener("focus",()=>{wn()&&qn()}),document.addEventListener("omni:lang",()=>{wn()&&qn()}),document.addEventListener("omni:theme",()=>{wn()&&qn()})}var pp,$s,gt,hp,$t,en,up,lt,fi,Ov,Hi,Os,Vn,Fv,dc=Hr(()=>{Oe();qe();js();pp=()=>window.OmniNative||null,$s=n=>{let e=pp();return!!(e&&typeof e[n]=="function")},gt=(n,...e)=>{try{return $s(n)?pp()[n](...e):void 0}catch{return}},hp=n=>{try{return typeof n=="string"?JSON.parse(n):n}catch{return null}},$t={hasVolume(){return $s("getVolume")},hasBrightness(){return $s("getBrightness")},getVolume(n="music"){let e=hp(gt("getVolume",n));return e==null?null:typeof e=="number"?e/100:e.percent!=null?e.percent/100:e.max?e.level/e.max:null},setVolume(n,e="music"){gt("setVolume",e,Math.round(n*100))},getBrightness(){let n=gt("getBrightness");return n==null?null:+n/100},setBrightness(n){gt("setBrightness",Math.max(1,Math.round(n*100)))},canWrite(){let n=gt("canWriteSettings");return n===void 0?!0:!!n},notifAccess(){return $s("listNotifications")&&!!gt("hasNotificationAccess")},notifs(){let n=hp(gt("listNotifications"));return Array.isArray(n)?n:[]}},en={vol:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/></svg>',mute:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',sun:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',palette:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a3 3 0 003-3c0-6-4-11-8-11z"/><circle cx="7.5" cy="11" r="1"/><circle cx="11" cy="7" r="1"/><circle cx="16" cy="8" r="1"/></svg>',lang:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h8M7 3v2M4 9c1 3 3 5 6 6M10 5c-1 5-3 8-7 10M13 21l4-10 4 10M14.5 18h5"/></svg>',full:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',gear:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/></svg>',phone:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',home:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/></svg>',x:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'},up=["emerald","glass","neon","frost","sunset","forest","ocean","amoled","sakura"];Ov=n=>{if(n==null)return 0;let e=typeof n=="number"?n:+new Date(n);return isFinite(e)?e:0};Hi=0,Os=!1});(function(){"use strict";if(typeof Element>"u"||window.__omniGuard)return;var n="http://www.w3.org/1999/xhtml",e=/^(script|iframe|frame|frameset|object|embed|applet|base|meta|portal|noembed|noframes)$/i,t=/^(href|src|xlink:href|action|formaction|data|poster|background|ping|codebase|longdesc|manifest|cite|usemap|lowsrc|dynsrc)$/i,i=/^(template|textarea|style|script|title|noscript|iframe|xmp|plaintext|noembed|noframes|select|table|thead|tbody|tfoot|tr|colgroup)$/i,s=/^(animate|set|animatetransform|animatemotion)$/i;function r(p){var h=String(p).replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\ufeff]+/g,"").toLowerCase();return/^(javascript|vbscript|livescript|mocha):/.test(h)||/^data:(?!image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,])/.test(h)}function o(p){var h=p.localName;if(e.test(h))return p.remove(),!1;if(s.test(h)){var f=p.getAttribute("attributeName");if(f&&/^(on|(xlink:)?href|formaction|srcdoc)/i.test(f))return p.remove(),!1}for(var y=p.attributes,g=y.length-1;g>=0;g--){var v=y[g],x=v.name.toLowerCase();if(x.indexOf("on")===0||x==="srcdoc"){p.removeAttribute(v.name);continue}if(t.test(x)&&r(v.value)){p.removeAttribute(v.name);continue}x==="style"&&/expression\s*\(|javascript:|behavior\s*:|-moz-binding/i.test(v.value)&&p.removeAttribute(v.name)}if(h==="use"){var _=p.getAttribute("href")||p.getAttribute("xlink:href");_&&_.charAt(0)!=="#"&&(p.removeAttribute("href"),p.removeAttribute("xlink:href"))}return!0}function a(p){for(var h=document.createTreeWalker(p,NodeFilter.SHOW_ELEMENT),f,y=[];f=h.nextNode();)y.push(f);for(var g=0;g<y.length;g++){var v=y[g];p.contains(v)&&o(v)&&v.localName==="template"&&v.content&&a(v.content)}}var d=Element.prototype,c=Object.getOwnPropertyDescriptor(d,"innerHTML");if(!(!c||!c.set)){var u=c.set;Object.defineProperty(d,"innerHTML",{configurable:!0,enumerable:c.enumerable,get:c.get,set:function(p){var h=p===null?"":String(p);if(h.indexOf("<")<0){u.call(this,h);return}if(this.namespaceURI!==n||i.test(this.localName)){u.call(this,h),a(this.localName==="template"&&this.content?this.content:this);return}try{var f=document.createElement("template");for(u.call(f,h),a(f.content);this.firstChild;)this.removeChild(this.firstChild);this.appendChild(f.content)}catch{u.call(this,h),a(this)}}});var m=d.insertAdjacentHTML;d.insertAdjacentHTML=function(p,h){if(h=String(h),h.indexOf("<")<0)return m.call(this,p,h);var f=document.createElement("template");u.call(f,h),a(f.content);var y=f.content,g=String(p).toLowerCase();if(g==="beforebegin")this.parentNode&&this.parentNode.insertBefore(y,this);else if(g==="afterbegin")this.insertBefore(y,this.firstChild);else if(g==="beforeend")this.appendChild(y);else if(g==="afterend")this.parentNode&&this.parentNode.insertBefore(y,this.nextSibling);else throw new DOMException("The value provided ("+p+") is not one of beforebegin, afterbegin, beforeend, afterend.","SyntaxError")},Object.defineProperty(window,"__omniGuard",{value:!0})}})();Oe();Oe();var tf="omni.welcome";function nf(){try{if(localStorage.getItem(tf))return;localStorage.setItem(tf,"1")}catch{}let n=document.createElement("div");n.className="welcome",n.setAttribute("role","dialog"),n.setAttribute("aria-label","CORTEX"),n.innerHTML='<div class="wl-in"><span class="wl-mark"><img src="/icon-512.png" alt=""></span><b class="wl-name">CORTEX</b><span class="wl-rule"></span><p class="wl-line">'+l("This screen is yours. Everything you open stays on this device.")+'</p><button class="wl-go" type="button">'+l("Step in")+'</button><span class="wl-by"><img class="datum-mk" src="/brand/datum-mark-mono-light.svg" alt="">by DATUM</span></div>',document.body.appendChild(n);let e=!1,t=()=>{e||(e=!0,clearTimeout(s),document.removeEventListener("keydown",i,!0),n.classList.add("out"),setTimeout(()=>n.remove(),380))},i=r=>{(r.key==="Enter"||r.key==="Escape"||r.key===" ")&&t()};n.addEventListener("click",t),document.addEventListener("keydown",i,!0);let s=setTimeout(t,12e3)}Oe();var nn="idle",sn={version:"",notes:"",url:""},Ft=null;function F0(){return Ft||(Ft=document.createElement("div"),Ft.className="ota-card",Ft.setAttribute("role","status"),Ft.innerHTML='<span class="ota-mk"><img src="/icon-192.png" alt=""></span><div class="ota-txt"><b class="ota-v"></b><span class="ota-n"></span></div><button class="ota-go" type="button"></button><button class="ota-x" type="button" aria-label="'+l("Close")+'">\u2715</button>',Ft.querySelector(".ota-x").onclick=sf,Ft.querySelector(".ota-go").onclick=()=>{try{if(sn.url&&window.OmniNative&&window.OmniNative.openBrowser){window.OmniNative.openBrowser(sn.url);return}}catch{}location.reload()},(document.getElementById("screen")||document.body).appendChild(Ft),Ft)}function ud(){if(nn!=="available"){Ft&&Ft.classList.remove("on");return}let n=F0();n.querySelector(".ota-v").textContent="CORTEX "+sn.version,n.querySelector(".ota-n").textContent=sn.notes||"",n.querySelector(".ota-go").textContent=l("Update now"),requestAnimationFrame(()=>n.classList.add("on"))}function B0(n){return n&&n.version?(sn={version:String(n.version),notes:String(n.notes||""),url:String(n.url||"")},nn="available"):nn="idle",ud(),nn}function z0(){return sn.version&&(nn="available",ud()),nn}function sf(){return nn="dismissed",ud(),nn}function H0(){return nn="idle",sn={version:"",notes:"",url:""},Ft&&Ft.remove(),Ft=null,nn}function V0(){return{state:nn,version:sn.version,notes:sn.notes,url:sn.url}}function rf(){let n={get state(){return nn},get version(){return sn.version},get notes(){return sn.notes},check:B0,show:z0,dismiss:sf,reset:H0,snapshot:V0};return window.__aethonOtaState=n,window.__cortexOta=n,n}qe();Oe();var fd={phone:'<path d="M6.6 3.5h3l1.4 4-2 1.4a11 11 0 005.1 5.1l1.4-2 4 1.4v3a2 2 0 01-2.2 2A15.5 15.5 0 014.6 5.7 2 2 0 016.6 3.5z"/>',msg:'<path d="M4 5.5h16a1.5 1.5 0 011.5 1.5v9A1.5 1.5 0 0120 17.5h-8l-5 3.5v-3.5H4A1.5 1.5 0 012.5 16V7A1.5 1.5 0 014 5.5z"/><path d="M7.5 10h9M7.5 13.5h5"/>',camera:'<path d="M4 8h3l1.5-2.5h7L17 8h3a1.5 1.5 0 011.5 1.5V18A1.5 1.5 0 0120 19.5H4A1.5 1.5 0 012.5 18V9.5A1.5 1.5 0 014 8z"/><circle cx="12" cy="13.5" r="3.8"/>',web:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',home:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 8l4 2.3v4.4L12 17l-4-2.3v-4.4z"/>',browser:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',files:'<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V17a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',world:'<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-24 12 12)"/>',identity:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.2c.7-1.6 2-2.3 3.2-2.3s2.5.7 3.2 2.3M14.5 10h4M14.5 13.5h3"/>',creator:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9"/>',market:'<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 016 0V8"/>',store:'<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 13.5v7M13.5 17h7"/>',settings:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>',calc:'<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>',notes:'<path d="M6 3h9l4 4v12a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M8 11h8M8 15h6"/>',drawer:'<circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="8.2" stroke-opacity=".35" stroke-dasharray="1.4 3"/><g class="orbit"><circle cx="12" cy="3.8" r="2.2" fill="currentColor" stroke="none"/></g>',tv:'<rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M8 21h8M12 17v4M10.5 9.5l4 2-4 2z"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',timer:'<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5M12 3v3"/>',convert:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',todo:'<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 9l1.6 1.6L12.5 7.5M8 15l1.6 1.6 2.9-3.1M15 9h2M15 15h2"/>'},md={phone:["#34d399","#0b7a55"],msg:["#a7f3d0","#10b981"],camera:["#3d5f52","#14322a"],web:["#f5c542","#b8860b"],home:["#34d399","#0e9f6e"],browser:["#2dd4bf","#0f8f6e"],files:["#f5c542","#c98a10"],search:["#6ee7b7","#10b981"],world:["#34d399","#0a7a5a"],identity:["#fbd96b","#d69e1a"],creator:["#f5c542","#b9770e"],market:["#4ade80","#15803d"],store:["#a3e635","#3f9b2a"],settings:["#7fb8a2","#3e6b5a"],about:["#5eead4","#0d9488"],calc:["#fcd34d","#d97706"],drawer:["#3d5f52","#14322a"],notes:["#fde68a","#e0a82e"],clock:["#6ee7b7","#059669"],timer:["#fbbf24","#b45309"],convert:["#2dd4bf","#0f766e"],todo:["#86efac","#16a34a"],tv:["#e8c15a","#9a6b0a"]};function q0(n){return`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${fd[n]||fd.home}</svg>`}function Ke(n,e=""){let t=md[n]||md.home;return`<span class="itile ${e}" style="--g1:${t[0]};--g2:${t[1]}">${q0(n)}</span>`}var pd={folder:'<path d="M3 7.5a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V17a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',clip:'<path d="M9.2 12.4l4.4-4.4a3 3 0 014.2 4.2l-7.8 7.8a4 4 0 01-5.7-5.7l8-8"/>',stage:'<path d="M4 17.5h16"/><path d="M7 17.5V9l5-4 5 4v8.5"/><circle cx="12" cy="11" r="2"/>',office:'<path d="M4 21V7l6-3v17"/><path d="M10 21V11l10-3v13"/><path d="M13 12.5h2M13 16h2M6.5 9h1M6.5 13h1"/>',lab:'<path d="M9.5 3h5M10 3v6L5.5 18a2 2 0 001.9 3h9.2a2 2 0 001.9-3L14 9V3"/><path d="M7.6 14.5h8.8"/>',gallery:'<rect x="3" y="4.5" width="18" height="14" rx="2.5"/><path d="M3 15.5l5-4 4 3 3-2 6 5"/><circle cx="8.6" cy="8.8" r="1.4"/>',library:'<path d="M4 4.5h4.5v15H4zM10.5 4.5h3.5v15h-3.5z"/><path d="M16.6 5.4l3.2.9-3.6 13.6-3.1-.8z"/>',workshop:'<path d="M14.4 4.2l5.4 5.4-3 3-5.4-5.4z"/><path d="M11 7.6L4 14.6V20h5.4l7-7"/>',arena:'<ellipse cx="12" cy="8" rx="8" ry="4"/><path d="M4 8v6.2c0 2.2 3.6 4 8 4s8-1.8 8-4V8"/>',campus:'<path d="M2.5 9L12 4l9.5 5L12 14z"/><path d="M6.5 11.8v4.7c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-4.7"/>',site:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3.2 3.6 3.2 14.4 0 18M12 3c-3.2 3.6-3.2 14.4 0 18"/>',web:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',app:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',note:'<path d="M6 3h9l4 4v14H6z"/><path d="M9 11.5h7M9 15.5h5"/>',task:'<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 9l1.6 1.6L12.5 7.5M8 15l1.6 1.6 2.9-3.1M15 9h2M15 15h2"/>',store:'<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 13.5v7M13.5 17h7"/>',clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',calc:'<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h2M13.5 12h2M8.5 16.5h2M13.5 16.5h2"/>',device:'<rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M10.5 5.5h3"/><circle cx="12" cy="18" r="1"/>',home:'<path d="M4 11l8-7 8 7"/><path d="M6.5 9.6V20h11V9.6"/>',edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14.5 5.5l4 4"/>',trash:'<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',pin:'<path d="M12 3.5l1.2 5.2 4.3 1.8-4.3 1.8L12 17.5l-1.2-5.2L6.5 10.5l4.3-1.8z"/><path d="M12 17.5V21"/>',star:'<path d="M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.4L12 16.2 7 19l1.2-5.4L4 9.8l5.6-.6z"/>',refresh:'<path d="M20 12a8 8 0 11-2.4-5.7"/><path d="M20 4.5V9h-4.5"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',bookmark:'<path d="M7 3.5h10v17l-5-3.6-5 3.6z"/>',bell:'<path d="M6.5 10a5.5 5.5 0 0111 0c0 4 1.5 5.5 1.5 5.5H5S6.5 14 6.5 10z"/><path d="M10 19a2 2 0 004 0"/>',bolt:'<path d="M13.5 2.5L6 13.5h5l-1 8 7.5-11h-5z"/>',search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M4.5 7.6l2.6 1.5M16.9 14.9l2.6 1.5M4.5 16.4l2.6-1.5M16.9 9.1l2.6-1.5"/>',map:'<path d="M9 4.5L3.5 6.8v13L9 17.5l6 2.3 5.5-2.3v-13L15 6.8z"/><path d="M9 4.5v13M15 6.8v13"/>',image:'<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M4 17l5-4.5 4 3.2 3-2.4 4 3.4"/>',chat:'<path d="M4 5.5h16v11H9l-5 4z"/>',cart:'<path d="M3 4.5h2.5l2.2 10h10l2-7H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',idcard:'<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.8-1.6 4.4-1.6 6 0M13.5 10h5M13.5 13.5h3.5"/>',package:'<path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="M4 7.2l8 4.3 8-4.3M12 11.5V21"/>',tool:'<path d="M14.5 4.5a4.5 4.5 0 00-4 6.6L4 17.6 6.4 20l6.5-6.5a4.5 4.5 0 006.6-4l-3 1.6-2.6-2.6z"/>',warning:'<path d="M12 4l8.5 15h-17z"/><path d="M12 9.5v4.2M12 16.6v.2"/>',history:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/>',spark:'<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/>'};Object.assign(fd,{system:'<circle cx="12" cy="12" r="8.5"/><path d="M12 12l4.2-3"/><circle cx="12" cy="12" r="1.4"/><path d="M12 3.5v2M20.5 12h-2M12 20.5v-2M3.5 12h2"/>',network:'<circle cx="12" cy="5.5" r="2.4"/><circle cx="5.5" cy="17" r="2.4"/><circle cx="18.5" cy="17" r="2.4"/><path d="M10.6 7.6L7 14.9M13.4 7.6L17 14.9M8 17h8"/>',packages:'<path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2z"/><path d="M4 7.2l8 4.3 8-4.3M12 11.5V21"/><path d="M8 5.2l8 4.3"/>',developer:'<path d="M14.5 4.5a4.5 4.5 0 00-4 6.6L4 17.6 6.4 20l6.5-6.5a4.5 4.5 0 006.6-4l-3 1.6-2.6-2.6z"/>',runtime:'<rect x="3" y="4.5" width="18" height="15" rx="2.5" stroke-dasharray="3 2.4"/><path d="M10 9.5l5 2.7-5 2.7z"/>',marketplace:'<path d="M3.5 9.5h17L19 4.5H5z"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-5.5h5V20"/>',accounts:'<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3.2 2.8-4.8 5.5-4.8S14 15.8 14.6 19"/><path d="M15.5 5.6a3 3 0 010 5.6M17 14.6c2 .5 3.2 2.1 3.5 4.4"/>',cloud:'<path d="M7.5 18a4 4 0 01-.4-8 5.5 5.5 0 0110.6 1.2A3.6 3.6 0 0117 18z"/><path d="M12 10.5v4M10.2 12.7L12 14.5l1.8-1.8"/>'});Object.assign(md,{system:["#6ee7b7","#0f766e"],network:["#34d399","#0b7a55"],packages:["#fbbf24","#b45309"],developer:["#fcd34d","#c98a10"],runtime:["#5eead4","#0d9488"],marketplace:["#f5c542","#a16207"],accounts:["#a7f3d0","#059669"],cloud:["#7fb8a2","#2f5d4e"]});var W0={community:"campus",education:"campus",commerce:"gallery",entertainment:"stage",science:"lab"};function Me(n,e=""){let t=pd[n]||pd[W0[n]]||pd.app;return`<svg class="mk ${e}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${t}</svg>`}var of="omni.intro",G0={calc:"calc",notes:"note",timer:"clock",convert:"spark",todo:"task",clock:"clock",about:"library",browser:"web","cloud-sync":"clip",creator:"workshop","developer-accounts":"office",developer:"workshop",files:"folder",home:"campus",identity:"office",iptv:"stage",market:"gallery",marketplace:"gallery",network:"web",packages:"clip",runtime:"lab",search:"lab",settings:"workshop",store:"store",tvhome:"stage",world:"arena",plaza:"campus",campus:"campus",souk:"gallery"};function sa(n){return G0[n]||"app"}var X0={calc:{en:"Nothing leaves this screen. Not the numbers, not the history.",ar:"\u0644\u0627 \u0634\u064A\u0621 \u064A\u062E\u0631\u062C \u0645\u0646 \u0647\u0630\u0647 \u0627\u0644\u0634\u0627\u0634\u0629. \u0644\u0627 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0648\u0644\u0627 \u0627\u0644\u0633\u062C\u0644."},notes:{en:"A page that never asks you to sign in.",ar:"\u0635\u0641\u062D\u0629 \u0644\u0627 \u062A\u0637\u0644\u0628 \u0645\u0646\u0643 \u062A\u0633\u062C\u064A\u0644 \u062F\u062E\u0648\u0644 \u0623\u0628\u062F\u064B\u0627."},timer:{en:"Counts while you look away.",ar:"\u064A\u0639\u062F\u0651 \u0648\u0623\u0646\u062A \u0645\u0634\u063A\u0648\u0644 \u0628\u0634\u064A\u0621 \u0622\u062E\u0631."},convert:{en:"Every unit in one field, no menus.",ar:"\u0643\u0644 \u0627\u0644\u0648\u062D\u062F\u0627\u062A \u0641\u064A \u062E\u0627\u0646\u0629 \u0648\u0627\u062D\u062F\u0629\u060C \u0628\u062F\u0648\u0646 \u0642\u0648\u0627\u0626\u0645."},todo:{en:"A small list that stays on this device.",ar:"\u0642\u0627\u0626\u0645\u0629 \u0635\u063A\u064A\u0631\u0629 \u062A\u0628\u0642\u0649 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632."},clock:{en:"Five cities, one glance.",ar:"\u062E\u0645\u0633 \u0645\u062F\u0646 \u0641\u064A \u0646\u0638\u0631\u0629 \u0648\u0627\u062D\u062F\u0629."},about:{en:"What is built and what is next, said plainly.",ar:"\u0645\u0627 \u062A\u0645 \u0628\u0646\u0627\u0624\u0647 \u0648\u0645\u0627 \u0647\u0648 \u0642\u0627\u062F\u0645\u060C \u0628\u0635\u0631\u0627\u062D\u0629."},browser:{en:"Pages open inside CORTEX, not beside it.",ar:"\u0627\u0644\u0635\u0641\u062D\u0627\u062A \u062A\u0641\u062A\u062D \u062F\u0627\u062E\u0644 CORTEX \u0644\u0627 \u0628\u062C\u0627\u0646\u0628\u0647."},"cloud-sync":{en:"Off until you give it a server.",ar:"\u0645\u063A\u0644\u0642 \u062D\u062A\u0649 \u062A\u0639\u0637\u064A\u0647 \u062E\u0627\u062F\u0645\u064B\u0627."},creator:{en:"Build a space, take its address.",ar:"\u0627\u0628\u0646\u0650 \u0645\u0633\u0627\u062D\u0629 \u0648\u062E\u064F\u0630 \u0639\u0646\u0648\u0627\u0646\u0647\u0627."},"developer-accounts":{en:"One account for each thing you build.",ar:"\u062D\u0633\u0627\u0628 \u0648\u0627\u062D\u062F \u0644\u0643\u0644 \u0634\u064A\u0621 \u062A\u0628\u0646\u064A\u0647."},developer:{en:"The keys to the workshop, kept here.",ar:"\u0645\u0641\u0627\u062A\u064A\u062D \u0627\u0644\u0648\u0631\u0634\u0629 \u0645\u062D\u0641\u0648\u0638\u0629 \u0647\u0646\u0627."},files:{en:"Your files, in folders you can see.",ar:"\u0645\u0644\u0641\u0627\u062A\u0643 \u0641\u064A \u0645\u062C\u0644\u062F\u0627\u062A \u062A\u0631\u0627\u0647\u0627 \u0628\u0639\u064A\u0646\u0643."},home:{en:"Everything you use, one screen deep.",ar:"\u0643\u0644 \u0645\u0627 \u062A\u0633\u062A\u062E\u062F\u0645\u0647 \u0639\u0644\u0649 \u0634\u0627\u0634\u0629 \u0648\u0627\u062D\u062F\u0629."},identity:{en:"A name you own, a key only you hold.",ar:"\u0627\u0633\u0645 \u062A\u0645\u0644\u0643\u0647\u060C \u0648\u0645\u0641\u062A\u0627\u062D \u0644\u0627 \u064A\u0645\u0633\u0643\u0647 \u063A\u064A\u0631\u0643."},iptv:{en:"Channels from links you bring yourself.",ar:"\u0642\u0646\u0648\u0627\u062A \u0645\u0646 \u0631\u0648\u0627\u0628\u0637 \u062A\u062C\u0644\u0628\u0647\u0627 \u0628\u0646\u0641\u0633\u0643."},market:{en:"Stalls of other makers. Nothing is sold yet.",ar:"\u062F\u0643\u0627\u0643\u064A\u0646 \u0635\u064F\u0646\u0651\u0627\u0639 \u0622\u062E\u0631\u064A\u0646. \u0644\u0627 \u0628\u064A\u0639 \u0628\u0639\u062F."},marketplace:{en:"Listings you submit and review.",ar:"\u0642\u0648\u0627\u0626\u0645 \u062A\u0631\u0633\u0644\u0647\u0627 \u0648\u062A\u0631\u0627\u062C\u0639\u0647\u0627."},network:{en:"The directory of addresses, live and small.",ar:"\u062F\u0644\u064A\u0644 \u0627\u0644\u0639\u0646\u0627\u0648\u064A\u0646\u060C \u062D\u064A \u0648\u0635\u063A\u064A\u0631."},packages:{en:"What is installed, and what it can reach.",ar:"\u0645\u0627 \u0647\u0648 \u0645\u062B\u0628\u0651\u062A\u060C \u0648\u0645\u0627 \u064A\u0645\u0643\u0646\u0647 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u064A\u0647."},runtime:{en:"Other people\u2019s code, in a box it cannot leave.",ar:"\u0643\u0648\u062F \u0627\u0644\u0622\u062E\u0631\u064A\u0646 \u062F\u0627\u062E\u0644 \u0635\u0646\u062F\u0648\u0642 \u0644\u0627 \u064A\u062E\u0631\u062C \u0645\u0646\u0647."},search:{en:"One box for every file, note and app.",ar:"\u062E\u0627\u0646\u0629 \u0648\u0627\u062D\u062F\u0629 \u0644\u0643\u0644 \u0645\u0644\u0641 \u0648\u0645\u0644\u0627\u062D\u0638\u0629 \u0648\u062A\u0637\u0628\u064A\u0642."},settings:{en:"The switches behind everything else.",ar:"\u0627\u0644\u0645\u0641\u0627\u062A\u064A\u062D \u0627\u0644\u062A\u064A \u062A\u062A\u062D\u0643\u0645 \u0641\u064A \u0643\u0644 \u0634\u064A\u0621."},store:{en:"Install from here. Nothing to pay.",ar:"\u062B\u0628\u0651\u062A \u0645\u0646 \u0647\u0646\u0627. \u0644\u0627 \u0634\u064A\u0621 \u062A\u062F\u0641\u0639\u0647."},tvhome:{en:"A screen for watching, not browsing.",ar:"\u0634\u0627\u0634\u0629 \u0644\u0644\u0645\u0634\u0627\u0647\u062F\u0629\u060C \u0644\u0627 \u0644\u0644\u062A\u0635\u0641\u062D."},world:{en:"Walk the maps before you build on them.",ar:"\u0627\u0645\u0634\u0650 \u0641\u064A \u0627\u0644\u062E\u0631\u0627\u0626\u0637 \u0642\u0628\u0644 \u0623\u0646 \u062A\u0628\u0646\u064A \u0639\u0644\u064A\u0647\u0627."},plaza:{en:"The first square. Everyone starts here.",ar:"\u0623\u0648\u0644 \u0633\u0627\u062D\u0629. \u0627\u0644\u0643\u0644 \u064A\u0628\u062F\u0623 \u0645\u0646 \u0647\u0646\u0627."},campus:{en:"Halls and labs, still being built.",ar:"\u0642\u0627\u0639\u0627\u062A \u0648\u0645\u0639\u0627\u0645\u0644\u060C \u0645\u0627 \u0632\u0627\u0644\u062A \u062A\u064F\u0628\u0646\u0649."},souk:{en:"Stalls of the market to come.",ar:"\u062F\u0643\u0627\u0643\u064A\u0646 \u0633\u0648\u0642 \u0644\u0645 \u064A\u0623\u062A\u0650 \u0628\u0639\u062F."}};function Y0(n,e){let t=(document.documentElement.lang||"en").slice(0,2).toLowerCase(),i=X0[n];return i?t==="en"||t==="ar"?i[t]||e||"":e||i.en||"":e||""}function af(n,e,t,i){if(!n||!e)return;let s;try{s=JSON.parse(localStorage.getItem(of)||"{}")||{}}catch{s={}}if(s[e])return;try{s[e]=1,localStorage.setItem(of,JSON.stringify(s))}catch{}let r=document.createElement("div");r.className="overture",r.setAttribute("aria-hidden","true");let o=Y0(e,i);r.innerHTML='<div class="ov-in"><span class="ov-mk">'+Me(sa(e))+'</span><b class="ov-name">'+(t||"")+'</b><span class="ov-rule"></span>'+(o?'<span class="ov-desc">'+o+"</span>":"")+"</div>",n.appendChild(r);let a=0,d=()=>{r.classList.add("out"),setTimeout(()=>{r.parentNode&&r.parentNode.removeChild(r)},420),clearTimeout(a),document.removeEventListener("pointerdown",d,!0),document.removeEventListener("keydown",d,!0)};a=setTimeout(d,2600),setTimeout(()=>{!r.parentNode||r.classList.contains("out")||(document.addEventListener("pointerdown",d,!0),document.addEventListener("keydown",d,!0))},140)}qe();function lf(){try{if(new URL(location.href).searchParams.get("tv")==="1")return!0;let e=window.OmniNative;if(e&&typeof e.isTv=="function"&&e.isTv())return!0;let t=navigator.userAgent||"";if(/Android TV|SMART-?TV|SmartTV|Tizen|Web0S|WebOS|AFTM|BRAVIA|GoogleTV|HbbTV|CrKey|MiTV|\bTV\b/i.test(t))return!0;let i=s=>window.matchMedia&&window.matchMedia(s).matches;if(innerWidth>=1200&&innerWidth/innerHeight>1.6&&i("(hover: none)")&&!navigator.maxTouchPoints)return!0}catch{}return!1}function gd(){let n=r=>{let o=document.getElementById(r);return o&&!o.hidden&&o.offsetParent!==null?o:null},e=document.getElementById("shade");if(e&&e.classList.contains("open"))return e;let t=n("lang-modal");if(t)return t;let i=n("start-menu");if(i)return i;let s=[...document.querySelectorAll(".window")].filter(r=>!r.classList.contains("min")).pop();return s||document.querySelector(".home")||document.getElementById("screen")}function vd(n){return[...n.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(e=>!e.disabled&&e.offsetParent!==null&&e.getClientRects().length)}function K0(n){let e=gd();if(!e)return!1;let t=vd(e);if(!t.length)return!1;let i=document.activeElement;if(!i||!e.contains(i)||i===document.body)return t[0].focus(),!0;let s=i.getBoundingClientRect(),r=s.left+s.width/2,o=s.top+s.height/2,a=null,d=1/0;for(let c of t){if(c===i)continue;let u=c.getBoundingClientRect(),m=u.left+u.width/2,p=u.top+u.height/2,h=m-r,f=p-o,y,g;if(n==="right"?(y=h,g=Math.abs(f)):n==="left"?(y=-h,g=Math.abs(f)):n==="down"?(y=f,g=Math.abs(h)):(y=-f,g=Math.abs(h)),y<=4)continue;let v=y+g*2.2;v<d&&(d=v,a=c)}return a?(a.focus(),a.scrollIntoView({block:"nearest",inline:"nearest",behavior:"smooth"}),!0):!1}function cf(){document.addEventListener("keydown",n=>{if(!document.body.classList.contains("tv"))return;let e=(n.target.tagName||"").toLowerCase(),t={ArrowRight:"right",ArrowLeft:"left",ArrowDown:"down",ArrowUp:"up"};if(t[n.key]){if((e==="input"||e==="textarea")&&(n.key==="ArrowLeft"||n.key==="ArrowRight")||e==="select"||e==="input"&&n.target.type==="range"&&(n.key==="ArrowLeft"||n.key==="ArrowRight"))return;n.preventDefault(),K0(t[n.key])}else(n.key==="Escape"||n.key==="BrowserBack"||n.key==="GoBack")&&(n.preventDefault(),j0())}),document.addEventListener("omni:ui",()=>setTimeout(()=>{if(document.body.classList.contains("tv")){let n=gd(),e=n&&vd(n)[0];e&&e.focus()}},300))}function Ys(){let n=gd(),e=n&&vd(n)[0];e&&e.focus()}function j0(){let n=document.getElementById("shade");if(n&&n.classList.contains("open"))return document.getElementById("sh-close").click();let e=document.querySelector(".tv-dialog");if(e)return e.remove(),Ys();let t=document.getElementById("lang-modal");if(t&&!t.hidden){t.hidden=!0;return}let i=document.getElementById("start-menu");if(i&&!i.hidden)return i.hidden=!0,Ys();wt().length&&(qr(),setTimeout(Ys,250))}var df=(()=>{try{return new URL(location.href).searchParams.get("desktop")}catch{return null}})(),yd=["orbit","lanes","deck","mosaic","carousel","panels","classic"].includes(df)?df:null;if(yd)try{localStorage.setItem("omni.deskMode",JSON.stringify(yd))}catch{}function uf(){return L.get("deskMode","classic")}function hf(){if(yd)return"desktop";let n=L.get("uiMode","auto");return n==="desktop"||n==="phone"||n==="tv"?n:lf()?"tv":window.innerWidth>760&&window.innerHeight>=460?"desktop":"phone"}function Wr(){return hf()==="desktop"}function ra(){let n=hf();document.body.dataset.ui=n,n==="desktop"&&uf()!=="classic"?document.body.dataset.desk=uf():delete document.body.dataset.desk,document.body.dataset.dock=L.get("dockPos","bottom"),document.body.classList.toggle("tv",n==="tv")}var J0=Date.now(),pf=new Map,Gr=[],Xr={opened:0,closed:0,focused:0,renderFailures:0};function ff(n,e={}){try{typeof document<"u"&&typeof document.dispatchEvent=="function"&&typeof CustomEvent<"u"&&document.dispatchEvent(new CustomEvent(`cortex:${n}`,{detail:e}))}catch{}}function oa(n,e,t={}){if(!n||typeof n!="string")return!1;let i={appId:n,state:e,at:Date.now(),...t};return pf.set(n,i),e==="open"&&Xr.opened++,e==="closed"&&Xr.closed++,e==="focused"&&Xr.focused++,e==="error"&&Xr.renderFailures++,ff("app-state",i),!0}function yi(n,e){let t={scope:String(n||"runtime").slice(0,80),message:String(e?.message||e||"Unknown error").slice(0,500),at:Date.now()};return Gr.push(t),Gr.length>40&&Gr.splice(0,Gr.length-40),ff("error",t),t}function aa(){return{version:"5.20.0",uptimeMs:Math.max(0,Date.now()-J0),counters:{...Xr},apps:[...pf.values()].map(n=>({...n})),errors:Gr.map(n=>({...n}))}}var la=new Map,Yr=new Map,Z0=0;function Kr(n,e={}){try{typeof document<"u"&&typeof CustomEvent<"u"&&document.dispatchEvent(new CustomEvent(`cortex:${n}`,{detail:e}))}catch{}}function xd(n){try{n()}catch(e){Kr("resource-cleanup-error",{message:String(e?.message||e)})}}function mf(n,e={}){let t=String(e.id||`scope-${++Z0}`),i={id:t,appId:String(n||"unknown"),createdAt:Date.now(),active:!0,cleanups:new Set,timers:new Map,listeners:new Set,addCleanup(s){return typeof s!="function"?()=>{}:i.active?(i.cleanups.add(s),()=>i.cleanups.delete(s)):(xd(s),()=>{})},timeout(s,r,...o){if(!i.active||typeof s!="function")return null;let a=setTimeout(()=>{i.timers.delete(a),i.active&&s(...o)},r);return i.timers.set(a,"timeout"),a},interval(s,r,...o){if(!i.active||typeof s!="function")return null;let a=setInterval(()=>{i.active&&s(...o)},r);return i.timers.set(a,"interval"),a},clearTimer(s){let r=i.timers.get(s);r==="interval"?clearInterval(s):r==="timeout"&&clearTimeout(s),i.timers.delete(s)},listen(s,r,o,a){if(!i.active||!s?.addEventListener||typeof o!="function")return()=>{};s.addEventListener(r,o,a);let d=()=>{try{s.removeEventListener(r,o,a)}catch{}i.listeners.delete(d)};return i.listeners.add(d),d},dispose(s="closed"){return Q0(t,s)},snapshot(){return{id:t,appId:i.appId,active:i.active,ageMs:Math.max(0,Date.now()-i.createdAt),timers:i.timers.size,listeners:i.listeners.size,cleanups:i.cleanups.size}}};return la.set(t,i),Kr("resource-scope-created",i.snapshot()),i}function Q0(n,e="closed"){let t=la.get(String(n));if(!t||!t.active)return!1;t.active=!1;for(let[i,s]of t.timers)s==="interval"?clearInterval(i):clearTimeout(i);t.timers.clear();for(let i of[...t.listeners])xd(i);t.listeners.clear();for(let i of[...t.cleanups].reverse())xd(i);return t.cleanups.clear(),la.delete(t.id),Kr("resource-scope-disposed",{id:t.id,appId:t.appId,reason:e}),!0}function gf(n,e){return!n||typeof e!="function"?()=>{}:(Yr.set(String(n),e),()=>{Yr.get(String(n))===e&&Yr.delete(String(n))})}async function vf(n,e={}){let t=Yr.get(String(n));if(!t)return{ok:!1,reason:"no-recovery-handler"};try{let i=await t(e);return Kr("app-recovered",{appId:String(n)}),{ok:!0,result:i}}catch(i){return Kr("app-recovery-failed",{appId:String(n),message:String(i?.message||i)}),{ok:!1,reason:"recovery-failed",message:String(i?.message||i)}}}function ca(){let n=0,e=0,t=0,i=[...la.values()].map(r=>{let o=r.snapshot();return n+=o.timers,e+=o.listeners,t+=o.cleanups,o}),s=null;try{let r=performance?.memory;r&&Number.isFinite(r.usedJSHeapSize)&&(s={usedBytes:r.usedJSHeapSize,totalBytes:r.totalJSHeapSize,limitBytes:r.jsHeapSizeLimit})}catch{}return{activeScopes:i.length,timers:n,listeners:e,cleanups:t,recoveryHandlers:Yr.size,memory:s,scopes:i}}var _d=new Map,Qi=new Map,ex=64,yf=48,tx=0;function nx(n,e){try{n(e)}catch{}}function jr(n,e={}){let t=String(n||"").slice(0,96),i=Qi.get(t);if(!i?.size)return 0;let s=e&&typeof e=="object"?e:{value:e};for(let r of[...i])nx(r,s);return i.size}function ix(n,e){let t=String(n||"").slice(0,96);if(!t||typeof e!="function")return()=>{};Qi.has(t)||Qi.set(t,new Set);let i=Qi.get(t);return i.add(e),()=>{i.delete(e),i.size||Qi.delete(t)}}function xf(n,e,t){let i=String(n||"unknown"),s=String(e||`kernel-${++tx}`),r=`${i}:${s}`,o=Date.now(),a=!0,d="starting",c=new Set,u=new Set,m={id:s,appId:i,get active(){return a},setState(p){return a?(d=String(p||"unknown").slice(0,32),jr("kernel:runtime-state",{appId:i,windowId:s,state:d}),!0):!1},emit(p,h={}){if(!a)return!1;let f=String(p||"").replace(/[^a-z0-9._-]/gi,"").slice(0,yf);return f?(jr(`app:${i}:${f}`,{appId:i,windowId:s,detail:h}),!0):!1},subscribe(p,h){if(!a||typeof h!="function"||c.size>=ex)return()=>{};let f=String(p||"").replace(/[^a-z0-9._-]/gi,"").slice(0,yf);if(!f)return()=>{};let y=ix(`app:${i}:${f}`,h);c.add(y);let g=()=>{y(),c.delete(y)};return t?.addCleanup(g),g},onCleanup(p){if(typeof p!="function")return()=>{};if(!a){try{p()}catch{}return()=>{}}let h=!0;u.add(p);let f=()=>{h=!1,u.delete(p)};return t?.addCleanup(()=>{if(h){f();try{p()}catch(y){jr("kernel:cleanup-error",{appId:i,message:String(y?.message||y)})}}}),f},snapshot(){return{id:s,appId:i,state:d,active:a,ageMs:Math.max(0,Date.now()-o),listeners:c.size,cleanups:u.size}},dispose(p="closed"){if(!a)return!1;a=!1;for(let h of[...c])h();return c.clear(),u.clear(),_d.delete(r),jr("kernel:runtime-disposed",{appId:i,windowId:s,reason:p}),!0}};return _d.set(r,m),t?.addCleanup(()=>m.dispose("resource-scope-disposed")),jr("kernel:runtime-created",m.snapshot()),m}function da(){let n=[..._d.values()].map(t=>t.snapshot()),e=0;for(let t of Qi.values())e+=t.size;return{version:"5.15.0",activeRuntimes:n.length,eventTopics:Qi.size,subscribers:e,sessions:n}}var Md=new Set(["notifications","camera","microphone","location","files","clipboard-read","clipboard-write"]),Ks=new Map,ua=new Map,Jr=[],Sd=100,ha=null,sx=0;function es(n,e,t,i,s){Jr.push({at:Date.now(),action:n,appId:e,permission:t,outcome:i,windowId:s||null}),Jr.length>Sd&&Jr.splice(0,Jr.length-Sd)}function wd(n,e){return`${String(n)}:${String(e)}`}function bd(n){return Md.has(String(n))}function _f(n){return n!==null&&typeof n!="function"?!1:(ha=n,!0)}function wf(n,e,t){let i=String(n||"unknown"),s=String(e||`security-${++sx}`),r=`${i}:${s}`,o=!0,a=new Set,d={appId:i,windowId:s,get active(){return o},has(c){if(!o||!bd(c))return!1;let u=Ks.get(wd(i,c));return!!u&&u.sessions.has(r)},async request(c,u={}){let m=String(c||"");if(!o)return{granted:!1,reason:"session-inactive"};if(!bd(m))return es("request",i,m.slice(0,48),"invalid",s),{granted:!1,reason:"unsupported-permission"};if(d.has(m))return{granted:!0,existing:!0};if(!ha)return es("request",i,m,"no-approval-handler",s),{granted:!1,reason:"approval-unavailable"};let p=!1;try{p=await ha({appId:i,windowId:s,permission:m,details:u&&typeof u=="object"?u:{}})===!0}catch{p=!1}if(!o)return{granted:!1,reason:"session-inactive"};if(!p)return es("request",i,m,"denied",s),{granted:!1,reason:"user-denied"};let h=wd(i,m),f=Ks.get(h);return f||(f={appId:i,permission:m,sessions:new Set,grantedAt:Date.now()},Ks.set(h,f)),f.sessions.add(r),a.add(m),es("grant",i,m,"approved",s),{granted:!0,existing:!1}},revoke(c){let u=String(c||"");if(!bd(u))return!1;let m=wd(i,u),p=Ks.get(m),h=!!p?.sessions.delete(r);return p&&!p.sessions.size&&Ks.delete(m),a.delete(u),h&&es("revoke",i,u,"revoked",s),h},list(){return[...Md].map(c=>({permission:c,granted:d.has(c)}))},dispose(c="closed"){if(!o)return!1;o=!1;for(let u of[...a])d.revoke(u);return a.clear(),ua.delete(r),es("session-dispose",i,"",String(c).slice(0,48),s),!0},snapshot(){return{appId:i,windowId:s,active:o,grants:[...a]}}};return ua.set(r,d),t?.addCleanup(()=>d.dispose("resource-scope-disposed")),es("session-create",i,"","active",s),d}function bf(n){let e=String(n||""),t=0;for(let i of ua.values())if(i.appId===e)for(let s of i.list())s.granted&&i.revoke(s.permission)&&t++;return t}function pa(){return{version:"5.16.0",supportedPermissions:[...Md],activeSessions:[...ua.values()].map(n=>n.snapshot()),activeGrants:[...Ks.values()].map(n=>({appId:n.appId,permission:n.permission,sessionCount:n.sessions.size,grantedAt:n.grantedAt})),approvalHandlerConfigured:typeof ha=="function",audit:Jr.slice(-Sd)}}var xi=new Map,Sf=0,rx=new Set(["starting","running","background","suspended","crashed","terminated"]),fa=new Set(["crashed","terminated"]),Ed=120,ts=[];function Zr(n,e){try{typeof document<"u"&&typeof CustomEvent<"u"&&document.dispatchEvent(new CustomEvent(`cortex:process-${n}`,{detail:e}))}catch{}}function Mf(n,e,t,i=""){ts.push({at:Date.now(),pid:n.pid,appId:n.appId,windowId:n.windowId,from:e,to:t,reason:String(i).slice(0,96)}),ts.length>Ed&&ts.splice(0,ts.length-Ed),Zr("state",ts[ts.length-1])}function Ef(n,e,t,i={}){let s=String(n||"unknown"),r=String(e||`window-${++Sf}`),o=`proc-${++Sf}`,a=Date.now(),d="starting",c=null,u="",m=new Set,p={pid:o,appId:s,windowId:r,get state(){return d},get active(){return!fa.has(d)},setState(h,f=""){let y=String(h||"");if(!rx.has(y)||fa.has(d))return!1;if(y===d)return!0;let g=d;d=y,u=String(f).slice(0,96),fa.has(y)&&(c=Date.now()),Mf(p,g,y,u);for(let v of[...m])try{v(p.snapshot())}catch{}try{i.onState?.(p.snapshot())}catch(v){Zr("hook-error",{pid:o,message:String(v?.message||v)})}return!0},onState(h){return typeof h!="function"||fa.has(d)?()=>{}:(m.add(h),()=>m.delete(h))},suspend(){if(!p.active||d==="suspended")return!1;try{i.onSuspend?.()}catch(h){Zr("hook-error",{pid:o,message:String(h?.message||h)})}return p.setState("suspended","requested")},resume(){if(!p.active||d!=="suspended")return!1;try{i.onResume?.()}catch(h){Zr("hook-error",{pid:o,message:String(h?.message||h)})}return p.setState("running","resumed")},terminate(h="closed"){if(!p.active)return!1;try{i.onTerminate?.(h)}catch(f){Zr("hook-error",{pid:o,message:String(f?.message||f)})}return p.setState("terminated",h)},crash(h){if(!p.active)return!1;let f=String(h?.message||h||"unknown error").slice(0,240);try{i.onCrash?.(f)}catch{}return p.setState("crashed",f)},snapshot(){return{pid:o,appId:s,windowId:r,state:d,active:p.active,ageMs:Math.max(0,(c??Date.now())-a),startedAt:a,endedAt:c,reason:u}}};return Qr({keep:80}),xi.set(o,p),Mf(p,null,"starting","created"),p.setState("running","initialized"),t?.addCleanup(()=>p.terminate("resource-scope-disposed")),p}function Af({includeTerminated:n=!1}={}){return[...xi.values()].filter(e=>n||e.active).map(e=>e.snapshot())}function Tf(n,e="app-terminated"){let t=String(n||""),i=0;for(let s of xi.values())s.appId===t&&s.terminate(e)&&i++;return i}function ma(){let n=[...xi.values()].filter(t=>t.active),e={starting:0,running:0,background:0,suspended:0,crashed:0,terminated:0};for(let t of xi.values())e[t.state]=(e[t.state]||0)+1;return{version:"5.17.0",activeCount:n.length,totalTracked:xi.size,counts:e,processes:n.map(t=>t.snapshot()),history:ts.slice(-Ed)}}function Qr({keep:n=40}={}){let e=Math.max(0,Math.min(200,Number(n)||0)),t=[...xi.values()].filter(s=>!s.active),i=Math.max(0,t.length-e);for(let s of t.slice(0,i))xi.delete(s.pid);return i}var Td=new Map,ox=0,Cf={maxEntries:128,maxBytes:512*1024};function ax(n){try{return new TextEncoder().encode(n).byteLength}catch{return n.length*2}}function Ad(n,e={}){try{typeof document<"u"&&typeof CustomEvent<"u"&&document.dispatchEvent(new CustomEvent(`cortex:memory-${n}`,{detail:e}))}catch{}}function Rf(n,e,t,i={}){let s=String(i.id||`memory-${++ox}`),r=String(n||"unknown"),o=Math.max(1,Math.min(2048,Number(i.maxEntries)||Cf.maxEntries)),a=Math.max(1024,Math.min(8*1024*1024,Number(i.maxBytes)||Cf.maxBytes)),d=new Map,c=0,u=!0,m=0,p=0,h=0,f=x=>x.expiresAt!==null&&x.expiresAt<=Date.now();function y(x,_="removed"){let b=d.get(x);return b?(d.delete(x),c=Math.max(0,c-b.bytes),_==="evicted"&&h++,!0):!1}function g(){for(let[x,_]of d)f(_)&&y(x,"expired")}let v={id:s,appId:r,windowId:String(e||""),get active(){return u},set(x,_,b={}){if(!u||x===void 0||x===null)return!1;let A=String(x).slice(0,160);if(!A)return!1;let T;try{T=JSON.stringify(_)}catch{return!1}if(T===void 0)return!1;let E=ax(T);if(E>a)return!1;for(g(),y(A);d.size>=o||c+E>a;){let M=d.keys().next().value;if(M===void 0)return!1;y(M,"evicted")}let w=Number(b.ttlMs);return d.set(A,{serialized:T,bytes:E,createdAt:Date.now(),accessedAt:Date.now(),expiresAt:Number.isFinite(w)&&w>0?Date.now()+w:null}),c+=E,Ad("cache-set",{appId:r,key:A,bytes:E}),!0},get(x,_=null){if(!u)return _;let b=String(x),A=d.get(b);if(!A||f(A))return A&&y(b,"expired"),p++,_;A.accessedAt=Date.now(),d.delete(b),d.set(b,A),m++;try{return JSON.parse(A.serialized)}catch{return y(b),p++,_}},has(x){return u&&d.has(String(x))&&!f(d.get(String(x)))},delete(x){return y(String(x))},clear(){d.clear(),c=0},stats(){return g(),{id:s,appId:r,windowId:v.windowId,active:u,entries:d.size,bytes:c,maxEntries:o,maxBytes:a,hits:m,misses:p,evictions:h}},dispose(){return u?(u=!1,d.clear(),c=0,Td.delete(s),Ad("session-disposed",{id:s,appId:r}),!0):!1}};return Td.set(s,v),t?.addCleanup(()=>v.dispose()),Ad("session-created",v.stats()),v}function ga(){let n=[...Td.values()].map(e=>e.stats());return{activeSessions:n.length,entries:n.reduce((e,t)=>e+t.entries,0),cachedBytes:n.reduce((e,t)=>e+t.bytes,0),sessions:n}}var Cd=new Map,lx=0,cx=512*1024;function ns(n){try{return new TextEncoder().encode(n).byteLength}catch{return n.length*2}}function is(){try{return typeof localStorage<"u"?localStorage:null}catch{return null}}function dx(n){return`cortex:v1:${encodeURIComponent(n)}:`}function eo(n,e={}){try{typeof document<"u"&&typeof CustomEvent<"u"&&document.dispatchEvent(new CustomEvent(`cortex:storage-${n}`,{detail:e}))}catch{}}function kf(n,e,t,i={}){let s=String(n||"unknown"),r=String(i.id||`storage-${++lx}`),o=dx(s),a=Math.max(1024,Math.min(5*1024*1024,Number(i.quotaBytes)||cx)),d=!0;function c(){let h=is();if(!h)return[];let f=[];try{for(let y=0;y<h.length;y++){let g=h.key(y);g?.startsWith(o)&&f.push(g)}}catch{}return f}function u(){let h=is();if(!h)return{entries:0,bytes:0};let f=0,y=0;for(let g of c()){let v=h.getItem(g)||"";f+=ns(g)+ns(v),y++}return{entries:y,bytes:f}}function m(h){return o+encodeURIComponent(String(h).slice(0,160))}let p={id:r,appId:s,windowId:String(e||""),get active(){return d},get(h,f=null){if(!d)return f;let y=is();if(!y)return f;try{let g=y.getItem(m(h));return g===null?f:JSON.parse(g)}catch{return f}},set(h,f){if(!d||h===void 0||h===null)return!1;let y=is();if(!y)return!1;let g;try{g=JSON.stringify(f)}catch{return!1}if(g===void 0)return!1;let v=m(h);try{let x=y.getItem(v)||"";return u().bytes-(y.getItem(v)===null?0:ns(v)+ns(x))+ns(v)+ns(g)>a?!1:(y.setItem(v,g),eo("value-set",{appId:s,key:String(h).slice(0,160),bytes:ns(g)}),!0)}catch(x){return eo("write-error",{appId:s,message:String(x?.message||x)}),!1}},remove(h){if(!d)return!1;let f=is();if(!f)return!1;try{let y=m(h),g=f.getItem(y)!==null;return f.removeItem(y),g}catch{return!1}},keys(){return d?c().map(h=>{try{return decodeURIComponent(h.slice(o.length))}catch{return h.slice(o.length)}}):[]},clear(){if(!d)return 0;let h=is();if(!h)return 0;let f=0;for(let y of c())try{h.removeItem(y),f++}catch{}return eo("namespace-cleared",{appId:s,count:f}),f},stats(){return{id:r,appId:s,windowId:p.windowId,active:d,...u(),quotaBytes:a,available:!!is()}},dispose(){return d?(d=!1,Cd.delete(r),eo("session-disposed",{id:r,appId:s}),!0):!1}};return Cd.set(r,p),t?.addCleanup(()=>p.dispose()),eo("session-created",p.stats()),p}function va(){let n=[...Cd.values()].map(e=>e.stats());return{activeSessions:n.length,entries:n.reduce((e,t)=>e+t.entries,0),bytes:n.reduce((e,t)=>e+t.bytes,0),sessions:n}}var Dt=new Map,If=10,Lf=0,_i=[],kd=()=>{for(let n=_i.length-1;n>=0;n--){let e=Dt.get(_i[n]);if(e&&!e.el.classList.contains("min"))return e}return null};function Df(){let n=kd();for(let e of Dt.values())e.el.classList.toggle("under",!!n&&e!==n)}var to=()=>{let n=window.__omniDesk;return n&&n.active()?n:null};function ux(){return document.getElementById("taskbar")}function ya(){let n=ux(),e=[...Dt.values()];if(n.hidden=e.length===0&&!Wr(),n.innerHTML="",Wr()){let i=document.createElement("button");i.className="start-btn",i.id="start-btn",i.innerHTML=Ke("home","mini")+"<span>"+l("Start")+"</span>",i.onclick=()=>hx(),n.appendChild(i)}for(let i of e){let s=document.createElement("button");s.className="task-item"+(i.el.classList.contains("min")?" min":""),s.innerHTML=`${Ke(i.appId,"mini")}<span>${l(i.titleKey)}</span>`,s.onclick=()=>{i.el.classList.contains("min")?(i.el.classList.remove("min"),ss(i)):i.el.classList.contains("focus")?(i.el.classList.add("min"),i.process?.setState("background","minimized"),ya()):ss(i)},n.appendChild(s)}let t=to();t&&t.sync()}function ss(n){n.el.style.zIndex=++If;let e=_i.indexOf(n.id);e>=0&&_i.splice(e,1),_i.push(n.id);for(let t of Dt.values())t!==n&&t.el.classList.contains("focus")&&(t.process?.setState("background","focus-changed"),t.el.classList.remove("focus"));n.el.classList.add("focus"),n.failed||(oa(n.appId,"focused",{windowId:n.id}),n.kernel?.setState("focused"),n.process?.setState("running","focused")),Df(),ya()}function Nf(){let n=kd();if(n){for(let e of Dt.values())e!==n&&(e.el.classList.remove("focus"),e.process?.active&&e.process.setState("background","focus-changed"));n.el.classList.add("focus"),n.failed||n.process?.setState("running","focus-restored")}Df(),ya()}function wt(){return[...Dt.values()]}function Xt(n){let e=Dt.get(n);e&&(e.el.classList.remove("min"),ss(e))}function Uf(){let n=[...Dt.values()];if(n.length<2)return;let e=n.findIndex(t=>t.el.classList.contains("focus"));Xt(n[(e+1)%n.length].id)}function qr(){let n=kd();n&&wi(n.id)}function hx(){document.dispatchEvent(new CustomEvent("omni:start"))}function An(){for(let n of[...Dt.values()])wi(n.id)}function wi(n){let e=Dt.get(n);if(!e)return;e.el.remove();try{e.resources?.dispose("window-closed")}catch(i){yi("resource-dispose",i)}try{e.kernel?.dispose("window-closed")}catch(i){yi("kernel-dispose",i)}try{e.process?.terminate("window-closed")}catch(i){yi("process-terminate",i)}Dt.delete(n),oa(e.appId,"closed",{windowId:n});let t=_i.indexOf(n);t>=0&&_i.splice(t,1),Nf()}function Pf(n,e,t,i,s){let r=e&&e.getBoundingClientRect&&e.getBoundingClientRect()||{left:0,top:0,width:window.innerWidth,height:window.innerHeight},o=Math.min(r.width||window.innerWidth,window.innerWidth),a=Math.min(r.height||window.innerHeight,window.innerHeight),d=e&&e.id==="screen"?52:8,c=e&&e.id==="screen"?48:8,u=8,m=Math.max(240,o-u*2),p=Math.max(200,a-d-c),h=Math.min(t,m),f=Math.min(i,p);n.style.width=h+"px",n.style.height=f+"px",e&&e.id==="screen"&&(n.style.left=u+Math.min(s%5*36,m-h)+"px",n.style.top=d+Math.min(s%4*30,p-f)+"px")}function Rd(){for(let n of Dt.values()){let e=n.el;if(e.classList.contains("sheet")||e.classList.contains("max"))continue;let i=e.parentElement.getBoundingClientRect(),s=Math.min(i.width,window.innerWidth),r=Math.min(i.height,window.innerHeight),o=Math.min(e.offsetWidth,Math.max(240,s-16)),a=Math.min(e.offsetHeight,Math.max(200,r-60));e.style.width=o+"px",e.style.height=a+"px";let d=parseFloat(e.style.left),c=parseFloat(e.style.top);isNaN(d)||(e.style.left=Math.max(0,Math.min(d,s-o-8))+"px"),isNaN(c)||(e.style.top=Math.max(0,Math.min(c,r-a-48))+"px")}}window.addEventListener("resize",()=>{clearTimeout(Rd._t),Rd._t=setTimeout(Rd,120)});function Ie(n,e={}){let i=window.__omni?.APPS?.[n];if(!i||typeof i.render!="function")return yi("app-open",new Error(`Unknown or invalid app: ${String(n||"")}`)),null;try{let _=JSON.parse(localStorage.getItem("omni.recentApps")||"[]").filter(b=>b.id!=="app:"+n);_.unshift({id:"app:"+n,kind:"app",ref:n,t:Date.now()}),localStorage.setItem("omni.recentApps",JSON.stringify(_.slice(0,8)))}catch{}for(let _ of Dt.values())if(_.appId===n&&!e.multi){_.el.classList.remove("min"),e.params&&_.refresh&&_.refresh(e.params),ss(_);return}let s="win"+ ++Lf,r=document.createElement("div");r.className="window focus",r.style.zIndex=++If;let o=Wr(),a=o?to():null;a?Pf(r,a.host(),760,520,0):o?Pf(r,document.getElementById("screen"),880,600,Lf):r.classList.add("sheet"),r.innerHTML=`
    <div class="titlebar">
      <span class="w-icon">${Ke(n,"mini")}</span>
      <span class="w-title">${l(i.nameKey)}</span>
      <span class="w-badge">${l("LOCAL")}</span>
      <span class="w-actions">
        <button class="w-min" title="${l("Minimize")}">\u2013</button>
        <button class="w-max" title="${l("Maximize")}">\u25A2</button>
        <button class="w-close" title="${l("Close")}">\u2715</button>
      </span>
    </div>
    <div class="w-body"></div>
    <div class="w-resize"></div>`,(a?a.host():document.getElementById("screen")).appendChild(r);let d=r.querySelector(".w-body"),c=mf(n,{id:`window-${s}`}),u=xf(n,s,c),m=wf(n,s,c),p=Ef(n,s,c),h=Rf(n,s,c),f=kf(n,s,c),y={id:s,appId:n,el:r,icon:i.icon,titleKey:i.nameKey,refresh:null,failed:!1,resources:c,kernel:u,permissions:m,process:p,memory:h,storage:f};try{y.refresh=i.render(d,e.params||{},{close:()=>wi(s),openApp:Ie,resources:c,kernel:u,permissions:m,process:p,memory:h,storage:f,onCleanup:_=>c.addCleanup(_),setBadge:_=>{let b=r.querySelector(".w-badge");b&&(b.textContent=String(_??""))}})}catch(_){yi(`app-render:${n}`,_),p.crash(_),c.dispose("render-failed"),u.dispose("render-failed"),y.failed=!0,d.textContent="This app could not be opened. Close it and try again.",d.setAttribute("role","alert")}if(!y.failed)try{af(d,n,l(i.nameKey),i.descKey?l(i.descKey):"")}catch{}Dt.set(s,y),_i.push(s),oa(n,y.failed?"error":"open",{windowId:s}),u.setState(y.failed?"error":"running"),a&&(a.onOpen(y),ss(y)),r.querySelector(".w-close").onclick=()=>wi(s),r.querySelector(".w-min").onclick=()=>{r.classList.add("min"),r.classList.remove("focus"),p.setState("background","minimized"),Nf()};let g=()=>{let _=to();_&&_.onMax?_.onMax(y):r.classList.toggle("max")};r.querySelector(".titlebar").ondblclick=_=>{!_.target.closest("button")&&Wr()&&g()},r.querySelector(".w-max").onclick=g,r.addEventListener("pointerdown",()=>ss(Dt.get(s)||y),!0),r.querySelector(".titlebar").addEventListener("pointerdown",_=>{if(r.classList.contains("sheet")||r.classList.contains("max")||_.target.closest("button"))return;let b=to();if(b&&b.noDrag)return;let A=b&&b.scale&&b.scale()||1,T=_.clientX,E=_.clientY,w=r.offsetLeft,M=r.offsetTop,S=N=>{r.style.left=(b&&b.scale?w+(N.clientX-T)/A:Math.max(0,w+N.clientX-T))+"px",r.style.top=(b&&b.scale?M+(N.clientY-E)/A:Math.max(44,M+N.clientY-E))+"px",b&&b.onMoved&&b.onMoved()},k=()=>{window.removeEventListener("pointermove",S),window.removeEventListener("pointerup",k)};window.addEventListener("pointermove",S),window.addEventListener("pointerup",k)}),r.querySelector(".w-resize").addEventListener("pointerdown",_=>{_.preventDefault();let b=to();if(b&&b.noDrag)return;let A=b&&b.scale&&b.scale()||1,T=r.offsetWidth,E=r.offsetHeight,w=_.clientX,M=_.clientY,S=N=>{r.style.width=Math.max(320,T+(N.clientX-w)/A)+"px",r.style.height=Math.max(220,E+(N.clientY-M)/A)+"px",b&&b.onMoved&&b.onMoved()},k=()=>{window.removeEventListener("pointermove",S),window.removeEventListener("pointerup",k)};window.addEventListener("pointermove",S),window.addEventListener("pointerup",k)}),ss(y)}function Of(){return[...Dt.values()].map(n=>({appId:n.appId,left:Number.parseFloat(n.el.style.left)||0,top:Number.parseFloat(n.el.style.top)||0,width:Number.parseFloat(n.el.style.width)||0,height:Number.parseFloat(n.el.style.height)||0,minimized:n.el.classList.contains("min"),maximized:n.el.classList.contains("max")}))}function $f(n,e={}){if(!Array.isArray(n))return{ok:!1,reason:"invalid-window-snapshot",restored:0};let t=Math.max(0,Math.min(20,Number(e.limit)||10)),i=0;for(let s of n.slice(0,t)){if(!s||typeof s.appId!="string"||!window.__omni?.APPS?.[s.appId])continue;let r=Ie(s.appId);if(!r)continue;let o=(a,d,c,u)=>Number.isFinite(a)?Math.max(c,Math.min(u,a)):d;Number.isFinite(s.width)&&s.width>=240&&(r.el.style.width=`${o(s.width,760,240,Math.max(240,window.innerWidth))}px`),Number.isFinite(s.height)&&s.height>=200&&(r.el.style.height=`${o(s.height,520,200,Math.max(200,window.innerHeight))}px`),Number.isFinite(s.left)&&(r.el.style.left=`${o(s.left,8,0,Math.max(0,window.innerWidth-80))}px`),Number.isFinite(s.top)&&(r.el.style.top=`${o(s.top,52,0,Math.max(0,window.innerHeight-80))}px`),s.maximized&&r.el.classList.add("max"),s.minimized&&(r.el.classList.add("min"),r.el.classList.remove("focus")),i++}return ya(),{ok:!0,restored:i}}Oe();qe();Oe();qe();var px="Google|google.com;YouTube|youtube.com;Facebook|facebook.com;Instagram|instagram.com;WhatsApp Web|web.whatsapp.com;X Twitter|x.com;TikTok|tiktok.com;Wikipedia|wikipedia.org;Reddit|reddit.com;Amazon|amazon.com;Netflix|netflix.com;LinkedIn|linkedin.com;GitHub|github.com;Gmail|mail.google.com;Google Maps|maps.google.com;Google Drive|drive.google.com;Google Translate|translate.google.com;Bing|bing.com;DuckDuckGo|duckduckgo.com;Yahoo|yahoo.com;Twitch|twitch.tv;Discord|discord.com;Telegram|web.telegram.org;Snapchat|snapchat.com;Pinterest|pinterest.com;Spotify|spotify.com;SoundCloud|soundcloud.com;Apple|apple.com;Microsoft|microsoft.com;Outlook|outlook.com;Office|office.com;Zoom|zoom.us;Dropbox|dropbox.com;Notion|notion.so;Stack Overflow|stackoverflow.com;MDN Web Docs|developer.mozilla.org;npm|npmjs.com;Cloudflare|cloudflare.com;ChatGPT|chatgpt.com;Claude|claude.ai;Gemini|gemini.google.com;Perplexity|perplexity.ai;Hugging Face|huggingface.co;Medium|medium.com;Quora|quora.com;Wikipedia Arabic|ar.wikipedia.org;Aljazeera|aljazeera.com;Al Jazeera Arabic|aljazeera.net;BBC|bbc.com;CNN|cnn.com;Reuters|reuters.com;The Guardian|theguardian.com;New York Times|nytimes.com;Youm7|youm7.com;Masrawy|masrawy.com;Al Ahram|ahram.org.eg;Filgoal|filgoal.com;Kooora|kooora.com;Yallakora|yallakora.com;Shahid|shahid.mbc.net;Watch It|watchit.com;Anghami|anghami.com;Noon|noon.com;Jumia|jumia.com.eg;OLX Egypt|olx.com.eg;Souq|souq.com;AliExpress|aliexpress.com;eBay|ebay.com;Etsy|etsy.com;Shopify|shopify.com;PayPal|paypal.com;Booking|booking.com;Airbnb|airbnb.com;Uber|uber.com;Google Scholar|scholar.google.com;Khan Academy|khanacademy.org;Coursera|coursera.org;Udemy|udemy.com;edX|edx.org;Duolingo|duolingo.com;Canva|canva.com;Figma|figma.com;Pexels|pexels.com;Unsplash|unsplash.com;Archive|archive.org;Weather|weather.com;Open Meteo|open-meteo.com;Google News|news.google.com;Steam|store.steampowered.com;Epic Games|epicgames.com;Roblox|roblox.com;Minecraft|minecraft.net;IMDb|imdb.com;Goodreads|goodreads.com;Aladhan|aladhan.com;Islamweb|islamweb.net;Quran|quran.com;Sunnah|sunnah.com;Wolfram Alpha|wolframalpha.com;Desmos|desmos.com;GeoGebra|geogebra.org;Replit|replit.com;CodePen|codepen.io;Vercel|vercel.com;Pages Cloudflare|pages.dev;Python|python.org;Node.js|nodejs.org;Android|android.com;Chrome Web Store|chromewebstore.google.com;Mozilla|mozilla.org",fx=px.split(";").map(n=>{let[e,t]=n.split("|");return{name:e,host:t,url:"https://"+t}});function Bf(n){if(!/^https?:\/\//.test(n))return;let e=(L.get("webHist",[])||[]).filter(t=>t.url!==n);e.unshift({url:n,t:Date.now()}),L.set("webHist",e.slice(0,40))}var Ff=n=>{try{return new URL(n).host.replace(/^www\./,"")}catch{return n}};function zf(n,e=7){if(n=(n||"").trim().toLowerCase(),!n||n.startsWith("omni:"))return[];let t=[],i=new Set,s=d=>{i.has(d.address)||(i.add(d.address),t.push(d))};/^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(n)&&s({type:"site",title:n.replace(/^https?:\/\//,""),icon:"\u{1F310}",address:/^https?:/.test(n)?n:"https://"+n,sub:n});let o=(d,c)=>{let u=d.toLowerCase(),m=c.toLowerCase();return u.startsWith(n)||m.startsWith(n)||m.replace(/^www\./,"").startsWith(n)?0:u.split(" ").some(p=>p.startsWith(n))?1:n.length>=2&&(u.includes(n)||m.includes(n))?2:9};return[...(L.get("webHist",[])||[]).map(d=>({name:Ff(d.url),host:Ff(d.url),url:d.url,hist:!0})),...fx].map(d=>({s:d,k:o(d.name,d.host)})).filter(d=>d.k<9).sort((d,c)=>d.k-c.k).forEach(({s:d})=>s({type:"site",title:d.name===d.host?d.host:d.name+"  \xB7  "+d.host,icon:d.hist?"\u{1F558}":"\u{1F310}",address:d.url})),t.slice(0,e)}function Hf(n){return n=(n||"").trim(),!n||n.startsWith("omni:")?null:{type:"web",title:l("Search the web for")+" "+n,icon:"\u{1F50E}",address:"https://duckduckgo.com/?q="+encodeURIComponent(n)}}qe();Oe();qe();js();var mx="https://omniverse-api.aethongroup.workers.dev",gx={"&":"\uFF06","<":"\u2039",">":"\u203A",'"':"\u201D","'":"\u2019","`":"\u02CB"};function Ld(n){if(typeof n=="string")return n.replace(/[&<>"'`]/g,e=>gx[e]);if(Array.isArray(n))return n.map(Ld);if(n&&typeof n=="object"){let e={};for(let t in n)e[t]=t==="key"?n[t]:Ld(n[t]);return e}return n}function dn(n){return String(n??"").replace(/[&<>"'`]/g,e=>"&#"+e.charCodeAt(0)+";")}async function os(n,e={}){try{let i=await(await fetch(mx+n,{method:e.method||"GET",headers:e.body?{"Content-Type":"application/json"}:void 0,body:e.body?JSON.stringify(e.body).replace(/cortex:\/\//g,"omni://"):void 0})).json();return Ld(JSON.parse(JSON.stringify(i).replace(/omni:\/\//g,"cortex://")))}catch{return{ok:!1,error:"offline"}}}function Yt(){return L.get("netkey",null)}async function Pd(n,e){let t=await os("/identity/register",{method:"POST",body:{name:n,handle:e}});return t.ok&&t.key?(L.set("netkey",{handle:t.identity.handle,key:t.key}),bi({app:"Network",icon:"\u{1FAAA}",titleKey:"Identity registered",bodyKey:"Your handle now resolves on the Network."})):t.error==="handle_taken"&&bi({app:"Network",icon:"\u{1FAAA}",titleKey:"Handle already taken",bodyKey:"This handle is registered on the network; your identity stays local."}),t}var _a=new Map;async function Tn(n){let e=Yt();if(!e)return{ok:!1,error:"no_network_identity"};let t=n.address||"";if(_a.has(t))return _a.get(t);let i=t.split("/").pop(),s=(async()=>{let r=await os("/worlds/publish",{method:"POST",body:{handle:e.handle,key:e.key,world:{name:n.name,slug:i,kind:n.kind||"community",desc:n.desc||""}}});return r.ok?bi({app:"Network",icon:"\u{1F30D}",titleKey:"Space published",bodyKey:"Your space is listed in the shared Network directory."}):bi({app:"Network",icon:"\u{1F30D}",titleKey:"Publish pending",bodyKey:"Saved on this device; the network was unreachable. It will retry on the next edit."}),r})();return _a.set(t,s),s.finally(()=>setTimeout(()=>_a.delete(t),3e3)),s}async function so(n){let e=Yt();if(!e)return{ok:!1,error:"no_network_identity"};let t=await os("/worlds/delete",{method:"POST",body:{handle:e.handle,key:e.key,address:n}});return t.ok&&bi({app:"Network",icon:"\u{1F5D1}",titleKey:"Space removed",bodyKey:"Your space was removed from the shared directory."}),t}async function Js(){let n=await os("/worlds");return n.ok?n.worlds:null}async function Xf(n,e){let t=await os(`/worlds/${n}/${e}`);return t.ok?t.world:null}async function Yf(n){let e=await os(`/identity/${n}`);return e.ok?e:null}async function Kf(n){let e=await os("/worlds/visit",{method:"POST",body:{address:n}});return e.ok?e.visits:null}var vx=[{id:"plaza",name:"Genesis Plaza",nameKey:"Genesis Plaza",kind:"community",address:"cortex://world/aethon/genesis-plaza",descKey:"The first public square of CORTEX. A starting point for explorers.",demo:!0},{id:"campus",name:"DATUM Campus",nameKey:"DATUM Campus",kind:"education",address:"cortex://world/aethon/campus",descKey:"Education world demo: lecture halls and labs will live here.",demo:!0},{id:"souk",name:"Digital Souk",nameKey:"Digital Souk",kind:"commerce",address:"cortex://world/aethon/digital-souk",descKey:"Commerce world demo: storefronts and market stalls. Trading is not enabled.",demo:!0}];function Tt(n){return n?n.nameKey?l(n.nameKey):n.name:""}function Si(){return[...vx,...L.get("worlds",[])]}function yx(n){return(n||"world").toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/gi,"-").replace(/^-+|-+$/g,"").slice(0,40)||"world"}function wa({name:n,template:e,desc:t,nameKey:i}){let s=L.get("identity",null),r=s?s.handle:"guest",o=L.get("worlds",[]),a={id:"w"+Date.now().toString(36),name:n,template:e,kind:e,desc:t||"",...i?{nameKey:i}:{},address:`cortex://world/${r}/${yx(n)}`,created:Date.now(),local:!0,layout:[]};return o.push(a),L.set("worlds",o),s&&Tn(a),a}function jf(n){let e=L.get("worlds",[]).find(t=>t.id===n);L.set("worlds",L.get("worlds",[]).filter(t=>t.id!==n)),L.set("recentWorlds",L.get("recentWorlds",[]).filter(t=>t!==n)),e&&so(e.address)}function Id(n){return Si().find(e=>e.id===n)||null}function Dd(n,e){let t=L.get("worlds",[]),i=t.findIndex(s=>s.id===n);return i===-1?null:(t[i]={...t[i],...e},L.set("worlds",t),L.get("identity",null)&&Tn(t[i]),t[i])}function Jf(){let n=L.get("recentWorlds",[]),e=Si();return n.map(t=>e.find(i=>i.id===t)).filter(Boolean).slice(0,6)}function ba(n){let e=L.get("recentWorlds",[]).filter(i=>i!==n);e.unshift(n),L.set("recentWorlds",e.slice(0,10));let t=Id(n);if(t){let i=L.get("visits",{});i[t.address]=(i[t.address]||0)+1,L.set("visits",i)}}function Zf(n){return(L.get("visits",{})||{})[n]||0}function ro(n){if(n&&(n=n.replace(/^omni:\/\//,"cortex://")),!n||!n.startsWith("cortex://"))return null;let t=n.slice(9).split("/").filter(Boolean);if(!t.length||t[0]==="home"||t[0]==="start")return{type:"home"};if(t[0]==="app"&&t[1])return{type:"app",app:t[1]};if(t[0]==="world"){let i=Si().find(s=>s.address===n);return i?{type:"world",world:i}:{type:"missing",address:n}}if(t[0]==="user"){let i=L.get("identity",null);return i&&t[1]===i.handle?{type:"user",user:i}:{type:"user-missing",address:n}}return{type:"missing",address:n}}function un(n){if(n=(n||"").trim().toLowerCase(),!n)return[];let e=[],{APPS:t}=window.__omni||{};if(t)for(let[r,o]of Object.entries(t)){let a=l(o.nameKey);(a.toLowerCase().includes(n)||o.nameKey.toLowerCase().includes(n))&&e.push({type:"app",id:r,title:a,icon:o.icon,address:`cortex://app/${r}`})}for(let r of Si()){let o=Tt(r);(r.name.toLowerCase().includes(n)||o.toLowerCase().includes(n)||r.address.includes(n))&&e.push({type:"world",id:r.id,title:o,icon:"\u{1F30D}",address:r.address})}for(let r of L.get("files",[])||[])(r.name.toLowerCase().includes(n)||(r.content||"").toLowerCase().includes(n))&&e.push({type:"file",id:r.id,title:r.name,icon:r.folder?"\u{1F4C1}":"\u{1F4C4}",address:"cortex://app/files"});if("cortex://".startsWith(n)||n.startsWith("omni:")){let r=ro(n.startsWith("cortex://")?n:null);r&&r.type!=="missing"&&e.unshift({type:"address",title:n,icon:"\u{1F517}",address:n})}let i=zf(n,6),s=Hf(n);return[...e.filter(r=>r.type==="address"),...e.filter(r=>r.type!=="address").slice(0,10),...i,...s?[s]:[]].slice(0,22)}Oe();qe();var Mi=[],Qf=!1;function It(){let n=window.OmniNative;return!!(n&&typeof n.listApps=="function")}function tm(n){return n?/^(data:|https?:|blob:)/.test(n)?n:"data:image/png;base64,"+n:""}async function nm(){if(!It())return Mi=[],Qf=!0,Mi;try{let n=window.OmniNative.listApps();n&&typeof n.then=="function"&&(n=await n),typeof n=="string"&&(n=JSON.parse(n)),Mi=(Array.isArray(n)?n:[]).map(e=>({pkg:String(e&&(e.package||e.pkg)||""),label:String(e&&e.label||e&&(e.package||e.pkg)||""),icon:tm(e&&e.icon),system:!!(e&&e.system)})).filter(e=>e.pkg&&e.pkg!=="com.aethon.omniverse").sort((e,t)=>e.label.localeCompare(t.label))}catch{Mi=[]}return Qf=!0,Mi}function Zn(){return Mi}function hn(n){try{let e=JSON.parse(localStorage.getItem("omni.recentApps")||"[]").filter(t=>t.id!=="pkg:"+n);e.unshift({id:"pkg:"+n,kind:"pkg",ref:n,t:Date.now()}),localStorage.setItem("omni.recentApps",JSON.stringify(e.slice(0,8)))}catch{}try{window.OmniNative.launch(n)}catch{}}var Ma=new Map;function xx(n){if(Ma.has(n))return Ma.get(n);let e="";try{e=tm(window.OmniNative.getIcon(n,128))}catch{}return Ma.set(n,e),e}function _x(n){try{window.OmniNative.uninstall(n)}catch{}}function ao(){try{return window.OmniNative.openHomeSettings()}catch{return!1}}function Ea(){try{return!!window.OmniNative.isLauncher()}catch{return!1}}function em(n){try{window.OmniNative.appInfo(n)}catch{}}function Aa(n){let e=n.trim().toLowerCase();return e?Mi.filter(t=>t.label.toLowerCase().includes(e)||t.pkg.toLowerCase().includes(e)).slice(0,12):[]}function oo(){try{let n=JSON.parse(localStorage.getItem("omni:pinned")||"[]");return Array.isArray(n)?n:[]}catch{return[]}}function wx(n){try{localStorage.setItem("omni:pinned",JSON.stringify(n))}catch{}document.dispatchEvent(new CustomEvent("omni:pins"))}function as(n){let e=`<span class="nt-fallback">${n.label.slice(0,1).toUpperCase().replace(/[<>&"]/g,"")}</span>`;return`<button class="app-icon native" data-pkg="${n.pkg}"><span class="itile nt">${e}</span><span class="ai-name"></span></button>`}var Sa=null;function bx(n,e){let t=n.querySelector(".itile"),i=()=>{let s=e.icon||xx(e.pkg);s&&(t.innerHTML=`<img src="${s}" alt="" decoding="async">`)};if(e.icon||Ma.has(e.pkg)||!("IntersectionObserver"in window))return i();Sa||(Sa=new IntersectionObserver(s=>s.forEach(r=>{r.isIntersecting&&(Sa.unobserve(r.target),r.target.__apply&&r.target.__apply())}),{rootMargin:"200px"})),n.__apply=i,Sa.observe(n)}function Zs(n,e,t){let i=t&&t.custom;n.querySelectorAll(".app-icon.native").forEach(s=>{let r=Mi.find(u=>u.pkg===s.dataset.pkg);if(!r||(s.querySelector(".ai-name").textContent=r.label,bx(s,r),i&&s.closest(i)))return;let o=null,a=!1,d=()=>{a=!1,o=setTimeout(()=>{a=!0,Nd(r,s)},550)},c=()=>clearTimeout(o);s.addEventListener("pointerdown",d),s.addEventListener("pointerup",c),s.addEventListener("pointerleave",c),s.addEventListener("pointercancel",c),s.addEventListener("contextmenu",u=>{u.preventDefault()}),s.addEventListener("click",()=>{a||hn(r.pkg)})})}function Nd(n,e){let{t}=window.__omni,{openIconMenu:i,openAppInfo:s,buildLabel:r}=window.__omni.iconMenu,o=oo().includes(n.pkg),a=n.label||n.pkg,d=`<span class="nt-fallback">${String(a).slice(0,1).toUpperCase().replace(/[<>&"]/g,"")}</span>`;i(e,[{a:"open",icon:"open",label:t("Open"),run:()=>hn(n.pkg)},{a:"info",icon:"info",label:t("App info"),run:()=>s({name:a,iconHtml:d,kind:t("Phone app"),desc:"",rows:[[t("Package"),n.pkg],[t("Version"),r()]],actions:[{a:"open",label:t("Open"),kind:"cta",run:()=>hn(n.pkg)},{a:"sysinfo",label:t("System app info"),run:()=>em(n.pkg)}]})},{sep:!0},{a:"pin",icon:o?"hide":"show",label:t(o?"Remove from home":"Add to home"),run:()=>wx(o?oo().filter(c=>c!==n.pkg):[...oo(),n.pkg])},{sep:!0},{a:"sysinfo",icon:"info",label:t("System app info"),run:()=>em(n.pkg)},{a:"un",icon:"trash",danger:!0,label:t("Uninstall"),run:()=>_x(n.pkg)}])}function lo(){let n=window.OmniNative;return!!(n&&typeof n.listDir=="function")}function Ta(){try{return!!window.OmniNative.hasAllFilesAccess()}catch{return!1}}function co(){try{return window.OmniNative.requestAllFilesAccess()}catch{return!1}}function im(){try{return window.OmniNative.storageRoot()||"/storage/emulated/0"}catch{return"/storage/emulated/0"}}function sm(n){try{let e=window.OmniNative.listDir(n||"");if(!e)return null;let t=typeof e=="string"?JSON.parse(e):e;return Array.isArray(t)?t:null}catch{return null}}qe();qe();var Sx="omni-walls",Ud="photos",Ei=new Map,Ca=null,Mx=()=>new Promise((n,e)=>{if(Ca)return n(Ca);let t=indexedDB.open(Sx,1);t.onupgradeneeded=()=>t.result.createObjectStore(Ud,{keyPath:"id"}),t.onsuccess=()=>{Ca=t.result,n(Ca)},t.onerror=()=>e(t.error)}),Ra=async(n,e)=>{let t=await Mx();return new Promise((i,s)=>{let r=t.transaction(Ud,n),o=e(r.objectStore(Ud));r.oncomplete=()=>i(o&&o.result),r.onerror=()=>s(r.error)})},rm=n=>{Ei.set(n.id,{...n,url:URL.createObjectURL(n.blob)})},om=n=>({id:n.id,blob:n.blob,fit:n.fit,zoom:n.zoom,x:n.x,y:n.y,w:n.w,h:n.h}),Ex=async n=>(await fetch(n)).blob();async function am(){try{(await Ra("readonly",t=>t.getAll())||[]).forEach(rm);let e=L.get("myWalls",null);if(e&&e.length){let t={};for(let s=0;s<e.length;s++){let r=await Ex(e[s]),o=await cm(r);t["my:"+s]="my:"+o.id}L.set("myWalls",[]);let i=L.get("wallpaper","");t[i]&&L.set("wallpaper",t[i])}}catch{}}var ls=()=>[...Ei.values()].sort((n,e)=>n.id-e.id),uo=n=>Ei.get(+n);async function lm(n,e=1600){let t=await(window.createImageBitmap?createImageBitmap(n).catch(()=>null):null),i,s,r;t?(i=t.width,s=t.height,r=t):(r=await new Promise((c,u)=>{let m=new Image,p=URL.createObjectURL(n);m.onload=()=>{URL.revokeObjectURL(p),c(m)},m.onerror=u,m.src=p}),i=r.naturalWidth,s=r.naturalHeight);let o=Math.min(1,e/Math.max(i,s)),a=document.createElement("canvas");return a.width=Math.max(1,Math.round(i*o)),a.height=Math.max(1,Math.round(s*o)),a.getContext("2d").drawImage(r,0,0,a.width,a.height),{blob:await new Promise(c=>a.toBlob(c,"image/jpeg",.85)),w:a.width,h:a.height}}async function cm(n,e){let t=e&&e.w,i=e&&e.h;if(!t){let o=await lm(n);n=o.blob,t=o.w,i=o.h}let s=ls().reduce((o,a)=>Math.max(o,a.id),0)+1,r={id:s,blob:n,fit:"cover",zoom:100,x:50,y:50,w:t,h:i};return await Ra("readwrite",o=>o.put(om(r))),rm(r),Ei.get(s)}async function dm(n){let e=await lm(n);return cm(e.blob,e)}async function Od(n,e){let t=Ei.get(+n);t&&(Object.assign(t,e),await Ra("readwrite",i=>i.put(om(t))))}async function $d(n){let e=Ei.get(+n);if(!e)return;URL.revokeObjectURL(e.url),Ei.delete(+n),await Ra("readwrite",s=>s.delete(+n));let t="my:"+n;L.get("wallpaper","")===t&&L.set("wallpaper","aurora");let i=L.get("pageWallMap",{})||{};Object.keys(i).forEach(s=>{i[s]===t&&delete i[s]}),L.set("pageWallMap",i)}async function um(){for(let n of ls())await $d(n.id)}function ka(n,e,t){let i=Ei.get(+n);if(!i)return"";e=e||window.innerWidth,t=t||window.innerHeight;let s=`${i.x}% ${i.y}%`;if(i.fit==="contain")return`url("${i.url}") ${s}/contain no-repeat, #05070f`;let r=Math.max(e/i.w,t/i.h)*(i.zoom/100);return`url("${i.url}") ${s}/${Math.round(i.w*r)}px ${Math.round(i.h*r)}px no-repeat, #05070f`}var Cn=(n,e,t)=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${n} ${e}' preserveAspectRatio='xMidYMid slice'>${t}</svg>`)}") center/cover no-repeat`;function La(n){let e=n;return()=>(e=e*16807%2147483647)/2147483647}var Ai=(n,e,t,i=0,s=1)=>`<linearGradient id='${n}' x1='0' y1='0' x2='${i}' y2='${s}'><stop offset='0' stop-color='${e}'/><stop offset='1' stop-color='${t}'/></linearGradient>`;function Fd(n,e,t){let i=La(t),s=360,r=640,o=7,a=12,d=[];for(let u=0;u<=a;u++){d.push([]);for(let m=0;m<=o;m++)d[u].push([m*s/o+(m&&m<o?(i()-.5)*40:0),u*r/a+(u&&u<a?(i()-.5)*40:0)])}let c=`<defs>${Ai("g",n,e,1,1)}</defs><rect width='${s}' height='${r}' fill='url(#g)'/>`;for(let u=0;u<a;u++)for(let m=0;m<o;m++){let p=d[u][m],h=d[u][m+1],f=d[u+1][m],y=d[u+1][m+1];c+=`<polygon points='${p} ${h} ${f}' fill='#fff' fill-opacity='${(i()*.14).toFixed(3)}'/><polygon points='${h} ${y} ${f}' fill='#000' fill-opacity='${(i()*.16).toFixed(3)}'/>`}return Cn(s,r,c)}function hm(n,e,t){let i=`<defs>${Ai("g",n,e)}</defs><rect width='360' height='640' fill='url(#g)'/>`;for(let s=0;s<6;s++){let r=300+s*55;i+=`<path d='M0 ${r} C 90 ${r-50} 180 ${r+50} 270 ${r-10} S 340 ${r-30} 360 ${r} V640 H0Z' fill='${t}' fill-opacity='${(.12+s*.08).toFixed(2)}'/>`}return Cn(360,640,i)}function Bd(n,e,t,i){let s=`<defs>${Ai("g",n,e)}</defs><rect width='360' height='640' fill='url(#g)'/><circle cx='250' cy='250' r='30' fill='${i}' fill-opacity='.75'/>`,r=[t[0],t[1],t[2]],o=La(7);return r.forEach((a,d)=>{let c=`M0 640 L0 ${380+d*70}`,u=0;for(;u<360;)u+=40+o()*40,c+=` L${u.toFixed(0)} ${(330+d*70+o()*90-40).toFixed(0)}`;c+=" L360 640Z",s+=`<path d='${c}' fill='${a}'/>`}),Cn(360,640,s)}function pm(n,e,t,i){let s=La(11),r=`<defs>${Ai("g",n,e)}</defs><rect width='360' height='640' fill='url(#g)'/>`;for(let a=0;a<40;a++)r+=`<circle cx='${s()*360}' cy='${s()*300}' r='${(s()*1.3).toFixed(1)}' fill='#fff' fill-opacity='${(.3+s()*.6).toFixed(2)}'/>`;let o=0;for(;o<360;){let a=22+s()*34,d=120+s()*260;r+=`<rect x='${o}' y='${640-d}' width='${a}' height='${d}' fill='${t}'/>`;for(let c=640-d+10;c<630;c+=14)for(let u=o+5;u<o+a-6;u+=9)s()>.55&&(r+=`<rect x='${u}' y='${c}' width='4' height='6' fill='${i}' fill-opacity='.85'/>`);o+=a+2}return Cn(360,640,r)}function fm(n,e,t){let i=`<defs>${Ai("g",n,e,1,1)}</defs><rect width='360' height='640' fill='url(#g)'/>`,s=34,r=s*Math.sqrt(3);for(let o=-1;o<22;o++)for(let a=-1;a<9;a++){let d=a*s*1.5,u=o*r/2+(a%2?r/2:0)*0+(a%2?r/2:0);i+=`<polygon points='${[0,1,2,3,4,5].map(m=>(d+s*.92*Math.cos(m*Math.PI/3)).toFixed(1)+","+(u+o*r/2*0+s*.92*Math.sin(m*Math.PI/3)).toFixed(1)).join(" ")}' fill='none' stroke='${t}' stroke-opacity='.18'/>`}return Cn(360,640,i)}function Ax(){let n=`<defs>${Ai("g","#0d5a2a","#063d1c")}<radialGradient id='f' cx='.5' cy='0' r='.9'><stop offset='0' stop-color='#fff' stop-opacity='.35'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;for(let e=0;e<12;e++)e%2&&(n+=`<rect y='${e*53.3}' width='360' height='53.3' fill='#fff' fill-opacity='.05'/>`);return n+="<g fill='none' stroke='#fff' stroke-opacity='.55' stroke-width='2'><rect x='24' y='40' width='312' height='560'/><path d='M24 320H336'/><circle cx='180' cy='320' r='54'/><rect x='95' y='40' width='170' height='70'/><rect x='95' y='530' width='170' height='70'/></g><rect width='360' height='640' fill='url(#f)'/>",Cn(360,640,n)}function Tx(){let n=`<defs>${Ai("g","#12040a","#3a0a18")}<linearGradient id='b' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#ff2d55'/><stop offset='1' stop-color='#9b0f2b'/></linearGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;n+="<polygon points='0,120 360,0 360,140 0,260' fill='url(#b)' fill-opacity='.9'/><polygon points='0,300 360,180 360,230 0,350' fill='#fff' fill-opacity='.9'/><polygon points='0,380 360,260 360,420 0,540' fill='url(#b)' fill-opacity='.55'/>";for(let e=0;e<5;e++)n+=`<polygon points='${40+e*70},0 ${e*70},640 ${80+e*70},640' fill='#fff' fill-opacity='.03'/>`;return Cn(360,640,n)}function mm(n,e,t){let i=`<defs><radialGradient id='g' cx='.5' cy='.35' r='.9'><stop offset='0' stop-color='${n}'/><stop offset='1' stop-color='${e}'/></radialGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;for(let s=0;s<18;s++){let r=s*Math.PI/9,o=r+.1;i+=`<polygon points='180,224 ${180+900*Math.cos(r)},${224+900*Math.sin(r)} ${180+900*Math.cos(o)},${224+900*Math.sin(o)}' fill='${t}' fill-opacity='.1'/>`}return Cn(360,640,i)}function gm(n,e){let t=La(5),i=`<defs><radialGradient id='n1' cx='.3' cy='.3' r='.6'><stop offset='0' stop-color='${n}' stop-opacity='.7'/><stop offset='1' stop-color='${n}' stop-opacity='0'/></radialGradient><radialGradient id='n2' cx='.75' cy='.7' r='.6'><stop offset='0' stop-color='${e}' stop-opacity='.6'/><stop offset='1' stop-color='${e}' stop-opacity='0'/></radialGradient></defs><rect width='360' height='640' fill='#05030f'/><rect width='360' height='640' fill='url(#n1)'/><rect width='360' height='640' fill='url(#n2)'/>`;for(let s=0;s<110;s++)i+=`<circle cx='${(t()*360).toFixed(0)}' cy='${(t()*640).toFixed(0)}' r='${(t()*1.4+.2).toFixed(1)}' fill='#fff' fill-opacity='${(.3+t()*.7).toFixed(2)}'/>`;return Cn(360,640,i)}function Cx(){let n=`<defs>${Ai("g","#1a0638","#ff2e93")}</defs><rect width='360' height='640' fill='url(#g)'/><circle cx='180' cy='330' r='90' fill='#ffd25b' fill-opacity='.9'/><rect y='400' width='360' height='240' fill='#12031f'/>`;for(let e=0;e<14;e++)n+=`<path d='M${180+(e-7)*8} 400 L${180+(e-7)*90} 640' stroke='#ff5bd1' stroke-opacity='.7'/>`;for(let e=1;e<9;e++)n+=`<path d='M0 ${400+e*e*3.7} H360' stroke='#ff5bd1' stroke-opacity='.6'/>`;return Cn(360,640,n)}var Qs=(n,e,t,i)=>`radial-gradient(60% 45% at 15% 10%, ${n}, transparent 70%), radial-gradient(55% 40% at 90% 25%, ${e}, transparent 70%), radial-gradient(60% 45% at 20% 95%, ${t}, transparent 70%), radial-gradient(50% 40% at 95% 90%, ${i}, transparent 70%), #0a0a14`,cs=[["mesh-sunrise","Sunrise mesh","Gradients",Qs("#ff9a5b","#ff4f81","#6a3cff","#ffd25b")],["mesh-lagoon","Lagoon mesh","Gradients",Qs("#00d4ff","#2a6bff","#00c9a7","#7a4bff")],["mesh-orchid","Orchid mesh","Gradients",Qs("#c04bff","#ff6fa8","#3c3cff","#00d4ff")],["mesh-ember","Ember mesh","Gradients",Qs("#ff3d00","#ffb300","#8e0e2c","#ff6f00")],["mesh-mint","Mint mesh","Gradients",Qs("#2fe0b4","#9bff7a","#0b8fd6","#00b894")],["mesh-night","Night mesh","Gradients",Qs("#1f2a7a","#5b2a86","#0b4d6b","#2a1a5e")],["poly-blue","Low poly blue","Geometric",Fd("#0a3a8a","#14c8b4",3)],["poly-rose","Low poly rose","Geometric",Fd("#8a0a4a","#ff7a45",9)],["poly-violet","Low poly violet","Geometric",Fd("#2a0a6a","#c04bff",21)],["hex-cyan","Hex grid","Geometric",fm("#04152e","#0a6cff","#7fdcff")],["hex-gold","Hex gold","Geometric",fm("#1a1205","#8a5a00","#ffd25b")],["waves-blue","Waves","Geometric",hm("#0a2a6a","#14c8b4","#fff")],["waves-sunset","Sunset waves","Geometric",hm("#4a0a5a","#ff7a45","#fff")],["mount-dusk","Mountains dusk","Landscapes",Bd("#2a1a5e","#ff7a8a",["#4a2a6a","#2a1a4a","#150a2a"],"#ffd9a0")],["mount-ice","Mountains ice","Landscapes",Bd("#0a2a5a","#9fd8ff",["#5a86b8","#2e5a8a","#12304f"],"#fff")],["dunes","Desert","Landscapes",Bd("#3a1a0a","#ffb347",["#c8742a","#8a4a1a","#4a2a0a"],"#fff2c0")],["city-night","City night","Landscapes",pm("#0a0a2a","#3a1a6a","#0a0a1a","#ffd25b")],["city-cyan","City neon","Landscapes",pm("#02121f","#0a4a6a","#03080f","#7fffff")],["pitch","Match night pitch","Sports",Ax()],["arena","Arena (red and white)","Sports",Tx()],["victory","Victory rays","Sports",mm("#ffcf4d","#4a2a00","#fff")],["rays-blue","Blue rays","Sports",mm("#4aa8ff","#031a3a","#fff")],["nebula","Nebula","Space",gm("#7a4bff","#ff4f81")],["nebula-blue","Deep nebula","Space",gm("#0a6cff","#00d4ff")],["galaxy","Galaxy","Space","conic-gradient(from 200deg at 50% 45%, #05030f, #3a1a8a, #ff4f81, #05030f 40%, #0a6cff, #05030f)"],["synth","Synthwave","Retro",Cx()],["stripes","Diagonal stripes","Retro","repeating-linear-gradient(135deg, #14c8b4 0 40px, #0a6cff 40px 80px, #7a4bff 80px 120px)"]];function vm(){return[...cs.map(n=>n[0]),...ls().map(n=>"my:"+n.id)]}function Rn(n){if(typeof n=="string"&&n.startsWith("my:"))return ka(n.slice(3));let e=cs.find(t=>t[0]===n);return e?e[3]:""}var rn={name:"Cairo",country:"Egypt",lat:30.0444,lon:31.2357},Rx=n=>n===0?"Clear":n<=3?"Partly cloudy":n<=48?"Fog":n<=67?"Rain":n<=77?"Snow":n<=82?"Showers":"Storm";function zd(){try{return[Jn()]}catch{return[]}}async function Vd(n,e,t,i){try{let o=JSON.parse(localStorage.getItem(n)||"null");if(o&&Date.now()-o.t<e)return o.v}catch{}let s=await fetch(t);if(!s.ok)throw 0;let r=i(await s.json());try{localStorage.setItem(n,JSON.stringify({t:Date.now(),v:r}))}catch{}return r}var Hd=[{k:"tv",g:"linear-gradient(120deg,#3b0a2a,#b51f66 60%,#ff5b7a)",h:"TV",s:"Play your own playlist and zap with the remote.",b:"Open TV",app:"tv"},{k:"world",g:"linear-gradient(120deg,#3a0f5c,#a3194b 60%,#ff7a45)",h:"Enter the 3D World",s:"Walk through shared spaces built by people.",b:"Open World",app:"world"},{k:"identity",g:"linear-gradient(120deg,#06214a,#0a6cff 65%,#00d4ff)",h:"Your CORTEX identity",s:"One handle that works across CORTEX.",b:"Open Identity",app:"identity"},{k:"creator",g:"linear-gradient(120deg,#0b3b2c,#1f8a5b 60%,#c6f56a)",h:"Create your own space",s:"Build and publish a world from this screen.",b:"Open Creator",app:"creator"}];function ym(n){let{APPS:e}=window.__omni,t=new Date,i=["tv","browser","world","files","creator","market","identity","store","settings"].filter(f=>e[f]),s=[["prayer","Prayer times","moon"],["play",It()?"Google Play":"Store","store"],["browser","Internet browser","browser"],["look","Appearance","settings"],["help","Help","about"]];n.innerHTML=`<div class="tvh">
    <div class="tv-top">
      <div class="tv-brand"><b>CORTEX</b><span class="by-aethon">by DATUM</span></div>
      <nav class="tv-nav">
        <button class="tv-pill cur" data-go="home">${l("Home")}</button>
        <button class="tv-pill" data-go="apps">${l("Apps")}</button>
        <button class="tv-pill" data-go="net">${l("Internet")}</button>
        <button class="tv-pill" data-go="settings">${l("Settings")}</button>
        <button class="tv-pill" data-go="lang"><b class="lang-glyph">A<small>\u6587</small></b></button>
      </nav>
      <div class="tv-clock"><div class="tv-time" id="tv-time">${t.toLocaleTimeString(zd(),{hour:"2-digit",minute:"2-digit"})}</div>
        <div class="tv-date">${t.toLocaleDateString(zd(),{weekday:"long",day:"numeric",month:"long"})}</div>
        <div class="tv-wx muted" id="tv-wx">${rn.name}</div></div>
    </div>
    <div class="tv-rail">${s.map(([f,y,g])=>`<button class="tv-short" data-sc="${f}">${Ke(g,"mini")}<span>${l(y)}</span></button>`).join("")}</div>
    <div class="tv-hero" id="tv-hero"></div>
    <div class="tv-side">
      <div class="tv-card" id="tv-prayer"><span class="wd-k">${l("Next prayer")}</span><b>\u2026</b><span class="muted small">${rn.name}</span></div>
      <div class="tv-card tv-recent"><span class="wd-k">${l("Recently used")}</span><div id="tv-recents"></div></div>
    </div>
    <div class="tv-apps-h"><span>${l("Apps")}</span><button class="tv-more" id="tv-all">${l("All apps")}</button></div>
    <div class="tv-apps" id="tv-apps">
      ${i.map(f=>`<button class="app-icon tv-app" data-app="${f}">${Ke(f)}<span class="ai-name">${l(e[f].nameKey)}</span></button>`).join("")}
      ${It()?Zn().map(as).join(""):""}
    </div>
  </div>`;let r=f=>n.querySelector(f),o=0,a=r("#tv-hero"),d=()=>{let f=Hd[o],y=L.get("heroStyle","gradient");a.style.background=y!=="gradient"&&Rn(y)?Rn(y):f.g,a.classList.toggle("img",y!=="gradient"),a.innerHTML=`<div class="tv-hero-in"><h1>${l(f.h)}</h1><p>${l(f.s)}</p><button class="tv-cta" data-hero="${f.app}">${l(f.b)}</button><div class="tv-dots">${Hd.map((g,v)=>`<i class="${v===o?"on":""}"></i>`).join("")}</div></div>`,a.querySelector("[data-hero]").onclick=()=>Ie(f.app)};d();let c=setInterval(()=>{if(!a.isConnected)return clearInterval(c);document.activeElement&&a.contains(document.activeElement)||(o=(o+1)%Hd.length,d())},9e3);Zs(n,null),n.querySelectorAll("[data-app]").forEach(f=>f.onclick=()=>Ie(f.dataset.app));let u=()=>document.dispatchEvent(new CustomEvent("omni:start"));r("#tv-all").onclick=u,n.querySelectorAll("[data-go]").forEach(f=>f.onclick=()=>{let y=f.dataset.go;y==="apps"?u():y==="net"?Ie("browser"):y==="settings"?Ie("settings"):y==="lang"&&(document.getElementById("lang-modal").hidden=!1)}),n.querySelectorAll("[data-sc]").forEach(f=>f.onclick=()=>{let y=f.dataset.sc;y==="prayer"?(r("#tv-prayer").scrollIntoView({block:"nearest"}),Ie("about",{params:{view:"apps"}})):y==="play"?It()?hn("com.android.vending"):Ie("store"):y==="browser"?Ie("browser"):y==="look"?Ie("settings"):Ie("about")}),n.querySelector("[data-sc=prayer]").onclick=()=>kx();let m=JSON.parse(localStorage.getItem("omni.recentApps")||"[]").slice(0,4),p=r("#tv-recents");m.length||(p.innerHTML=`<p class="muted small">${l("Apps you open appear here.")}</p>`),m.forEach(f=>{let y=document.createElement("button");if(y.className="tv-rec",f.kind==="app"&&e[f.ref])y.innerHTML=`${Ke(f.ref,"mini")}<span></span>`,y.querySelector("span").textContent=l(e[f.ref].nameKey),y.onclick=()=>Ie(f.ref);else if(f.kind==="pkg"){let g=Zn().find(v=>v.pkg===f.ref);if(!g)return;y.innerHTML='<span class="nt-mini"></span><span></span>',y.querySelector("span:last-child").textContent=g.label,y.onclick=()=>hn(f.ref)}else return;p.appendChild(y)});let h=setInterval(()=>{let f=r("#tv-time");if(!f)return clearInterval(h);f.textContent=new Date().toLocaleTimeString(zd(),{hour:"2-digit",minute:"2-digit"})},15e3);Vd("omni.tvwx",30*6e4,`https://api.open-meteo.com/v1/forecast?latitude=${rn.lat}&longitude=${rn.lon}&current=temperature_2m,weather_code`,f=>({c:Math.round(f.current.temperature_2m),w:f.current.weather_code})).then(f=>{let y=r("#tv-wx");y&&(y.textContent=`${rn.name} \xB7 ${f.c}\xB0C \xB7 ${l(Rx(f.w))}`)}).catch(()=>{let f=r("#tv-wx");f&&(f.textContent=`${rn.name} \xB7 ${l("Weather needs internet")}`)}),qd().then(f=>{let y=r("#tv-prayer");if(!y)return;let g=new Date,v=["Fajr","Dhuhr","Asr","Maghrib","Isha"],x=null;for(let _ of v){let[b,A]=f[_].split(":"),T=new Date;if(T.setHours(+b,+A,0,0),T>g){x=[_,f[_]];break}}x||(x=["Fajr",f.Fajr]),y.innerHTML=`<span class="wd-k">${l("Next prayer")}</span><b>${l(x[0])} ${x[1]}</b><span class="muted small">${rn.name}</span>`}).catch(()=>{let f=r("#tv-prayer");f&&(f.querySelector("b").textContent=l("Needs internet"))}),setTimeout(Ys,250)}function xm(){Vd("omni.tvwx",30*6e4,`https://api.open-meteo.com/v1/forecast?latitude=${rn.lat}&longitude=${rn.lon}&current=temperature_2m,weather_code`,n=>({c:Math.round(n.current.temperature_2m),w:n.current.weather_code})).catch(()=>{}),qd().catch(()=>{})}function qd(){let n="omni.tvpray."+new Date().toISOString().slice(0,10);return Vd(n,12*36e5,`https://api.aladhan.com/v1/timingsByCity?city=${rn.name}&country=${rn.country}&method=5`,e=>{let t=e.data.timings;return{Fajr:t.Fajr,Sunrise:t.Sunrise,Dhuhr:t.Dhuhr,Asr:t.Asr,Maghrib:t.Maghrib,Isha:t.Isha}})}function kx(){document.querySelector(".tv-dialog")?.remove();let n=document.createElement("div");n.className="tv-dialog glass",n.innerHTML=`<h2>${l("Prayer times")} \xB7 ${rn.name}</h2><div class="tv-pt"></div><button class="cta" id="tvd-x">${l("Close")}</button>`,document.getElementById("root").appendChild(n),n.querySelector("#tvd-x").onclick=()=>{n.remove(),Ys()},qd().then(e=>{n.querySelector(".tv-pt").innerHTML=Object.entries(e).map(([t,i])=>`<div><span>${l(t)}</span><b>${i}</b></div>`).join("")}).catch(()=>{n.querySelector(".tv-pt").textContent=l("Needs internet")}),setTimeout(()=>n.querySelector("#tvd-x").focus(),50)}qe();Oe();var kn=()=>L.get("pinSites",[])||[],bm=n=>{if(n=(n||"").trim(),!n)return"";if(!/^https?:\/\//i.test(n)){if(!/^[^\s/]+\.[a-z]{2,}/i.test(n))return"";n="https://"+n}try{return new URL(n).href}catch{return""}},Wd=n=>{try{return new URL(n).host.replace(/^www\./,"")}catch{return n}};function ds(n,e){let t=bm(n);if(!t)return!1;let i=kn();return i.some(s=>s.url===t)||(i.push({url:t,name:(e||"").trim().slice(0,40)||Wd(t)}),L.set("pinSites",i.slice(0,200)),document.dispatchEvent(new CustomEvent("omni:sitepins"))),!0}function us(n){L.set("pinSites",kn().filter(e=>e.url!==n)),document.dispatchEvent(new CustomEvent("omni:sitepins"))}var Gd=n=>kn().some(e=>e.url===bm(n));function Xd(n){let e=0,t=/<a\s[^>]*href\s*=\s*"([^"]+)"[^>]*>([^<]*)<\/a>/gi,i,s=!1;for(;i=t.exec(n);)s=!0,/^https?:/i.test(i[1])&&ds(i[1],i[2].replace(/&amp;/g,"&"))&&e++;return s||n.split(/[\s,]+/).forEach(r=>{/^https?:\/\/|^[^\s/]+\.[a-z]{2,}/i.test(r)&&ds(r)&&e++}),e}var Lx=n=>{let e=0;for(let t of n)e=(e*31+t.charCodeAt(0))%360;return e};function Pa(n,e){let t=Lx(Wd(n.url)),i=document.createElement("button");i.className="app-icon site-pin",i.dataset.site=n.url;let s=document.createElement("span");s.className="itile"+(e?" dock":""),s.style.cssText=`--g1:hsl(${t} 80% 62%);--g2:hsl(${(t+40)%360} 75% 42%);display:grid;place-items:center;font-weight:800;font-size:22px;color:#fff`,s.textContent=(n.name||Wd(n.url))[0].toUpperCase();let r=document.createElement("span");return r.className="ai-name",r.textContent=n.name,i.append(s,r),i.onclick=()=>window.__omni.wm.openApp("browser",{params:{address:n.url}}),i}function _m(n){let e=document.createElement("div");e.textContent=n,e.style.cssText="position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9999;padding:10px 18px;border-radius:99px;background:rgba(20,26,50,.92);border:1px solid rgba(255,255,255,.2);color:#fff;font-size:13px;max-width:86vw;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.5)",document.body.appendChild(e),setTimeout(()=>{e.style.transition="opacity .4s",e.style.opacity=0,setTimeout(()=>e.remove(),450)},2600)}function wm(n){let e=n||{},t=e.url||"";if(!/^https?:\/\//i.test(t)){let i=String(e.text||"").match(/https?:\/\/[^\s]+/i);t=i?i[0]:""}if(!t||!ds(t,e.title&&e.title.length<40?e.title:"")){_m(l("That share did not contain a link"));return}_m(l("Pinned to your home screen"))}function Sm(){if(window.addEventListener("omni-share",n=>wm(n.detail)),window.__omniSharePending){let n=window.__omniSharePending;try{delete window.__omniSharePending}catch{window.__omniSharePending=null}setTimeout(()=>wm(n),600)}}Oe();qe();var Mm=[["slide","Slide"],["cube","Cube"],["fade","Fade"],["zoom","Zoom"],["cards","Cards"],["wave","Wave"]],Ia=null,Da=()=>document.documentElement.dir==="rtl";function ho(n,e){let t=document.getElementById("wp");if(!t)return;let i=document.getElementById("wp2");i||(i=document.createElement("div"),i.id="wp2",i.style.cssText="position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:0;transition:opacity .8s",t.after(i));let s=Rn(n);if(s){if(document.body.classList.add("has-wp"),t.hidden=!1,e){t.style.background=s,i.style.opacity=0;return}i.style.background=s,i.style.opacity=1,setTimeout(()=>{t.style.background=s,i.style.opacity=0},850)}}function Px(){let n=document.getElementById("wp2");n&&n.remove(),document.dispatchEvent(new CustomEvent("omni:wallpaper"))}function Em(n){Ia&&(Ia(),Ia=null);let e=n.querySelector(".home.os");if(!e||L.get("homeScroll","vertical")!=="pages"||document.body.dataset.ui==="tv")return;let t=L.get("pageEffect","slide"),i=L.get("pageWall","same"),s=[...e.querySelectorAll(".os-grid .app-icon")].filter($=>!$.closest(".os-dock")&&!$.closest("#home-pins")&&!$.closest("#home-native")),r=e.querySelector(".os-widgets"),o=[];e.querySelectorAll("#home-pins, #home-native").forEach($=>{let P=$.previousElementSibling;P&&P.classList.contains("os-sec")&&o.push(P),o.push($)});let a=$=>o.includes($);[".os-sec",".os-worlds",".home-foot",".pins-empty",".os-grid"].forEach($=>e.querySelectorAll($).forEach(P=>{!P.closest(".os-dock")&&!a(P)&&P.remove()})),e.classList.add("pg-mode"),e.dataset.fx=t;let d=document.createElement("div");d.className="pg-wrap";let c=document.createElement("div");c.className="pg-track";let u=document.createElement("div");u.className="pg-dots",d.append(c,u);let m=e.querySelector(".os-dock");e.insertBefore(d,m),o.forEach($=>e.insertBefore($,m));let p=0,h=()=>p=d.clientHeight||420,f={s:[42,70,10],m:[56,90,11.5],l:[64,104,12]},y=Math.min(6,Math.max(3,+L.get("pgCols",4)||4)),g=f[L.get("pgSize","m")]||f.m;d.style.setProperty("--pcols",y),d.style.setProperty("--tile",g[0]+"px"),d.style.setProperty("--pitch",g[1]+"px"),d.style.setProperty("--pfont",g[2]+"px");let v=[];function x(){c.innerHTML="",v=[];let $=L.get("pgRows","auto"),P=h()-12,F=g[1];if($!=="auto"){let Z=Math.max(2,Math.min(10,+$||6));F=Math.max(56,Math.min(g[1],Math.floor(P/Z)))}d.style.setProperty("--pitch",F+"px"),d.style.setProperty("--tile",Math.min(g[0],F-26)+"px");let W=Z=>$==="auto"?Math.max(2,Math.min(10,Math.floor((P-Z)/F))):Math.max(2,Math.min(10,Math.min(+$||6,Math.floor((P-Z)/F)))),I=r?(r.offsetHeight||118)+10:0,J=0,j=0;for(;J<s.length||j===0;){let Z=document.createElement("section");Z.className="pg-page";let Y=document.createElement("div");Y.className="pg-in",Z.appendChild(Y),j===0&&r&&Y.appendChild(r);let he=document.createElement("div");he.className="app-grid os-grid";let q=y*W(j===0?I:0);if(s.slice(J,J+q).forEach(te=>he.appendChild(te)),J+=q,Y.appendChild(he),c.appendChild(Z),v.push(Z),j++,J>=s.length)break}u.classList.toggle("many",v.length>6),u.innerHTML=v.length>6?"<b></b>":v.map((Z,Y)=>`<i data-k="${Y}"></i>`).join(""),u.querySelectorAll("i").forEach(Z=>Z.onclick=()=>{E=+Z.dataset.k,c.scrollTo({left:(Da()?-1:1)*+Z.dataset.k*c.clientWidth,behavior:"smooth"})}),T()}let _=()=>{let $=vm();return $.length?$:cs.map(P=>P[0])},b=0,A="";function T(){let $=c.clientWidth||1,F=Math.abs(c.scrollLeft)/$,W=Da()?-1:1;v.forEach((j,Z)=>{let Y=Z-F,he=Math.min(1,Math.abs(Y)),q=j.firstChild.style;q.transform="",q.opacity="",q.zIndex="",q.transformOrigin="",t==="cube"?(q.transformOrigin=Y*W>0?"left center":"right center",q.transform=`perspective(900px) rotateY(${-Y*W*55}deg)`,q.opacity=1-he*.4):t==="fade"?(q.transform=`translateX(${-Y*$*W}px)`,q.opacity=1-he):t==="zoom"?(q.transform=`scale(${1-he*.35})`,q.opacity=1-he*.7):t==="cards"&&(Y<0?(q.transform=`translateX(${-Y*$*.55*W}px) scale(${1-he*.12})`,q.opacity=1-he,q.zIndex=1):q.zIndex=2),t==="wave"&&j.querySelectorAll(".app-icon").forEach((te,le)=>{let re=le%y,ye=Math.floor(le/y);te.style.transform=he>.001?`translateY(${Math.sin((re+ye*.7)*.9+Y*3)*he*46}px) rotate(${Math.sin(re+Y*4)*he*14}deg)`:""})});let I=Math.min(v.length-1,Math.round(F));u.querySelectorAll("i").forEach((j,Z)=>j.classList.toggle("on",Z===I));let J=u.querySelector("b");if(J&&(J.textContent=I+1+" / "+v.length),I!==b){if(b=I,i==="custom"){let j=(L.get("pageWallMap",{})||{})[I]||L.get("wallpaper","aurora");j!==A&&(A=j,ho(j))}else if(i==="perpage"){let j=_(),Z=j[(L.get("pageWallOff",0)+I*3)%j.length];Z!==A&&(A=Z,ho(Z))}}}let E=0,w=!1,M=null;c.addEventListener("pointerdown",()=>{w=!0,E=Math.round(Math.abs(c.scrollLeft)/(c.clientWidth||1))},{passive:!0}),window.addEventListener("pointerup",()=>{w=!1},{passive:!0}),window.addEventListener("pointercancel",()=>{w=!1},{passive:!0}),c.addEventListener("scroll",()=>{d.isConnected&&(T(),clearTimeout(M),M=setTimeout(()=>{if(!d.isConnected)return;let $=c.clientWidth||1,P=Math.round(Math.abs(c.scrollLeft)/$);if(w||c.dataset.drag){E=P;return}let F=Math.max(E-1,Math.min(E+1,P));E=F,F!==P&&c.scrollTo({left:(Da()?-1:1)*F*$,behavior:"smooth"})},160))},{passive:!0});let S=()=>{if(!d.isConnected)return;let $=b;x(),c.scrollLeft=(Da()?-1:1)*$*c.clientWidth};window.addEventListener("resize",S);let k=null,N=_();if(i==="custom"&&(A=(L.get("pageWallMap",{})||{})[0]||L.get("wallpaper","aurora"),ho(A,!0)),i==="perpage"&&(A=N[L.get("pageWallOff",0)%N.length],ho(A,!0)),i==="auto"){let $=Math.max(0,N.indexOf(L.get("wallpaper","aurora")));k=setInterval(()=>{if(!d.isConnected)return O();$=($+1)%_().length,ho(_()[$])},Math.max(5,L.get("pageWallSec",15))*1e3)}let O=()=>{clearInterval(k),window.removeEventListener("resize",S),i!=="same"&&Px()};Ia=O,requestAnimationFrame(x),setTimeout(()=>{d.isConnected&&Math.abs(d.clientHeight-p)>20&&S()},600)}Oe();qe();var eu={};Yp(eu,{GLYPH:()=>Yd,appLink:()=>Na,buildLabel:()=>Jd,closeAppInfo:()=>po,closeIconMenu:()=>hs,hiddenApps:()=>Qn,hideApp:()=>Ua,iconMenuOpen:()=>Ix,isHidden:()=>Qd,openAppInfo:()=>jd,openIconMenu:()=>Kd,shareLink:()=>fo,showOnHome:()=>mo,toast:()=>on});Oe();qe();var Ln=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${n}</svg>`,Yd={open:Ln('<path d="M14 4h6v6"/><path d="M20 4l-8.5 8.5"/><path d="M18 14v4.5A1.5 1.5 0 0116.5 20h-11A1.5 1.5 0 014 18.5v-11A1.5 1.5 0 015.5 6H10"/>'),info:Ln('<circle cx="12" cy="12" r="8.5"/><path d="M12 11.2v5.4"/><circle cx="12" cy="7.9" r=".95" fill="currentColor" stroke="none"/>'),share:Ln('<circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.4 10.8l7.2-3.9M8.4 13.2l7.2 3.9"/>'),dock:Ln('<rect x="3" y="14.5" width="18" height="6.5" rx="2"/><path d="M12 3.5v8M8.8 8.3L12 11.5l3.2-3.2"/>'),undock:Ln('<rect x="3" y="14.5" width="18" height="6.5" rx="2"/><path d="M12 11.5v-8M8.8 6.7L12 3.5l3.2 3.2"/>'),hide:Ln('<path d="M4 11.5L12 5l8 6.5"/><path d="M6.2 11v7.6h11.6V11"/><path d="M9.6 14.6h4.8"/>'),show:Ln('<path d="M4 11.5L12 5l8 6.5"/><path d="M6.2 11v7.6h11.6V11"/><path d="M9.6 14.6h4.8M12 12.2v4.8"/>'),tidy:Ln('<path d="M11 3.4l1.6 4.1 4.1 1.6-4.1 1.6L11 14.8 9.4 10.7 5.3 9.1l4.1-1.6z"/><path d="M17.4 14.6l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'),trash:Ln('<path d="M4 7h16"/><path d="M9.2 7V4.8h5.6V7"/><path d="M6.6 7l.9 12.2h9L17.4 7"/><path d="M10.2 10.6v5.4M13.8 10.6v5.4"/>'),close:Ln('<path d="M6 6l12 12M18 6L6 18"/>')};function on(n){let e=document.createElement("div");e.className="im-toast",e.textContent=n,document.body.appendChild(e),setTimeout(()=>{e.style.transition="opacity .4s",e.style.opacity=0,setTimeout(()=>e.remove(),450)},2400)}var Pn=null,ps=null;function hs(){document.querySelectorAll(".im-scrim, .icon-menu").forEach(n=>n.remove()),Pn&&(document.removeEventListener("keydown",Pn),Pn=null),ps&&(window.removeEventListener("resize",ps),window.removeEventListener("orientationchange",ps),ps=null)}var Ix=()=>!!document.querySelector(".icon-menu");function Kd(n,e){if(hs(),!e||!e.length)return;let t=document.createElement("div");t.className="im-scrim";let i=document.createElement("div");i.className="icon-menu",i.setAttribute("role","menu");for(let m of e){if(!m)continue;if(m.sep){let f=document.createElement("div");f.className="im-sep",i.appendChild(f);continue}let p=document.createElement("button");p.type="button",p.setAttribute("role","menuitem"),p.dataset.a=m.a,p.className=m.danger?"danger":"",p.innerHTML=Yd[m.icon]||Yd.info;let h=document.createElement("span");h.textContent=m.label,p.appendChild(h),p.onclick=f=>{f.stopPropagation(),f.preventDefault(),hs();try{m.run&&m.run()}catch{}},i.appendChild(p)}t.onclick=hs,t.oncontextmenu=m=>{m.preventDefault(),hs()},document.body.appendChild(t),document.body.appendChild(i);let s=n&&n.getBoundingClientRect?n.getBoundingClientRect():null,r=Math.min(236,window.innerWidth-24);i.style.width=r+"px";let o=i.getBoundingClientRect().height||240,a=document.documentElement.dir==="rtl",d=s?a?s.left:s.right-r:(window.innerWidth-r)/2;d=Math.max(12,Math.min(d,window.innerWidth-r-12));let c=s?s.top-o-10:(window.innerHeight-o)/2;(!s||c<12)&&(c=s?s.bottom+10:c),c=Math.max(12,Math.min(c,window.innerHeight-o-12)),i.style.left=Math.round(d)+"px",i.style.top=Math.round(c)+"px",Pn=m=>{m.key==="Escape"&&hs()},document.addEventListener("keydown",Pn),ps=()=>hs(),window.addEventListener("resize",ps),window.addEventListener("orientationchange",ps);let u=i.querySelector("button");u&&u.focus&&u.focus({preventScroll:!0})}function jd(n){document.querySelectorAll(".ai-sheet").forEach(a=>a.remove());let e=document.createElement("div");e.className="im-scrim";let t=document.createElement("div");t.className="ai-sheet glass",t.setAttribute("role","dialog"),t.innerHTML=`<div class="ai-h"><span class="ai-ico"></span><div class="ai-ht"><b></b><span class="muted small"></span></div>
    <button class="ai-x" type="button" aria-label="${l("Close")}">\u2715</button></div>
    <p class="ai-desc muted small"></p><dl class="ai-rows"></dl><div class="row ai-acts"></div>`,n.iconHtml&&(t.querySelector(".ai-ico").innerHTML=n.iconHtml),t.querySelector(".ai-ht b").textContent=n.name||"",t.querySelector(".ai-ht span").textContent=n.kind||"";let i=t.querySelector(".ai-desc");n.desc?i.textContent=n.desc:i.remove();let s=t.querySelector(".ai-rows");for(let[a,d]of n.rows||[]){if(!d)continue;let c=document.createElement("dt");c.textContent=a;let u=document.createElement("dd");u.textContent=d,s.appendChild(c),s.appendChild(u)}s.children.length||s.remove();let r=t.querySelector(".ai-acts");for(let a of n.actions||[]){let d=document.createElement("button");d.type="button",d.className=(a.kind||"ghost")+" small",d.dataset.a=a.a,d.textContent=a.label,d.onclick=()=>{po();try{a.run&&a.run()}catch{}},r.appendChild(d)}let o=t.querySelector(".ai-x");o.onclick=po,e.onclick=po,document.body.appendChild(e),document.body.appendChild(t),Pn=a=>{a.key==="Escape"&&po()},document.addEventListener("keydown",Pn)}function po(){document.querySelectorAll(".ai-sheet").forEach(n=>n.remove()),document.querySelectorAll(".im-scrim").forEach(n=>n.remove()),Pn&&(document.removeEventListener("keydown",Pn),Pn=null)}function Na(n){try{return location.origin+"/#/app/"+encodeURIComponent(n)}catch{return""}}function Jd(){try{let n=[...document.querySelectorAll('script[src*="app.js?v="]')].pop(),e=n&&n.src.match(/[?&]v=(\d+)/);return e?"web v"+e[1]:""}catch{return""}}async function fo(n,e){let t=e?e+" \u2014 "+n:n,i=window.OmniNative;if(i&&typeof i.shareText=="function")try{if(i.shareText(t)!==!1)return on(l("Shared")),"shared"}catch{}if(navigator.share)try{return await navigator.share({title:e||"",text:t,url:n}),on(l("Shared")),"shared"}catch(s){if(s&&s.name==="AbortError")return"shared"}try{return await navigator.clipboard.writeText(t),on(l("Link copied")),"copied"}catch{}try{let s=document.createElement("textarea");s.value=t,s.style.cssText="position:fixed;top:-1000px;opacity:0",document.body.appendChild(s),s.select();let r=document.execCommand("copy");if(s.remove(),r)return on(l("Link copied")),"copied"}catch{}return on(l("Could not share the link")),"failed"}var Zd="hiddenApps";function Qn(){let n=L.get(Zd,[]);return Array.isArray(n)?n:[]}function Qd(n){return Qn().includes(n)}var Am=()=>document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}}));function Ua(n){let e=Qn();e.includes(n)||(L.set(Zd,[...e,n]),Am(),on(l("Removed from home")))}function mo(n){L.set(Zd,Qn().filter(e=>e!==n)),Am(),on(l("Back on the home screen"))}var fs=["sys:phone","sys:web","sys:msg","sys:camera"],Tm=30,Dx=450,Nx=6,Cm=14,Oa=()=>document.documentElement.dir==="rtl",ei=n=>{try{return n.getBoundingClientRect()}catch{return null}},Rm=(n,e,t,i)=>!!t&&t.width>0&&n>=t.left-i&&n<=t.right+i&&e>=t.top-i&&e<=t.bottom+i,tu=()=>{let n=window.innerWidth||360;return Math.max(4,Math.min(Nx,Math.floor((n-34)/64)))};function nu(n){return!n||!n.dataset?null:n.dataset.app?n.dataset.app:n.dataset.site?"site:"+n.dataset.site:n.dataset.sys?"sys:"+n.dataset.sys:null}function km(n){let e=n.querySelector(".home.os");if(!e)return;let t=e.querySelector(".pg-track"),i=e.querySelector(".os-dock"),s=()=>document.dispatchEvent(new CustomEvent("omni:iconlayout")),r=".pg-track .app-icon[data-app], .pg-track .app-icon.site-pin, .home > .os-grid .app-icon[data-app], .home > .os-grid .app-icon.site-pin",o=()=>{let f=[...e.querySelectorAll(r)].map(nu).filter(Boolean),y=i?[...i.querySelectorAll(".app-icon")].map(nu).filter(Boolean):fs;L.set("iconOrder",f),L.set("dockItems",y.length?y:fs),s()};e.addEventListener("click",f=>{let y=f.target&&f.target.closest&&f.target.closest(".app-icon");y&&y.__suppress&&(f.stopPropagation(),f.preventDefault())},!0);let a=f=>f.querySelector(".ai-name")&&f.querySelector(".ai-name").textContent||f.getAttribute("aria-label")||"",d=f=>f.querySelector(".itile")&&f.querySelector(".itile").outerHTML||"",c=()=>window.__omni&&window.__omni.APPS||{},u=(f,y)=>{let g=a(f),v=d(f),x={a:"open",label:l("Open"),kind:"cta",run:()=>{f.__suppress=!1,f.click()}};if(y.startsWith("site:")){let b=y.slice(5);return{name:g,iconHtml:v,kind:l("Website shortcut"),desc:"",rows:[[l("Address"),b],[l("Data"),l("Stored on this device")]],actions:[x,{a:"share",label:l("Share"),run:()=>fo(b,g)},{a:"remove",label:l("Remove from home"),kind:"danger",run:()=>{us(f.dataset.site),s()}}]}}if(y.startsWith("sys:")){let b=y.slice(4),A=b==="phone"?l("Opens the phone app."):b==="web"?l("Opens Browser."):b==="msg"?l("Opens your messages app."):b==="camera"?l("Opens the camera app."):"";return{name:g,iconHtml:v,kind:l("System shortcut"),desc:A,rows:[[l("Data"),l("Built into CORTEX")]],actions:[x]}}let _=c()[y]||{};return{name:g,iconHtml:v,kind:_.applet?l("CORTEX applet"):l("Built into CORTEX"),desc:_.descKey?l(_.descKey):"",rows:[[l("Version"),Jd()],[l("Data"),l("Stored on this device")]],actions:[x,{a:"share",label:l("Share"),run:()=>fo(Na(y),g)},Qd(y)?{a:"show",label:l("Show on home screen"),run:()=>mo(y)}:{a:"hide",label:l("Remove from home"),kind:"danger",run:()=>Ua(y)}]}},m=f=>{let y=nu(f);if(!y)return;let g=!!f.closest(".os-dock"),v=y.startsWith("site:"),x=y.startsWith("sys:"),_=a(f),b=()=>{let E=L.get("dockItems",fs).filter(w=>w!==y);if(E.length>=tu()){on(l("Dock is full"));return}L.set("dockItems",[...E,y]),s()},A=()=>{L.set("dockItems",L.get("dockItems",fs).filter(E=>E!==y)),s()},T=[{a:"open",icon:"open",label:l("Open"),run:()=>{f.__suppress=!1,f.click()}},{a:"info",icon:"info",label:l("App info"),run:()=>jd(u(f,y))}];x||T.push({a:"share",icon:"share",label:l("Share"),run:()=>fo(v?y.slice(5):Na(y),_)}),T.push({sep:!0}),g?T.push({a:"undock",icon:"undock",label:l("Remove from dock"),run:A}):x||T.push({a:"dock",icon:"dock",label:l("Add to dock"),run:b}),v?T.push({a:"remove",icon:"trash",danger:!0,label:l("Remove from home"),run:()=>{us(f.dataset.site),s()}}):x||T.push({a:"hide",icon:"hide",danger:!0,label:l("Remove from home"),run:()=>Ua(y)}),T.push({sep:!0},{a:"tidy",icon:"tidy",label:l("Tidy up home"),run:()=>{L.remove("iconOrder"),L.set("dockItems",fs),s(),on(l("Home screen tidied up"))}}),Kd(f,T)},p=f=>{if(f.__im)return;f.__im=!0;let y=null,g=!1,v=!1,x=0,_=0,b=0,A=0,T=null,E=0,w=!1;f.addEventListener("contextmenu",I=>I.preventDefault());let M=(I,J)=>{if(!I)return;let j=ei(f);I.insertBefore(f,J);let Z=ei(f);j&&Z&&(x+=Z.left-j.left,_+=Z.top-j.top),f.style.transform=`translate(${b-x}px, ${A-_}px) scale(1.12)`},S=(I,J)=>{I&&(f.parentNode===I&&(f.nextSibling===J||J==null&&!f.nextSibling)||M(I,J))},k=()=>i?[...i.querySelectorAll(".app-icon")].filter(I=>I!==f):[],N=I=>{if(!i)return;let J=null;for(let j of k()){let Z=ei(j);if(!Z)continue;let Y=Z.left+Z.width/2;if(Oa()?I>Y:I<Y){J=j;break}}S(i,J)},O=(I,J)=>{let j=t?[...t.querySelectorAll(".pg-page")]:[],Z=null;if(j.length){for(let le of j){let re=ei(le);if(re&&I>=re.left-2&&I<=re.right+2){Z=le.querySelector(".os-grid");break}}if(!Z){let le=null,re=1/0;for(let ye of j){let ge=ei(ye);if(!ge)continue;let Ue=Math.abs(ge.left+ge.width/2-I);Ue<re&&(re=Ue,le=ye)}Z=le&&le.querySelector(".os-grid")}}else Z=e.querySelector(".os-grid");if(!Z)return;let Y=null,he=1/0;for(let le of Z.querySelectorAll(".app-icon")){if(le===f)continue;let re=ei(le);if(!re)continue;let ye=re.left+re.width/2-I,ge=re.top+re.height/2-J,Ue=ye*ye+ge*ge;Ue<he&&(he=Ue,Y=le)}if(!Y){S(Z,null);return}let q=ei(Y),te=Oa()?I<q.left+q.width/2:I>q.left+q.width/2;S(Z,te?Y.nextSibling:Y)},$=I=>{if(!t)return;let J=t.clientWidth||1,j=t.querySelectorAll(".pg-page").length,Z=Math.round(Math.abs(t.scrollLeft)/J),Y=Math.max(0,Math.min(j-1,Z+I*(Oa()?-1:1)));Y!==Z&&t.scrollTo({left:(Oa()?-1:1)*Y*J,behavior:"smooth"})},P=I=>{clearTimeout(T),T=setTimeout(()=>{$(I),E===I&&P(I)},Dx)},F=I=>{if(!g)return;let J=I.clientX-x,j=I.clientY-_;(Math.abs(J)>6||Math.abs(j)>6)&&(v=!0),b=I.clientX,A=I.clientY,f.style.transform=`translate(${J}px, ${j}px) scale(1.12)`;let Z=i?ei(i):null,Y=Rm(I.clientX,I.clientY,Z,Cm),he=!!f.closest(".os-dock");if(i&&i.classList.toggle("im-over",Y),Y?!he&&k().length>=tu()?w||(w=!0,on(l("Dock is full"))):N(I.clientX):O(I.clientX,I.clientY),t&&!Y){let q=I.clientX,te=q<Tm?-1:q>window.innerWidth-Tm?1:0;te!==0?E!==te&&(E=te,P(te)):(E=0,clearTimeout(T))}else E=0,clearTimeout(T)};f.addEventListener("pointerdown",I=>{x=I.clientX,_=I.clientY,b=x,A=_,v=!1,g=!1,w=!1,y=setTimeout(()=>{g=!0,f.classList.add("im-lift"),t&&(t.dataset.drag="1");try{navigator.vibrate&&navigator.vibrate(15)}catch{}window.addEventListener("pointermove",F),window.addEventListener("pointerup",W),window.addEventListener("pointercancel",W)},380)}),f.addEventListener("pointermove",I=>{!g&&(Math.abs(I.clientX-x)>8||Math.abs(I.clientY-_)>8)&&clearTimeout(y)});let W=I=>{if(clearTimeout(y),clearTimeout(T),E=0,window.removeEventListener("pointermove",F),window.removeEventListener("pointerup",W),window.removeEventListener("pointercancel",W),!!g){if(i&&i.classList.remove("im-over"),v&&i&&!f.closest(".os-dock")){let J=I&&typeof I.clientX=="number"&&(I.clientX||I.clientY)?{x:I.clientX,y:I.clientY}:{x:b,y:A};Rm(J.x,J.y,ei(i),Cm)&&k().length<tu()&&N(J.x)}g=!1,f.classList.remove("im-lift"),f.style.transform="",t&&delete t.dataset.drag,f.__suppress=!0,setTimeout(()=>{f.__suppress=!1},90),v?o():m(f)}};f.addEventListener("pointerup",W),f.addEventListener("pointercancel",W),f.addEventListener("touchmove",I=>{g&&I.preventDefault()},{passive:!1})},h=()=>e.querySelectorAll(r+", .os-dock .app-icon").forEach(p);t&&!t.querySelector(".app-icon")?requestAnimationFrame(()=>requestAnimationFrame(h)):h()}var Ux=()=>L.get("homeSearch",!0)!==!1;function In(n,e){e||An();let t=e?[...n.querySelectorAll(":scope > .window")]:[];if(t.forEach(P=>P.remove()),document.body.dataset.ui==="tv")return ym(n);let{APPS:i}=window.__omni,s=L.get("favApps",["browser","world","files","creator","market","identity","store"]),r=Jf(),o=L.get("appsLayout","all"),a=L.get("identity",null),d=Object.keys(i).filter(P=>P!=="home"),c=kn(),u=L.get("iconOrder",[]),m=c.map(P=>"site:"+P.url),p=new Set,h=[];for(let P of u)(d.includes(P)||m.includes(P))&&!p.has(P)&&(p.add(P),h.push(P));for(let P of d)p.has(P)||(p.add(P),h.push(P));for(let P of m)p.has(P)||(p.add(P),h.push(P));let f={phone:"Phone",web:"Web browser",msg:"Messages",camera:"Camera"},y=(L.get("dockItems",null)||fs).filter(P=>P.startsWith("sys:")?!!f[P.slice(4)]:P.startsWith("site:")?m.includes(P):!!i[P]),g=new Set(y),v=new Set(Qn()),x=h.filter(P=>!P.startsWith("site:")&&!g.has(P)&&!v.has(P)),_=y.filter(P=>!P.startsWith("site:")).map(P=>{if(P.startsWith("sys:")){let F=P.slice(4),W=f[F];return`<button class="app-icon dock-icon" data-sys="${F}" aria-label="${l(W)}" title="${l(W)}">${Ke(F,"dock")}</button>`}return`<button class="app-icon dock-icon" data-app="${P}" aria-label="${l(i[P].nameKey)}" title="${l(i[P].nameKey)}">${Ke(P,"dock")}</button>`}).join(""),b=new Date,A=Hx(b),T=b.toLocaleDateString(iu(),{weekday:"long",day:"numeric",month:"long"});n.innerHTML=`
  <div class="home os">
    <div class="os-orbs"></div>
    <div class="os-status" id="os-status"><span class="os-clock"></span><span class="os-date"></span><span class="os-sp"></span><span class="os-net"></span><span class="os-bat"></span></div>
    ${Ux()?`<div class="home-search os-search">
      <input id="hs-input" placeholder="${l("Search apps, worlds, files, or type a cortex:// address")}" autocomplete="off">
      <div class="hs-btns"><button class="hs-b" id="hs-apps" title="${l("All apps")}">\u229E</button><button class="hs-b" id="hs-notif" title="${l("Notifications")}">${Me("bell")}</button><button class="hs-b" id="hs-lang" title="${l("Language")}"><b class="lang-glyph">A<small>\u6587</small></b></button></div>
      <div id="hs-results" hidden></div>
    </div>`:""}
    <div class="app-grid os-grid">
      ${x.map(P=>`<button class="app-icon" data-app="${P}">
        ${Ke(P)}<span class="ai-name">${l(i[P].nameKey)}</span>
      </button>`).join("")}
    </div>
    ${It()?`<h3 class="os-sec">${l("My apps")}</h3>
      <div class="app-grid os-grid" id="home-pins">${oo().map(P=>Zn().find(F=>F.pkg===P)).filter(Boolean).map(as).join("")||`<p class="muted small pins-empty">${l("Long-press a phone app and choose Add to home. Then hold it and drag to reorder.")}</p>`}</div>
      ${o==="all"?`<h3 class="os-sec">${l("Phone apps")}</h3>
      <div class="app-grid os-grid" id="home-native">${Zn().map(as).join("")}</div>`:""}`:""}
    ${r.length?`<div class="world-row os-worlds" id="home-recents">${r.slice(0,4).map(P=>`
      <button class="world-card" data-address="${P.address}">
        <span class="wc-kind">${Kt(P.kind)}</span><b>${Tt(P)}</b>
        ${P.demo?`<span class="badge demo">${l("DEMO")}</span>`:`<span class="badge local">${l("LOCAL")}</span>`}
      </button>`).join("")}</div>`:""}
    <div class="os-dock sys-dock">
      ${_}
    </div>
  </div>`;let E=n.querySelector(".os-dock");E&&y.some(P=>P.startsWith("site:"))&&(E.textContent="",y.forEach(P=>{if(P.startsWith("site:")){let F=c.find(W=>"site:"+W.url===P);if(F){let W=Pa(F,!0);W.classList.add("dock-icon"),E.appendChild(W)}return}if(P.startsWith("sys:")){let F=P.slice(4),W=f[F];E.insertAdjacentHTML("beforeend",`<button class="app-icon dock-icon" data-sys="${F}" aria-label="${l(W)}" title="${l(W)}">${Ke(F,"dock")}</button>`);return}E.insertAdjacentHTML("beforeend",`<button class="app-icon dock-icon" data-app="${P}" aria-label="${l(i[P].nameKey)}" title="${l(i[P].nameKey)}">${Ke(P,"dock")}</button>`)})),Zs(n,null,{custom:"#home-pins"}),Bx(n.querySelector("#home-pins"));let w=()=>{if(!n.querySelector("#home-pins"))return document.removeEventListener("omni:pins",w);In(n)};document.addEventListener("omni:pins",w),n.querySelectorAll("[data-app]").forEach(P=>{P.onclick=()=>P.dataset.app==="__all"?Ie("about",{params:{view:"apps"}}):Ie(P.dataset.app)}),n.querySelectorAll("[data-address]").forEach(P=>{P.onclick=()=>window.__omni.openAddress(P.dataset.address)});{let W=function(){if(!P||!P.isConnected)return;let J=new Date,j=iu();P.querySelector(".os-clock").textContent=J.toLocaleTimeString(j,{hour:"2-digit",minute:"2-digit"}),P.querySelector(".os-date").textContent=J.toLocaleDateString(j,{weekday:"short",day:"numeric",month:"short"});let Z=navigator.connection,Y=navigator.onLine;P.querySelector(".os-net").textContent=Y?Z&&Z.effectiveType?Z.effectiveType.toUpperCase():l("Online"):l("Offline"),P.querySelector(".os-bat").innerHTML=F?Math.round(F.level*100)+"%"+(F.charging?Me("bolt"):""):""},P=n.querySelector("#os-status"),F=null;try{navigator.getBattery&&navigator.getBattery().then(J=>{F=J,J.addEventListener("levelchange",W),J.addEventListener("chargingchange",W),W()}).catch(()=>{})}catch{}W();let I=setInterval(()=>{if(!P||!P.isConnected){clearInterval(I);return}W()},15e3);window.addEventListener("online",W),window.addEventListener("offline",W)}let M=n.querySelector("#hs-input")||document.createElement("input"),S=n.querySelector("#hs-results")||document.createElement("div");M.oninput=()=>{let P=M.value,F=un(P),W=Aa(P);if(!P.trim()){S.hidden=!0;return}S.hidden=!1,S.innerHTML=W.map(I=>`<button class="sr native-sr" data-pkg2="${I.pkg}"><span class="nt-mini"></span><b></b><span class="sr-type">${l("Phone app")}</span></button>`).join("")+(F.length?F.map((I,J)=>`
      <button class="sr" data-i="${J}"><span>${I.icon}</span><b>${I.title}</b>
      <span class="sr-type">${l(Fx(I.type))}</span></button>`).join(""):W.length?"":`<div class="sr none">${l("No results.")}</div>`),S.querySelectorAll("[data-pkg2]").forEach((I,J)=>{let j=W[J];I.querySelector("b").textContent=j.label,I.onclick=()=>hn(j.pkg)}),S.querySelectorAll(".sr[data-i]").forEach(I=>{I.onclick=()=>$a(F[+I.dataset.i])})},M.onkeydown=P=>{if(P.key==="Enter"){let F=un(M.value);if(M.value.trim().startsWith("cortex://")){window.__omni.openAddress(M.value.trim());return}F.length&&$a(F[0])}};let k=n.querySelector(".home.os .os-grid");if(k){let P=new Map;k.querySelectorAll(".app-icon[data-app]").forEach(F=>P.set(F.dataset.app,F)),c.forEach(F=>P.set("site:"+F.url,Pa(F))),h.forEach(F=>{if(g.has(F))return;let W=P.get(F);W&&k.appendChild(W)})}let N=()=>{let P=n.querySelector(".home.os");if(!P)return document.removeEventListener("omni:sitepins",N);if(P.classList.contains("pg-mode"))return;let F=P.querySelector(".os-grid");F&&(F.querySelectorAll(".site-pin").forEach(W=>W.remove()),kn().forEach(W=>{g.has("site:"+W.url)||F.appendChild(Pa(W))}))};document.addEventListener("omni:sitepins",N),n.querySelectorAll("[data-sys]").forEach(P=>P.onclick=()=>$x(P.dataset.sys));let O=(P,F)=>{let W=n.querySelector(P);W&&(W.onclick=F)};O("#hs-apps",()=>document.dispatchEvent(new CustomEvent("omni:start"))),O("#hs-notif",()=>document.getElementById("tb-notif").click()),O("#hs-lang",()=>{document.getElementById("lang-modal").hidden=!1}),Em(n),km(n);let $=()=>{if(!n.querySelector(".home.os"))return document.removeEventListener("omni:iconlayout",$);In(n)};document.addEventListener("omni:iconlayout",$),t.forEach(P=>n.appendChild(P))}var Ox={phone:"phone",web:"browser",msg:"messages",camera:"camera"};function $x(n){try{let t=window.OmniNative;if(t&&typeof t.openSystemApp=="function"&&t.openSystemApp(Ox[n])!==!1)return}catch{}let e=t=>{let i=document.createElement("a");i.href=t,i.rel="noopener",document.body.appendChild(i),i.click(),i.remove()};if(n==="phone")e("tel:");else if(n==="msg")e("sms:");else if(n==="web")window.open("https://www.google.com/","_blank","noopener");else if(n==="camera"){let t=document.createElement("input");t.type="file",t.accept="image/*",t.setAttribute("capture","environment"),t.style.display="none",document.body.appendChild(t),t.onchange=()=>t.remove(),t.click()}}function $a(n){n.type==="app"?Ie(n.id):n.type==="file"&&n.id?Ie("files",{params:{file:n.id}}):n.address&&window.__omni.openAddress(n.address)}function Fx(n){return{app:"App",world:"World",file:"File",address:"Address",site:"Website",web:"Search the web"}[n]||n}function Kt(n){return Me({community:"campus",education:"campus",commerce:"gallery",entertainment:"stage",science:"lab"}[n]||"site")}function iu(){try{return[Jn()]}catch{return[]}}function Bx(n){n&&n.querySelectorAll(".app-icon.native").forEach(e=>{let t=e.dataset.pkg,i=null,s=!1,r=0,o=0,a=!1,d=()=>[...n.querySelectorAll(".app-icon.native")],c=m=>{s&&m.preventDefault()};e.addEventListener("contextmenu",m=>m.preventDefault()),e.addEventListener("pointerdown",m=>{r=m.clientX,o=m.clientY,a=!1,s=!1,i=setTimeout(()=>{s=!0,e.classList.add("lifted");try{navigator.vibrate&&navigator.vibrate(15)}catch{}try{e.setPointerCapture(m.pointerId)}catch{}},380)}),e.addEventListener("pointermove",m=>{let p=m.clientX-r,h=m.clientY-o;if(!s){(Math.abs(p)>8||Math.abs(h)>8)&&clearTimeout(i);return}(Math.abs(p)>6||Math.abs(h)>6)&&(a=!0),e.style.transform=`translate(${p}px, ${h}px) scale(1.12)`,e.style.pointerEvents="none";let f=document.elementFromPoint(m.clientX,m.clientY);e.style.pointerEvents="";let y=f&&f.closest&&f.closest("#home-pins .app-icon.native");if(y&&y!==e){let g=d(),v=g.indexOf(e),x=g.indexOf(y),_=e.getBoundingClientRect();n.insertBefore(e,x>v?y.nextSibling:y);let b=e.getBoundingClientRect();r+=b.left-_.left,o+=b.top-_.top,e.style.transform=`translate(${m.clientX-r}px, ${m.clientY-o}px) scale(1.12)`}});let u=()=>{clearTimeout(i),s&&(s=!1,e.classList.remove("lifted"),e.style.transform="",a?zx(d().map(m=>m.dataset.pkg)):Nd(Zn().find(m=>m.pkg===t),e),e.__suppress=!0,setTimeout(()=>{e.__suppress=!1},50))};e.addEventListener("pointerup",u),e.addEventListener("pointercancel",u),e.addEventListener("touchmove",c,{passive:!1}),e.addEventListener("click",m=>{e.__suppress||hn(t)})})}function zx(n){try{localStorage.setItem("omni:pinned",JSON.stringify(n))}catch{}}function Hx(n){try{let e=(iu()[0]||"en")+"-u-nu-latn";return new Intl.DateTimeFormat(e,{hour:"2-digit",minute:"2-digit"}).formatToParts(n).map(i=>i.type==="dayPeriod"?`<small class="os-ap">${i.value}</small>`:i.value).join("").replace(/\s+(<small)/,"$1")}catch{return n.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}}Oe();qe();function Lm(n,e={}){let t=e.address||"cortex://home",i=null,s=[{cur:t,hist:[t],idx:0}],r=0,o=()=>{let h=L.get("bookmarks",[]);return Array.isArray(h)?h:[]},a=h=>o().some(f=>f.url===h),d=h=>{let f=o(),y=f.findIndex(g=>g.url===h);y>=0?f.splice(y,1):f.unshift({url:h,t:Date.now()}),L.set("bookmarks",f.slice(0,200))},c=h=>{let f=String(h||"");return/^cortex:\/\/(home|start)?\/?$/i.test(f)?l("Start page"):f.replace(/^https?:\/\//,"").replace(/^cortex:\/\//,"").slice(0,18)||l("New tab")},u=()=>{n.innerHTML=`
    <div class="browser">
      <div class="b-tabs" id="b-tabs">${s.map((S,k)=>`<span class="b-tab ${k===r?"cur":""}" data-tab="${k}"><span class="b-tt">${dn(c(S.cur))}</span>${s.length>1?`<button class="b-tx" data-tx="${k}" aria-label="${l("Close tab")}">\xD7</button>`:""}</span>`).join("")}<button class="b-tnew" id="b-tnew" aria-label="${l("New tab")}">+</button></div>
      <div class="b-bar">
        <button class="ghost small" id="b-back" title="${l("Back")}">\u2039</button><button class="ghost small" id="b-fwd" title="${l("Forward")}">\u203A</button><button class="ghost small" id="b-rel" title="${l("Reload")}">${Me("refresh")}</button>
        <button class="ghost small" id="b-home" title="${l("Start page")}">\u25EE</button>
        <input id="b-addr" value="${t}" spellcheck="false" autocomplete="off">
        <button class="ghost small" id="b-bm" title="${l("Bookmark")}">${Me("bookmark")}</button><button class="ghost small" id="b-list" title="${l("Bookmarks and history")}">${Me("menu")}</button>
        <button class="ghost small" id="b-pin" title="${l("Pin to home screen")}">${Me("star")}</button>
        <button class="cta small" id="b-go">${l("Go")}</button>
      </div>
      <div id="b-page" class="b-page"></div>
    </div>`;let h=n.querySelector("#b-addr"),f=()=>m(h.value.trim());n.querySelector("#b-go").onclick=f;let y=n.querySelector("#b-pin"),g=()=>{let S=/^https?:/.test(t);y.hidden=!S,y.innerHTML=Me("star")+(Gd(t)?'<i class="bm-on"></i>':"")};y.onclick=()=>{Gd(t)?us(t):ds(t),g()},n.querySelector("#b-home").onclick=()=>m("cortex://home");let v=()=>s[r],x=S=>{let k=v(),N=k.idx+S;N<0||N>=k.hist.length||(k.idx=N,m(k.hist[N],!0))};n.querySelector("#b-back").onclick=()=>x(-1),n.querySelector("#b-fwd").onclick=()=>x(1),n.querySelector("#b-rel").onclick=()=>m(t,!0);let _=n.querySelector("#b-bm"),b=()=>{_.innerHTML=Me("bookmark")+(a(t)?'<i class="bm-on"></i>':"")};_.onclick=()=>{d(t),b()},b(),window.__bmSync=b,n.querySelector("#b-tnew").onclick=()=>{s.push({cur:"cortex://home",hist:["cortex://home"],idx:0}),r=s.length-1,t="cortex://home",u()},n.querySelectorAll("[data-tab]").forEach(S=>S.onclick=k=>{k.target.closest("[data-tx]")||(r=+S.dataset.tab,t=s[r].cur,u())}),n.querySelectorAll("[data-tx]").forEach(S=>S.onclick=()=>{let k=+S.dataset.tx;s.splice(k,1),r=Math.min(r,s.length-1),t=s[r].cur,u()}),n.querySelector("#b-list").onclick=()=>{let S=n.querySelector("#b-page"),k=[];try{k=(L.get("webHist",[])||[]).slice(0,30)}catch{}let N=o();S.innerHTML=`<div class="pad"><h3>${l("Bookmarks")}</h3>${N.length?N.map((O,$)=>`<div class="f-line"><button class="f-row" data-go="${dn(O.url)}"><span>${Me("bookmark")}</span><span class="f-meta"><b>${dn(O.url)}</b></span></button><button class="ghost small" data-bx="${$}" aria-label="${l("Delete")}">${Me("trash")}</button></div>`).join(""):`<p class="muted">${l("No bookmarks yet. Tap the bookmark button on any page.")}</p>`}<h3>${l("History")}</h3>${k.length?k.map(O=>{let $=typeof O=="string"?O:O.url||"";return`<button class="f-row" data-go="${dn($)}"><span>${Me("history")}</span><span class="f-meta"><b>${dn($)}</b></span></button>`}).join(""):`<p class="muted">${l("No history yet.")}</p>`}</div>`,S.querySelectorAll("[data-go]").forEach(O=>O.onclick=()=>m(O.dataset.go)),S.querySelectorAll("[data-bx]").forEach(O=>O.onclick=()=>{let $=o();$.splice(+O.dataset.bx,1),L.set("bookmarks",$),n.querySelector("#b-list").onclick(),b()})};let A=document.createElement("div");A.className="b-sug glass",A.hidden=!0,n.querySelector(".b-bar").appendChild(A);let T=[],E=-1,w=S=>{A.hidden=!0,m(S.address)},M=()=>{let S=h.value.trim();if(!S||S===t){A.hidden=!0;return}T=un(S).filter(k=>k.type!=="file").slice(0,9),E=-1,A.hidden=!T.length,A.innerHTML=T.map((k,N)=>`<button class="sr" data-i="${N}"><span>${k.icon}</span><b></b><span class="sr-type">${l(k.type==="site"?"Website":k.type==="web"?"Search the web":k.type==="app"?"App":k.type==="world"?"World":"Address")}</span></button>`).join(""),A.querySelectorAll(".sr").forEach((k,N)=>{k.querySelector("b").textContent=T[N].title,k.onmousedown=O=>{O.preventDefault(),w(T[N])}})};h.oninput=M,h.onfocus=()=>{h.select()},h.onblur=()=>setTimeout(()=>{A.hidden=!0},120),h.onkeydown=S=>{if(S.key==="ArrowDown"||S.key==="ArrowUp"){if(A.hidden)return;S.preventDefault(),E=(E+(S.key==="ArrowDown"?1:-1)+T.length)%T.length,A.querySelectorAll(".sr").forEach((k,N)=>k.classList.toggle("sel",N===E));return}if(S.key==="Escape"){A.hidden=!0;return}S.key==="Enter"&&(!A.hidden&&E>=0?w(T[E]):(A.hidden=!0,f()))},i=m,window.__pinSync=g,p(t),g()},m=(h,f)=>{if(h){h=h.replace(/^omni:\/\//,"cortex://"),/^(cortex|https?):\/\//.test(h)||(h.includes(".")&&!h.includes(" ")?h="https://"+h:h.includes(" ")?h="https://duckduckgo.com/?q="+encodeURIComponent(h):h="cortex://"+h.replace(/^\/+/,"")),t=h;{let y=s[r];y.cur=h,!f&&y.hist[y.idx]!==h&&(y.hist=y.hist.slice(0,y.idx+1),y.hist.push(h),y.idx++)}Bf(h);{let y=n.querySelector(".b-tab.cur .b-tt");y&&(y.textContent=c(h)),window.__bmSync&&window.__bmSync()}window.__pinSync&&setTimeout(window.__pinSync,0),n.querySelector("#b-addr").value=h,p(h)}},p=h=>{let f=n.querySelector("#b-page");h.startsWith("cortex://")?qx(f,h,m):Vx(f,h)};return u(),h=>{h&&h.address&&i&&i(h.address)}}function Vx(n,e){let t;try{if(t=new URL(e),t.protocol!=="http:"&&t.protocol!=="https:")throw 0}catch{n.textContent="";let c=document.createElement("div");c.className="pad center",c.textContent=l("Address not found"),n.appendChild(c);return}let i=!!window.OmniNative,s=i&&typeof window.OmniNative.openBrowser=="function",r=document.createElement("div");r.className="web-note";let o=document.createElement("span");o.className="badge ext",o.textContent=l("EXTERNAL WEB");let a=document.createElement("p");a.className="muted small",a.textContent=i?l(s?"This page is outside CORTEX. It opens in a separate, sandboxed browser window.":"This page is outside CORTEX. For your safety it opens in your browser, not inside the app."):l("This page is outside CORTEX. Some sites refuse to open inside a frame; if the page below stays blank, open it externally.");let d=document.createElement("a");if(d.className="ghost small",d.href=t.href,d.target="_blank",d.rel="noopener",d.textContent=l("Open externally")+" \u2197",r.append(o,a),s){let c=document.createElement("button");c.type="button",c.className="ghost",c.textContent=l("Open in CORTEX Browser"),c.addEventListener("click",()=>{try{window.OmniNative.openBrowser(t.href)}catch{}}),r.appendChild(c)}if(r.appendChild(d),n.textContent="",n.appendChild(r),!i){let c=document.createElement("iframe");c.className="web-frame",c.setAttribute("sandbox","allow-scripts allow-same-origin allow-forms allow-popups"),c.src=t.href,n.appendChild(c)}}function qx(n,e,t){let i=ro(e);if(i&&i.type==="missing"&&e.startsWith("cortex://world/"))return Gx(n,e,t);if(!i||i.type==="missing"){n.innerHTML=`<div class="pad center">
      <h2>\u{1F6F0} ${l("Address not found")}</h2>
      <p class="mono">${dn(e)}</p>
      <p class="muted">${l("No world, app or identity is registered at this address on this device.")}</p>
    </div>`;return}if(i.type==="home"){let s=Si();n.innerHTML=`<div class="pad">
      <h1 class="b-logo">\u25EE <b>CORTEX</b><span class="by-aethon"><img class="datum-mk" src="/brand/datum-mark-mono-light.svg" alt="">by DATUM</span></h1>
      <p class="muted">${l("The start page of the cortex:// network.")}</p>
      <h3>${l("Apps")}</h3>
      <div class="link-grid">${["browser","world","files","creator","market","identity","search","settings"].map(r=>`<button class="link-card" data-nav="cortex://app/${r}">${Ke(r)} ${l(window.__omni.APPS[r].nameKey)}</button>`).join("")}</div>
      <h3>${l("Registered worlds")}</h3>
      <div class="link-grid">${s.map(r=>`
        <button class="link-card" data-nav="${r.address}">${Kt(r.kind)} ${Tt(r)}
        ${r.demo?`<span class="badge demo">${l("DEMO")}</span>`:`<span class="badge local">${l("LOCAL")}</span>`}</button>`).join("")}</div>
      <h3>${l("Network directory")}</h3>
      <div class="link-grid" id="net-dir"><p class="muted small">${l("Loading the shared directory...")}</p></div>
      <p class="muted small">${l("The cortex:// network is live: worlds people publish appear in the shared directory. Yours publish automatically once you create an identity.")}</p>
    </div>`,Wx(n,t)}else if(i.type==="app"){window.__omni.openAddress(e),n.innerHTML=`<div class="pad center"><p class="muted">${l("Opening app\u2026")}</p></div>`;return}else if(i.type==="world"){ba(i.world.id);let s=i.world;n.innerHTML=`<div class="pad">
      <div class="wp-head"><span class="wp-icon">${Kt(s.kind)}</span>
        <div><h2>${Tt(s)}</h2><p class="mono small">${s.address}</p></div>
        ${s.demo?`<span class="badge demo">${l("DEMO WORLD")}</span>`:`<span class="badge local">${l("LOCAL \u2014 created on this device")}</span>`}
      </div>
      <p>${s.desc?s.desc:l(s.descKey||"A space in CORTEX.")}</p>
      <p class="muted small">${Zf(s.address)} ${l("visits on this device")}</p>
      <div class="wp-stage">
        <div class="wp-scene" data-kind="${s.kind}"></div>
        <p class="muted small">${l("Preview scene. The full 3D version of this world arrives with World milestones.")}</p>
      </div>
      ${s.demo?`<p class="muted small">${l("Demo world: content is a sample, not a live service.")}</p>`:""}
      <div class="row">
        <button class="cta small" id="wp-open3d">${Me("map")} ${l("Open in 3D")}</button>
        ${s.demo?"":`<button class="ghost small" id="wp-edit">${Me("tool")} ${l("Edit in Visual Studio")}</button>`}
      </div>
    </div>`;let r=n.querySelector("#wp-open3d");r&&(r.onclick=()=>{let{openApp:a}=window.__omni.wm;a("world",{params:{world:s.id}})});let o=n.querySelector("#wp-edit");o&&(o.onclick=()=>{let{openApp:a}=window.__omni.wm;a("creator",{params:{edit:s.id}})})}else if(i.type==="user"){let s=i.user;n.innerHTML=`<div class="pad center">
      <div class="id-card">
        <div class="id-avatar">${(s.name||"?")[0].toUpperCase()}</div>
        <h2>${s.name}</h2>
        <p class="mono small">${s.address||e}</p>
        ${(L.get("netkey",null)||{}).handle===s.handle?`<span class="badge net">${l("NETWORK IDENTITY - listed in the CORTEX directory")}</span>
          <p class="muted small">${l("Your handle is registered in the early Network directory. Sign-in across devices comes later.")}</p>`:`<span class="badge local">${l("LOCAL IDENTITY - this device")}</span>
          <p class="muted small">${l("Global identity and presence arrive with Network.")}</p>`}
        <button class="ghost small" id="wp-id">${Me("idcard")} ${l("Open CORTEX ID")}</button>
      </div>
    </div>`,n.querySelector("#wp-id").onclick=()=>window.__omni.wm.openApp("identity")}else if(i.type==="user-missing")return Xx(n,e,t);n.querySelectorAll("[data-nav]").forEach(s=>s.onclick=()=>t(s.dataset.nav))}function Wx(n,e){let t=n.querySelector("#net-dir");t&&Js().then(i=>{if(t.isConnected){if(!i){t.innerHTML=`<p class="muted small">${l("The Network is unreachable right now. Local worlds keep working.")}</p>`;return}if(!i.length){t.innerHTML=`<p class="muted small">${l("No published worlds yet. Create an identity and a space to be the first.")}</p>`;return}t.innerHTML=i.map(s=>`
      <button class="link-card" data-nav="${s.address}">${Kt(s.kind)} ${Tt(s)}
      <span class="badge net">${l("NETWORK")}</span>${s.visits?`<span class="np-time">${s.visits} ${l("visits")}</span>`:""}</button>`).join(""),t.querySelectorAll("[data-nav]").forEach(s=>s.onclick=()=>e(s.dataset.nav))}})}function Gx(n,e,t){let i=e.slice(15).split("/").filter(Boolean);n.innerHTML=`<div class="pad center"><p class="muted">${l("Searching the Network...")}</p><p class="mono small">${dn(e)}</p></div>`,Xf(i[0]||"",i[1]||"").then(async s=>{if(!n.isConnected)return;if(!s){n.innerHTML=`<div class="pad center">
        <h2>\u{1F6F0} ${l("Address not found")}</h2>
        <p class="mono">${dn(e)}</p>
        <p class="muted">${l("No world is registered at this address on this device or on the Network.")}</p>
      </div>`;return}let r=await Kf(e);n.isConnected&&(n.innerHTML=`<div class="pad">
      <div class="wp-head"><span class="wp-icon">${Kt(s.kind)}</span>
        <div><h2>${Tt(s)}</h2><p class="mono small">${s.address}</p></div>
        <span class="badge net">${l("NETWORK WORLD")}</span>
      </div>
      <p>${s.desc||l("A space in CORTEX.")}</p>
      <div class="wp-stage">
        <div class="wp-scene" data-kind="${s.kind}"></div>
        <p class="muted small">${l("Preview scene. The full 3D version of this world arrives with World milestones.")}</p>
      </div>
      <p class="muted small">${l("Published by")} <b>@${s.owner}</b> \xB7 ${r===null?"":r+" "+l("network visits")+" \xB7 "}${l("Read-only in this build: visiting inside shared 3D spaces comes with World milestones.")}</p>
    </div>`)})}function Xx(n,e,t){let i=e.slice(14).split("/").filter(Boolean)[0]||"";n.innerHTML=`<div class="pad center"><p class="muted">${l("Searching the Network...")}</p><p class="mono small">${dn(e)}</p></div>`,Yf(i).then(s=>{if(!n.isConnected)return;if(!s){n.innerHTML=`<div class="pad center">
        <h2>${Me("idcard")} ${l("No identity at this address")}</h2>
        <p class="mono">${dn(e)}</p>
        <p class="muted">${l("This handle is not registered on the Network yet.")}</p>
        <button class="cta small" id="mk-id">${l("Create your CORTEX identity")}</button>
      </div>`;let o=n.querySelector("#mk-id");o&&(o.onclick=()=>window.__omni.wm.openApp("identity"));return}let r=s.identity;n.innerHTML=`<div class="pad center">
      <div class="id-card">
        <div class="id-avatar">${(r.name||"?")[0].toUpperCase()}</div>
        <h2>${r.name}</h2>
        <p class="mono small">${r.address}</p>
        <span class="badge net">${l("NETWORK IDENTITY")}</span>
      </div>
      ${s.worlds&&s.worlds.length?`<h3>${l("Published worlds")}</h3>
      <div class="link-grid">${s.worlds.map(o=>`
        <button class="link-card" data-nav="${o.address}">${Kt(o.kind)} ${Tt(o)}</button>`).join("")}</div>`:""}
    </div>`,n.querySelectorAll("[data-nav]").forEach(o=>o.onclick=()=>t(o.dataset.nav))})}Oe();qe();Oe();var Yx='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.85 1.85 0 01-2.6-2.6l7.9-7.9"/></svg>',Kx='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';function ms({id:n,label:e,accept:t="",multiple:i=!1,icon:s="clip",cls:r="",title:o=""}){let a=s==="plus"?Kx:Yx;return`<label class="at-btn ${r}"${o?` title="${o}"`:""}>${a}<span>${e}</span><input type="file" id="${n}"${t?` accept="${t}"`:""}${i?" multiple":""}></label>`}var Pm={jpg:"IMG",jpeg:"IMG",png:"IMG",webp:"IMG",gif:"IMG",heic:"IMG",svg:"IMG",bmp:"IMG",pdf:"PDF",txt:"TXT",md:"TXT",json:"JSON",csv:"CSV",html:"HTML",htm:"HTML",m3u:"M3U",m3u8:"M3U",mp3:"AUD",wav:"AUD",m4a:"AUD",ogg:"AUD",mp4:"VID",mkv:"VID",webm:"VID",mov:"VID",zip:"ZIP",apk:"APK",doc:"DOC",docx:"DOC",xls:"XLS",xlsx:"XLS",ppt:"PPT",pptx:"PPT"};function jx(n="",e=""){let t=(String(n).split(".").pop()||"").toLowerCase();return Pm[t]?Pm[t]:/^image\//.test(e)?"IMG":/^audio\//.test(e)?"AUD":/^video\//.test(e)?"VID":(t||"FILE").toUpperCase().slice(0,4)}function Jx(n){return n==null||!isFinite(n)?"":n<1024?n+" B":n<1048576?(n/1024).toFixed(n<10240?1:0)+" KB":(n/1048576).toFixed(1)+" MB"}var Zx=n=>String(n).replace(/[&<>"]/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[e]);function gs(n,e,t={}){if(!n)return;let i=[...e||[]].filter(Boolean);if(!i.length)return;Im(n);let s=[];n.innerHTML=i.slice(0,6).map(r=>{let o=r.__url||"";if(!o&&/^image\//.test(r.type||""))try{o=URL.createObjectURL(r),s.push(o)}catch{}return`<span class="at-chip">${o?`<img class="at-th" src="${o}" alt="">`:`<span class="at-th">${jx(r.name,r.type)}</span>`}<b>${Zx(r.name||"")}</b>${r.size?`<i>${Jx(r.size)}</i>`:""}</span>`}).join("")+(i.length>6?`<span class="at-chip"><b>+${i.length-6}</b></span>`:""),n.__urls=s,n.classList.remove("at-out"),clearTimeout(n.__t),n.__t=setTimeout(()=>{n.classList.add("at-out"),Im(n,t.ms||6e3)},t.ms||6e3)}function Im(n,e=0){let t=n&&n.__urls;if(!t||!t.length)return;n.__urls=[];let i=()=>t.forEach(s=>{try{URL.revokeObjectURL(s)}catch{}});e?setTimeout(i,e):i()}var dt="/",vs="omni",ti="",Dn=n=>String(n??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),Nt=null,go="",su=null,Fa=null;function Dm(){return L.get("files",[{id:"root",name:"/",folder:!0,parent:null}])}function er(n){L.set("files",n)}function Nm(n,e){return n.filter(t=>t.parent===e)}function Om(){return lo()?`<div class="row f-tabs"><button class="chip ${vs==="omni"?"cur":""}" data-mode="omni">${l("CORTEX files")}</button><button class="chip ${vs==="device"?"cur":""}" data-mode="device">${l("Device storage")}</button></div>`:""}function Qx(n){return n==null?"":n<1024?n+" B":n<1048576?(n/1024).toFixed(0)+" KB":(n/1048576).toFixed(1)+" MB"}function e_(n,e){let t=im(),i=Ta(),s=null;i&&(s=sm(ti));let r=ti||t,o=ti?ti.split("/").filter(Boolean):[];n.innerHTML=`<div class="files">
    <div class="f-bar">${Om()}</div>
    ${i?`<div class="f-bar"><span class="f-crumbs mono small"></span></div>
      <div class="f-list">${ti?'<button class="f-row" id="f-up">\u21A9 ..</button>':""}
        ${s?s.map((u,m)=>`<button class="f-row" data-i="${m}"><span class="f-ico">${u.dir?"\u25B8":"\xB7"}</span><b></b><span class="muted small f-size"></span></button>`).join("")||`<p class="muted pad">${l("Empty folder.")}</p>`:`<p class="muted pad">${l("Could not read this folder.")}</p>`}
      </div>
      <p class="muted small pad">${l("Read-only browser of device storage. Opening, copying and editing files comes in a later build.")}</p>`:`<div class="pad"><h3>${l("Access to all files")}</h3>
      <p class="muted">${l("To browse your phone storage, CORTEX needs the Android All files access permission. You grant it in Android settings, and you can remove it there at any time.")}</p>
      <button class="cta" id="f-grant">${l("Allow access to all files")}</button></div>`}
  </div>`,n.querySelectorAll("[data-mode]").forEach(u=>u.onclick=()=>{vs=u.dataset.mode,e()});let a=n.querySelector("#f-grant");a&&(a.onclick=()=>co());let d=n.querySelector(".f-crumbs");d&&(d.textContent=r),s&&n.querySelectorAll(".f-row[data-i]").forEach(u=>{let m=s[+u.dataset.i];u.querySelector("b").textContent=m.name,u.querySelector(".f-size").textContent=m.dir?"":Qx(m.size),u.onclick=()=>{m.dir&&(ti=(ti||t).replace(/\/$/,"")+"/"+m.name,e())}});let c=n.querySelector("#f-up");c&&(c.onclick=()=>{let u=ti.split("/").filter(Boolean);u.pop();let m="/"+u.join("/");ti=m.length<=t.length?"":m,e()})}function $m(n,e={}){let t=s=>{if(s&&s.file){let p=Dm().find(h=>h.id===s.file);if(p)if(vs="omni",go="",p.folder){let h=p.parent||"/";dt=h==="/"?"/"+p.name:h+"/"+p.name}else Fa=p.id,dt=p.parent||"/"}if(vs==="device"&&lo())return e_(n,t);let r=Dm(),o=Nm(r,dt).filter(p=>!go||p.name.toLowerCase().includes(go.toLowerCase())).sort((p,h)=>(h.folder?1:0)-(p.folder?1:0)||p.name.localeCompare(h.name)),a=dt==="/"?["/"]:["/",...dt.split("/").filter(Boolean)];n.innerHTML=`
    <div class="files">
      ${Om()}
      <div class="f-bar">
        <span class="f-crumbs">${a.map((p,h)=>`<button class="crumb" data-i="${h}">${p==="/"?Me("home")+" "+l("Home"):Dn(p)}</button>`).join(" <i>\u203A</i> ")}</span>
        <span class="f-actions">
          <button class="ghost small" id="f-new-folder">${Me("folder")} ${l("New folder")}</button>
          <button class="ghost small" id="f-new-note">${Me("file")} ${l("New note")}</button>
          ${ms({id:"f-import",label:l("Import"),accept:"",title:l("Import")})}
        </span>
      </div>
      <div class="at-chips" id="f-chips"></div>
      ${Nt?`<div class="row f-ask"><input id="f-ask" maxlength="60" placeholder="${Nt.kind==="folder"?l("Folder name"):Nt.kind==="note"?l("Note name"):l("New name")}" value="${Dn(Nt.value||"")}"><button class="cta small" id="f-ask-ok">${l("Save")}</button><button class="ghost small" id="f-ask-x">${l("Cancel")}</button></div>`:""}
      ${Nm(r,dt).length>4?`<input id="f-q" class="note-q" value="${Dn(go)}" placeholder="${l("Search files")}">`:""}
      <div class="f-list">
        ${dt!=="/"?'<button class="f-row" id="f-up">\u21A9 ..</button>':""}
        ${o.map(p=>`<div class="f-line"><button class="f-row" data-id="${p.id}">
          <span class="f-ico">${Me(p.folder?"folder":p.bin?"clip":"file")}</span><span class="f-meta" dir="auto"><b>${Dn(p.name)}</b>
          <span class="muted small">${p.folder?"":p.bin?Dn(p.mime||""):Dn((p.content||"").slice(0,40))}</span></span>
        </button><button class="ghost small" data-ren="${p.id}" title="${l("Rename")}">${Me("edit")}</button><button class="ghost small" data-rm="${p.id}" title="${l("Delete")}">${Me("trash")}</button></div>`).join("")||`<p class="muted pad">${l("Empty folder.")}</p>`}
      </div>
      <p class="muted small pad">${l("Stored in this browser. Sign in from the Cloud app to sync this device with your own CORTEX server.")}</p>
    </div>`,n.querySelectorAll("[data-mode]").forEach(p=>p.onclick=()=>{vs=p.dataset.mode,t()}),n.querySelectorAll(".crumb").forEach(p=>p.onclick=()=>{let h=+p.dataset.i;dt=h===0?"/":"/"+a.slice(1,h+1).join("/"),t()}),Nt=Nt;let d=n.querySelector("#f-up");d&&(d.onclick=()=>{let p=dt.split("/").filter(Boolean);p.pop(),dt=p.length?"/"+p.join("/"):"/",t()});let c=p=>!r.some(h=>h.parent===dt&&h.name.toLowerCase()===p.toLowerCase());n.querySelector("#f-new-folder").onclick=()=>{Nt={kind:"folder"},t()},n.querySelector("#f-new-note").onclick=()=>{Nt={kind:"note"},t()};let u=n.querySelector("#f-ask");if(u){u.focus();let p=()=>{let h=u.value.trim().replace(/[\/]/g,"-");if(h){if(Nt.kind==="folder"){if(!c(h)){u.style.outline="2px solid #ff5b7a";return}r.push({id:"f"+Date.now().toString(36),name:h,folder:!0,parent:dt})}else if(Nt.kind==="note"){if(h=h.endsWith(".txt")?h:h+".txt",!c(h)){u.style.outline="2px solid #ff5b7a";return}r.push({id:"f"+Date.now().toString(36),name:h,folder:!1,parent:dt,content:""})}else{let f=r.find(y=>y.id===Nt.id);if(!f)return Nt=null,t();if(h!==f.name&&!c(h)){u.style.outline="2px solid #ff5b7a";return}if(f.folder){let y=dt==="/"?"/"+f.name:dt+"/"+f.name,g=dt==="/"?"/"+h:dt+"/"+h;r.forEach(v=>{v.parent===y?v.parent=g:v.parent&&v.parent.startsWith(y+"/")&&(v.parent=g+v.parent.slice(y.length))})}f.name=h}Nt=null,er(r),t()}};u.onkeydown=h=>{h.key==="Enter"?p():h.key==="Escape"&&(Nt=null,t())},n.querySelector("#f-ask-ok").onclick=p,n.querySelector("#f-ask-x").onclick=()=>{Nt=null,t()}}let m=n.querySelector("#f-q");if(m&&(m.oninput=()=>{go=m.value;let p=m.selectionStart;t();let h=n.querySelector("#f-q");h.focus(),h.setSelectionRange(p,p)}),n.querySelectorAll("[data-ren]").forEach(p=>p.onclick=()=>{let h=r.find(f=>f.id===p.dataset.ren);Nt={kind:"rename",id:h.id,value:h.name},t()}),n.querySelectorAll("[data-rm]").forEach(p=>p.onclick=()=>{let h=r.find(y=>y.id===p.dataset.rm);if(!h)return;if(su!==h.id){su=h.id,p.textContent=l("Sure?"),p.classList.add("danger");return}su=null;let f=dt==="/"?"/"+h.name:dt+"/"+h.name;er(r.filter(y=>y.id!==h.id&&(!h.folder||y.parent!==f&&!(y.parent||"").startsWith(f+"/")))),t()}),n.querySelector("#f-import").onchange=p=>{let h=p.target.files[0];if(!h)return;let f=/^text\//.test(h.type)||/\.(txt|md|json|csv|html?|js|css|m3u8?|xml|log)$/i.test(h.name),y=new FileReader;if(!f&&h.size>1048576){alert(l("This file is larger than 1 MB, which is the most that can be stored here."));return}y.onload=()=>{let g={id:"f"+Date.now().toString(36),name:h.name,folder:!1,parent:dt};f?g.content=String(y.result).slice(0,2e5):(g.bin=!0,g.mime=h.type||"application/octet-stream",g.data=String(y.result),g.size=h.size),r.push(g);try{er(r)}catch{r.pop(),alert(l("Not enough storage space to keep this file."));return}t(),gs(n.querySelector("#f-chips"),[h])},f?y.readAsText(h):y.readAsDataURL(h)},n.querySelectorAll(".f-row[data-id]").forEach(p=>p.onclick=()=>{let h=r.find(f=>f.id===p.dataset.id);h.folder?(dt=dt==="/"?"/"+h.name:dt+"/"+h.name,t()):Um(h,r,t,n)}),Fa){let p=r.find(h=>h.id===Fa);if(Fa=null,p){Um(p,r,t,n);return}}};t(e);let i=()=>{vs==="device"&&n.isConnected&&t()};return document.addEventListener("visibilitychange",()=>{document.hidden||i()}),window.addEventListener("focus",i),t}function Um(n,e,t,i){if(n.bin){let s=n.mime||"",r=/^image\//.test(s)?`<img class="f-prev" alt="" src="${n.data}">`:/^audio\//.test(s)?`<audio controls src="${n.data}"></audio>`:/^video\//.test(s)?`<video controls playsinline class="f-prev" src="${n.data}"></video>`:`<p class="muted pad">${l("No preview for this file type. You can download it.")}</p>`;i.innerHTML=`<div class="files"><div class="f-bar"><b>${Me("clip")} ${Dn(n.name)}</b><span class="f-actions"><button class="ghost small" id="n-dl">${l("Download")}</button><button class="danger small" id="n-del">${l("Delete")}</button><button class="ghost small" id="n-back">${l("Back")}</button></span></div><div class="pad center">${r}<p class="muted small">${Dn(s)} \xB7 ${Math.round((n.size||0)/1024)} KB</p></div></div>`,i.querySelector("#n-back").onclick=t,i.querySelector("#n-dl").onclick=()=>{let o=document.createElement("a");o.href=n.data,o.download=n.name,o.click()},i.querySelector("#n-del").onclick=()=>{er(e.filter(o=>o.id!==n.id)),t()};return}i.innerHTML=`
  <div class="files">
    <div class="f-bar">
      <b>\u{1F4C4} ${Dn(n.name)}</b>
      <span class="f-actions">
        <button class="ghost small" id="n-save">${l("Save")}</button>
        <button class="ghost small" id="n-dl">${l("Download")}</button>
        <button class="danger small" id="n-del">${l("Delete")}</button>
        <button class="ghost small" id="n-back">${l("Back")}</button>
      </span>
    </div>
    <textarea id="n-text" class="n-text" placeholder="${l("Write here")}">${Dn(n.content||"")}</textarea>
  </div>`,i.querySelector("#n-back").onclick=t,i.querySelector("#n-save").onclick=()=>{n.content=i.querySelector("#n-text").value,er(e),i.querySelector("#n-save").textContent=l("Saved")},i.querySelector("#n-dl").onclick=()=>{let s=new Blob([i.querySelector("#n-text").value],{type:"text/plain"}),r=document.createElement("a");r.href=URL.createObjectURL(s),r.download=n.name,r.click()},i.querySelector("#n-del").onclick=()=>{er(e.filter(s=>s.id!==n.id)),t()}}Oe();qe();qe();function Ba(){let n=L.get("notes",[]);return n.some(e=>!e.id)&&(n=n.map((e,t)=>e.id?e:{...e,id:"n"+String(e.time||0)+t}),L.set("notes",n)),n}var ni=n=>String(n??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),za={time:0,list:null},t_={browser:"Browser",files:"Files",notes:"Notes",todo:"Tasks",settings:"Settings"};async function n_(){if(Date.now()-za.time<6e4&&za.list)return za.list;let n=await Js();return za={time:Date.now(),list:n},n}function Fm(n){n.innerHTML=`
  <div class="pad">
    <div class="home-search wide">
      <input id="os-input" placeholder="${l("Search this device and the Network")}" autocomplete="off">
    </div>
    <div id="os-recent" class="sr-recent"></div>
    <div id="os-results"></div>
    <div id="os-data"></div>
    <div id="os-net"></div>
    <p class="muted small">${l("Local results come from this device; NETWORK results come from the shared directory.")}</p>
  </div>`;let e=n.querySelector("#os-input"),t=n.querySelector("#os-results"),i=n.querySelector("#os-net"),s=0,r=n.querySelector("#os-recent"),o=n.querySelector("#os-data"),a=()=>{let h=L.get("searchRecent",[]),f=!e.value.trim(),y=f&&!h.length?`<div class="muted small">${l("Start here")}</div><div class="sr-chips">${["browser","files","notes","todo","settings"].map(v=>`<button class="ghost small" data-go="${v}">${l(t_[v])}</button>`).join("")}</div><p class="muted small">${l("Type at least two letters to search apps, worlds, files, notes and tasks.")}</p>`:"";r.innerHTML=f&&h.length?`<div class="muted small">${l("Recent searches")} <button class="ghost small" id="sr-clr">${l("Clear")}</button></div><div class="sr-chips">${h.map((v,x)=>`<button class="ghost small" data-r="${x}">${ni(v)}</button>`).join("")}</div>`:y,r.querySelectorAll("[data-go]").forEach(v=>v.onclick=()=>Ie(v.dataset.go)),r.querySelectorAll("[data-r]").forEach(v=>v.onclick=()=>{e.value=h[+v.dataset.r],c()});let g=r.querySelector("#sr-clr");g&&(g.onclick=()=>{L.set("searchRecent",[]),a()})},d=h=>{if(h=h.trim(),h.length<2)return;let f=[h,...L.get("searchRecent",[]).filter(y=>y!==h)].slice(0,6);L.set("searchRecent",f)},c=()=>{u=-1;let h=e.value.trim().toLowerCase(),f=++s,y=un(e.value),g=y.filter(_=>_.type!=="site"&&_.type!=="web"),v=e.value.trim().toLowerCase(),x=[];if(v.length>=2&&(Ba().forEach(_=>{String(_.text).toLowerCase().includes(v)&&x.push({app:"notes",icon:"\u{1F4DD}",text:_.text,id:_.id||""})}),L.get("todos",[]).forEach(_=>{String(_.text).toLowerCase().includes(v)&&x.push({app:"todo",icon:"\u2705",text:_.text})})),t.innerHTML=y.map((_,b)=>`
      <button class="sr block" data-i="${b}"><span class="sr-mk">${Me(_.type==="address"?"site":_.type)}</span><b>${ni(_.title)}</b>
      <span class="mono small" dir="ltr">${ni(_.address)}</span></button>`).join("")||(h?`<p class="muted">${l("No local results.")}</p>`:""),h&&!g.length&&!x.length){let _=document.createElement("p");_.className="muted",_.textContent=l("No local results."),t.insertBefore(_,t.firstChild)}t.querySelectorAll("[data-i]").forEach(_=>_.onclick=()=>{d(e.value),$a(y[+_.dataset.i])}),i.innerHTML="",a(),o.innerHTML=x.length?`<h3>${l("In your notes and tasks")}</h3>`+x.slice(0,8).map((_,b)=>`<button class="sr block" data-da="${_.app}" data-q="${ni(String(_.text).slice(0,60))}" data-nid="${ni(_.id||"")}"><span class="sr-mk">${Me(_.app==="todo"?"task":"note")}</span><b>${ni(String(_.text).slice(0,80))}</b></button>`).join(""):"",o.querySelectorAll("[data-da]").forEach(_=>_.onclick=()=>{d(e.value),Ie(_.dataset.da,{params:{q:_.dataset.q,noteId:_.dataset.nid||null}})}),h.length>=2&&n_().then(_=>{if(f!==s||!_)return;let b=_.filter(A=>A.name.toLowerCase().includes(h)||Tt(A).toLowerCase().includes(h)||A.address.includes(h)||(A.desc||"").toLowerCase().includes(h)).slice(0,10);b.length&&(i.innerHTML=`<h3>${l("On the Network")}</h3>`+b.map(A=>`
          <button class="sr block" data-nav="${ni(A.address)}"><span>${Kt(A.kind)}</span><b>${ni(Tt(A))}</b>
          <span class="badge net">${l("NETWORK")}</span>
          <span class="mono small" dir="ltr">${ni(A.address)}</span></button>`).join(""),i.querySelectorAll("[data-nav]").forEach(A=>A.onclick=()=>{d(e.value),window.__omni.openAddress(A.dataset.nav)}))})},u=-1,m=()=>[...t.querySelectorAll("[data-i]")],p=()=>m().forEach((h,f)=>h.classList.toggle("sel",f===u));e.oninput=c,e.onkeydown=h=>{if(h.key==="ArrowDown"||h.key==="ArrowUp"){let f=m().length;if(!f)return;h.preventDefault(),u=h.key==="ArrowDown"?(u+1)%f:u<=0?f-1:u-1,p();let y=m()[u];y&&y.scrollIntoView&&y.scrollIntoView({block:"nearest"});return}if(h.key==="Enter")if(d(e.value),e.value.trim().startsWith("cortex://"))window.__omni.openAddress(e.value.trim());else{let f=m(),y=u>=0&&f[u]||f[0];y&&y.click()}},a(),setTimeout(()=>e.focus(),50)}Oe();var jh="166";var i_=0,Bm=1,s_=2;var Yg=1,r_=2,li=3,Oi=0,qt=1,gn=2,Di=0,Mr=1,zm=2,Hm=3,Vm=4,o_=5,Es=100,a_=101,l_=102,c_=103,d_=104,u_=200,h_=201,p_=202,f_=203,Uu=204,Ou=205,m_=206,g_=207,v_=208,y_=209,x_=210,__=211,w_=212,b_=213,S_=214,M_=0,E_=1,A_=2,Sl=3,T_=4,C_=5,R_=6,k_=7,Kg=0,L_=1,P_=2,Ni=0,I_=1,D_=2,N_=3,U_=4,O_=5,$_=6,F_=7;var jg=300,Cr=301,Rr=302,$u=303,Fu=304,ic=306,Bu=1e3,Ts=1001,zu=1002,ln=1003,B_=1004;var Ha=1005;var vn=1006,ru=1007;var Cs=1008;var hi=1009,Jg=1010,Zg=1011,To=1012,Jh=1013,ks=1014,di=1015,Uo=1016,Zh=1017,Qh=1018,kr=1020,Qg=35902,ev=1021,tv=1022,yn=1023,nv=1024,iv=1025,Er=1026,Lr=1027,sv=1028,ep=1029,rv=1030,tp=1031;var np=1033,yl=33776,xl=33777,_l=33778,wl=33779,Hu=35840,Vu=35841,qu=35842,Wu=35843,Gu=36196,Xu=37492,Yu=37496,Ku=37808,ju=37809,Ju=37810,Zu=37811,Qu=37812,eh=37813,th=37814,nh=37815,ih=37816,sh=37817,rh=37818,oh=37819,ah=37820,lh=37821,bl=36492,ch=36494,dh=36495,ov=36283,uh=36284,hh=36285,ph=36286;var Ml=2300,fh=2301,ou=2302,qm=2400,Wm=2401,Gm=2402;var z_=3200,H_=3201,av=0,V_=1,Ii="",Nn="srgb",Bi="srgb-linear",ip="display-p3",sc="display-p3-linear",El="linear",ot="srgb",Al="rec709",Tl="p3";var tr=7680;var Xm=519,q_=512,W_=513,G_=514,lv=515,X_=516,Y_=517,K_=518,j_=519,mh=35044;var Ym="300 es",ui=2e3,Cl=2001,$i=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){if(this._listeners===void 0)return!1;let i=this._listeners;return i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){if(this._listeners===void 0)return;let s=this._listeners[e];if(s!==void 0){let r=s.indexOf(t);r!==-1&&s.splice(r,1)}}dispatchEvent(e){if(this._listeners===void 0)return;let i=this._listeners[e.type];if(i!==void 0){e.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,e);e.target=null}}},Ut=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"];var au=Math.PI/180,gh=180/Math.PI;function Ui(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(Ut[n&255]+Ut[n>>8&255]+Ut[n>>16&255]+Ut[n>>24&255]+"-"+Ut[e&255]+Ut[e>>8&255]+"-"+Ut[e>>16&15|64]+Ut[e>>24&255]+"-"+Ut[t&63|128]+Ut[t>>8&255]+"-"+Ut[t>>16&255]+Ut[t>>24&255]+Ut[i&255]+Ut[i>>8&255]+Ut[i>>16&255]+Ut[i>>24&255]).toLowerCase()}function Vt(n,e,t){return Math.max(e,Math.min(t,n))}function J_(n,e){return(n%e+e)%e}function lu(n,e,t){return(1-t)*n+t*e}function On(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function rt(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var Pe=class n{constructor(e=0,t=0){n.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Vt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),s=Math.sin(t),r=this.x-e.x,o=this.y-e.y;return this.x=r*i-o*s+e.x,this.y=r*s+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},ze=class n{constructor(e,t,i,s,r,o,a,d,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,d,c)}set(e,t,i,s,r,o,a,d,c){let u=this.elements;return u[0]=e,u[1]=s,u[2]=a,u[3]=t,u[4]=r,u[5]=d,u[6]=i,u[7]=o,u[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[3],d=i[6],c=i[1],u=i[4],m=i[7],p=i[2],h=i[5],f=i[8],y=s[0],g=s[3],v=s[6],x=s[1],_=s[4],b=s[7],A=s[2],T=s[5],E=s[8];return r[0]=o*y+a*x+d*A,r[3]=o*g+a*_+d*T,r[6]=o*v+a*b+d*E,r[1]=c*y+u*x+m*A,r[4]=c*g+u*_+m*T,r[7]=c*v+u*b+m*E,r[2]=p*y+h*x+f*A,r[5]=p*g+h*_+f*T,r[8]=p*v+h*b+f*E,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],d=e[6],c=e[7],u=e[8];return t*o*u-t*a*c-i*r*u+i*a*d+s*r*c-s*o*d}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],d=e[6],c=e[7],u=e[8],m=u*o-a*c,p=a*d-u*r,h=c*r-o*d,f=t*m+i*p+s*h;if(f===0)return this.set(0,0,0,0,0,0,0,0,0);let y=1/f;return e[0]=m*y,e[1]=(s*c-u*i)*y,e[2]=(a*i-s*o)*y,e[3]=p*y,e[4]=(u*t-s*d)*y,e[5]=(s*r-a*t)*y,e[6]=h*y,e[7]=(i*d-c*t)*y,e[8]=(o*t-i*r)*y,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,r,o,a){let d=Math.cos(r),c=Math.sin(r);return this.set(i*d,i*c,-i*(d*o+c*a)+o+e,-s*c,s*d,-s*(-c*o+d*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(cu.makeScale(e,t)),this}rotate(e){return this.premultiply(cu.makeRotation(-e)),this}translate(e,t){return this.premultiply(cu.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}},cu=new ze;function cv(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function Rl(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function Z_(){let n=Rl("canvas");return n.style.display="block",n}var Km={};function sp(n){n in Km||(Km[n]=!0,console.warn(n))}function Q_(n,e,t){return new Promise(function(i,s){function r(){switch(n.clientWaitSync(e,n.SYNC_FLUSH_COMMANDS_BIT,0)){case n.WAIT_FAILED:s();break;case n.TIMEOUT_EXPIRED:setTimeout(r,t);break;default:i()}}setTimeout(r,t)})}var jm=new ze().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),Jm=new ze().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),Va={[Bi]:{transfer:El,primaries:Al,toReference:n=>n,fromReference:n=>n},[Nn]:{transfer:ot,primaries:Al,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[sc]:{transfer:El,primaries:Tl,toReference:n=>n.applyMatrix3(Jm),fromReference:n=>n.applyMatrix3(jm)},[ip]:{transfer:ot,primaries:Tl,toReference:n=>n.convertSRGBToLinear().applyMatrix3(Jm),fromReference:n=>n.applyMatrix3(jm).convertLinearToSRGB()}},ew=new Set([Bi,sc]),nt={enabled:!0,_workingColorSpace:Bi,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!ew.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,e,t){if(this.enabled===!1||e===t||!e||!t)return n;let i=Va[e].toReference,s=Va[t].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,e){return this.convert(n,this._workingColorSpace,e)},toWorkingColorSpace:function(n,e){return this.convert(n,e,this._workingColorSpace)},getPrimaries:function(n){return Va[n].primaries},getTransfer:function(n){return n===Ii?El:Va[n].transfer}};function Ar(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function du(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var nr,vh=class{static getDataURL(e){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let t;if(e instanceof HTMLCanvasElement)t=e;else{nr===void 0&&(nr=Rl("canvas")),nr.width=e.width,nr.height=e.height;let i=nr.getContext("2d");e instanceof ImageData?i.putImageData(e,0,0):i.drawImage(e,0,0,e.width,e.height),t=nr}return t.width>2048||t.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",e),t.toDataURL("image/jpeg",.6)):t.toDataURL("image/png")}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Rl("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let s=i.getImageData(0,0,e.width,e.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=Ar(r[o]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(Ar(t[i]/255)*255):t[i]=Ar(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},tw=0,kl=class{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:tw++}),this.uuid=Ui(),this.data=e,this.dataReady=!0,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(uu(s[o].image)):r.push(uu(s[o]))}else r=uu(s);i.url=r}return t||(e.images[this.uuid]=i),i}};function uu(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?vh.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var nw=0,Qt=class n extends $i{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=Ts,s=Ts,r=vn,o=Cs,a=yn,d=hi,c=n.DEFAULT_ANISOTROPY,u=Ii){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:nw++}),this.uuid=Ui(),this.name="",this.source=new kl(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=d,this.offset=new Pe(0,0),this.repeat=new Pe(1,1),this.center=new Pe(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new ze,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.pmremVersion=0}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==jg)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case Bu:e.x=e.x-Math.floor(e.x);break;case Ts:e.x=e.x<0?0:1;break;case zu:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case Bu:e.y=e.y-Math.floor(e.y);break;case Ts:e.y=e.y<0?0:1;break;case zu:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};Qt.DEFAULT_IMAGE=null;Qt.DEFAULT_MAPPING=jg;Qt.DEFAULT_ANISOTROPY=1;var Mt=class n{constructor(e=0,t=0,i=0,s=1){n.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*t+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*t+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*t+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,r,d=e.elements,c=d[0],u=d[4],m=d[8],p=d[1],h=d[5],f=d[9],y=d[2],g=d[6],v=d[10];if(Math.abs(u-p)<.01&&Math.abs(m-y)<.01&&Math.abs(f-g)<.01){if(Math.abs(u+p)<.1&&Math.abs(m+y)<.1&&Math.abs(f+g)<.1&&Math.abs(c+h+v-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let _=(c+1)/2,b=(h+1)/2,A=(v+1)/2,T=(u+p)/4,E=(m+y)/4,w=(f+g)/4;return _>b&&_>A?_<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(_),s=T/i,r=E/i):b>A?b<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(b),i=T/s,r=w/s):A<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(A),i=E/r,s=w/r),this.set(i,s,r,t),this}let x=Math.sqrt((g-f)*(g-f)+(m-y)*(m-y)+(p-u)*(p-u));return Math.abs(x)<.001&&(x=1),this.x=(g-f)/x,this.y=(m-y)/x,this.z=(p-u)/x,this.w=Math.acos((c+h+v-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this.w=Math.max(e.w,Math.min(t.w,this.w)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this.w=Math.max(e,Math.min(t,this.w)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},yh=class extends $i{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new Mt(0,0,e,t),this.scissorTest=!1,this.viewport=new Mt(0,0,e,t);let s={width:e,height:t,depth:1};i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:vn,depthBuffer:!0,stencilBuffer:!1,resolveDepthBuffer:!0,resolveStencilBuffer:!0,depthTexture:null,samples:0,count:1},i);let r=new Qt(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace);r.flipY=!1,r.generateMipmaps=i.generateMipmaps,r.internalFormat=i.internalFormat,this.textures=[];let o=i.count;for(let a=0;a<o;a++)this.textures[a]=r.clone(),this.textures[a].isRenderTargetTexture=!0;this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.resolveDepthBuffer=i.resolveDepthBuffer,this.resolveStencilBuffer=i.resolveStencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}setSize(e,t,i=1){if(this.width!==e||this.height!==t||this.depth!==i){this.width=e,this.height=t,this.depth=i;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=e,this.textures[s].image.height=t,this.textures[s].image.depth=i;this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let i=0,s=e.textures.length;i<s;i++)this.textures[i]=e.textures[i].clone(),this.textures[i].isRenderTargetTexture=!0;let t=Object.assign({},e.texture.image);return this.texture.source=new kl(t),this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},pi=class extends yh{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},Ll=class extends Qt{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=ln,this.minFilter=ln,this.wrapR=Ts,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var xh=class extends Qt{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=ln,this.minFilter=ln,this.wrapR=Ts,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var Fi=class{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,r,o,a){let d=i[s+0],c=i[s+1],u=i[s+2],m=i[s+3],p=r[o+0],h=r[o+1],f=r[o+2],y=r[o+3];if(a===0){e[t+0]=d,e[t+1]=c,e[t+2]=u,e[t+3]=m;return}if(a===1){e[t+0]=p,e[t+1]=h,e[t+2]=f,e[t+3]=y;return}if(m!==y||d!==p||c!==h||u!==f){let g=1-a,v=d*p+c*h+u*f+m*y,x=v>=0?1:-1,_=1-v*v;if(_>Number.EPSILON){let A=Math.sqrt(_),T=Math.atan2(A,v*x);g=Math.sin(g*T)/A,a=Math.sin(a*T)/A}let b=a*x;if(d=d*g+p*b,c=c*g+h*b,u=u*g+f*b,m=m*g+y*b,g===1-a){let A=1/Math.sqrt(d*d+c*c+u*u+m*m);d*=A,c*=A,u*=A,m*=A}}e[t]=d,e[t+1]=c,e[t+2]=u,e[t+3]=m}static multiplyQuaternionsFlat(e,t,i,s,r,o){let a=i[s],d=i[s+1],c=i[s+2],u=i[s+3],m=r[o],p=r[o+1],h=r[o+2],f=r[o+3];return e[t]=a*f+u*m+d*h-c*p,e[t+1]=d*f+u*p+c*m-a*h,e[t+2]=c*f+u*h+a*p-d*m,e[t+3]=u*f-a*m-d*p-c*h,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,s=e._y,r=e._z,o=e._order,a=Math.cos,d=Math.sin,c=a(i/2),u=a(s/2),m=a(r/2),p=d(i/2),h=d(s/2),f=d(r/2);switch(o){case"XYZ":this._x=p*u*m+c*h*f,this._y=c*h*m-p*u*f,this._z=c*u*f+p*h*m,this._w=c*u*m-p*h*f;break;case"YXZ":this._x=p*u*m+c*h*f,this._y=c*h*m-p*u*f,this._z=c*u*f-p*h*m,this._w=c*u*m+p*h*f;break;case"ZXY":this._x=p*u*m-c*h*f,this._y=c*h*m+p*u*f,this._z=c*u*f+p*h*m,this._w=c*u*m-p*h*f;break;case"ZYX":this._x=p*u*m-c*h*f,this._y=c*h*m+p*u*f,this._z=c*u*f-p*h*m,this._w=c*u*m+p*h*f;break;case"YZX":this._x=p*u*m+c*h*f,this._y=c*h*m+p*u*f,this._z=c*u*f-p*h*m,this._w=c*u*m-p*h*f;break;case"XZY":this._x=p*u*m-c*h*f,this._y=c*h*m-p*u*f,this._z=c*u*f+p*h*m,this._w=c*u*m+p*h*f;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],s=t[4],r=t[8],o=t[1],a=t[5],d=t[9],c=t[2],u=t[6],m=t[10],p=i+a+m;if(p>0){let h=.5/Math.sqrt(p+1);this._w=.25/h,this._x=(u-d)*h,this._y=(r-c)*h,this._z=(o-s)*h}else if(i>a&&i>m){let h=2*Math.sqrt(1+i-a-m);this._w=(u-d)/h,this._x=.25*h,this._y=(s+o)/h,this._z=(r+c)/h}else if(a>m){let h=2*Math.sqrt(1+a-i-m);this._w=(r-c)/h,this._x=(s+o)/h,this._y=.25*h,this._z=(d+u)/h}else{let h=2*Math.sqrt(1+m-i-a);this._w=(o-s)/h,this._x=(r+c)/h,this._y=(d+u)/h,this._z=.25*h}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(Vt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,s=e._y,r=e._z,o=e._w,a=t._x,d=t._y,c=t._z,u=t._w;return this._x=i*u+o*a+s*c-r*d,this._y=s*u+o*d+r*a-i*c,this._z=r*u+o*c+i*d-s*a,this._w=o*u-i*a-s*d-r*c,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*e._w+i*e._x+s*e._y+r*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let d=1-a*a;if(d<=Number.EPSILON){let h=1-t;return this._w=h*o+t*this._w,this._x=h*i+t*this._x,this._y=h*s+t*this._y,this._z=h*r+t*this._z,this.normalize(),this}let c=Math.sqrt(d),u=Math.atan2(c,a),m=Math.sin((1-t)*u)/c,p=Math.sin(t*u)/c;return this._w=o*m+this._w*p,this._x=i*m+this._x*p,this._y=s*m+this._y*p,this._z=r*m+this._z*p,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),i=Math.random(),s=Math.sqrt(1-i),r=Math.sqrt(i);return this.set(s*Math.sin(e),s*Math.cos(e),r*Math.sin(t),r*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},H=class n{constructor(e=0,t=0,i=0){n.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Zm.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Zm.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6]*s,this.y=r[1]*t+r[4]*i+r[7]*s,this.z=r[2]*t+r[5]*i+r[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,s=this.z,r=e.elements,o=1/(r[3]*t+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*t+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*t+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*t+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,s=this.z,r=e.x,o=e.y,a=e.z,d=e.w,c=2*(o*s-a*i),u=2*(a*t-r*s),m=2*(r*i-o*t);return this.x=t+d*c+o*m-a*u,this.y=i+d*u+a*c-r*m,this.z=s+d*m+r*u-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,s=this.z,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s,this.y=r[1]*t+r[5]*i+r[9]*s,this.z=r[2]*t+r[6]*i+r[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=Math.max(e.x,Math.min(t.x,this.x)),this.y=Math.max(e.y,Math.min(t.y,this.y)),this.z=Math.max(e.z,Math.min(t.z,this.z)),this}clampScalar(e,t){return this.x=Math.max(e,Math.min(t,this.x)),this.y=Math.max(e,Math.min(t,this.y)),this.z=Math.max(e,Math.min(t,this.z)),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(e,Math.min(t,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,s=e.y,r=e.z,o=t.x,a=t.y,d=t.z;return this.x=s*d-r*a,this.y=r*o-i*d,this.z=i*a-s*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return hu.copy(this).projectOnVector(e),this.sub(hu)}reflect(e){return this.sub(hu.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(Vt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,i=Math.sqrt(1-t*t);return this.x=i*Math.cos(e),this.y=t,this.z=i*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},hu=new H,Zm=new Fi,Ls=class{constructor(e=new H(1/0,1/0,1/0),t=new H(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(pn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(pn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=pn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let r=i.getAttribute("position");if(t===!0&&r!==void 0&&e.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)e.isMesh===!0?e.getVertexPosition(o,pn):pn.fromBufferAttribute(r,o),pn.applyMatrix4(e.matrixWorld),this.expandByPoint(pn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),qa.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),qa.copy(i.boundingBox)),qa.applyMatrix4(e.matrixWorld),this.union(qa)}let s=e.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],t);return this}containsPoint(e){return!(e.x<this.min.x||e.x>this.max.x||e.y<this.min.y||e.y>this.max.y||e.z<this.min.z||e.z>this.max.z)}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return!(e.max.x<this.min.x||e.min.x>this.max.x||e.max.y<this.min.y||e.min.y>this.max.y||e.max.z<this.min.z||e.min.z>this.max.z)}intersectsSphere(e){return this.clampPoint(e.center,pn),pn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(vo),Wa.subVectors(this.max,vo),ir.subVectors(e.a,vo),sr.subVectors(e.b,vo),rr.subVectors(e.c,vo),Ti.subVectors(sr,ir),Ci.subVectors(rr,sr),ys.subVectors(ir,rr);let t=[0,-Ti.z,Ti.y,0,-Ci.z,Ci.y,0,-ys.z,ys.y,Ti.z,0,-Ti.x,Ci.z,0,-Ci.x,ys.z,0,-ys.x,-Ti.y,Ti.x,0,-Ci.y,Ci.x,0,-ys.y,ys.x,0];return!pu(t,ir,sr,rr,Wa)||(t=[1,0,0,0,1,0,0,0,1],!pu(t,ir,sr,rr,Wa))?!1:(Ga.crossVectors(Ti,Ci),t=[Ga.x,Ga.y,Ga.z],pu(t,ir,sr,rr,Wa))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,pn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(pn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(ii[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),ii[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),ii[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),ii[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),ii[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),ii[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),ii[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),ii[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(ii),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}},ii=[new H,new H,new H,new H,new H,new H,new H,new H],pn=new H,qa=new Ls,ir=new H,sr=new H,rr=new H,Ti=new H,Ci=new H,ys=new H,vo=new H,Wa=new H,Ga=new H,xs=new H;function pu(n,e,t,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){xs.fromArray(n,r);let a=s.x*Math.abs(xs.x)+s.y*Math.abs(xs.y)+s.z*Math.abs(xs.z),d=e.dot(xs),c=t.dot(xs),u=i.dot(xs);if(Math.max(-Math.max(d,c,u),Math.min(d,c,u))>a)return!1}return!0}var iw=new Ls,yo=new H,fu=new H,Ps=class{constructor(e=new H,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):iw.setFromPoints(e).getCenter(i);let s=0;for(let r=0,o=e.length;r<o;r++)s=Math.max(s,i.distanceToSquared(e[r]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;yo.subVectors(e,this.center);let t=yo.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(yo,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(fu.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(yo.copy(e.center).add(fu)),this.expandByPoint(yo.copy(e.center).sub(fu))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}},si=new H,mu=new H,Xa=new H,Ri=new H,gu=new H,Ya=new H,vu=new H,Co=class{constructor(e=new H,t=new H(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,si)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=si.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(si.copy(this.origin).addScaledVector(this.direction,t),si.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){mu.copy(e).add(t).multiplyScalar(.5),Xa.copy(t).sub(e).normalize(),Ri.copy(this.origin).sub(mu);let r=e.distanceTo(t)*.5,o=-this.direction.dot(Xa),a=Ri.dot(this.direction),d=-Ri.dot(Xa),c=Ri.lengthSq(),u=Math.abs(1-o*o),m,p,h,f;if(u>0)if(m=o*d-a,p=o*a-d,f=r*u,m>=0)if(p>=-f)if(p<=f){let y=1/u;m*=y,p*=y,h=m*(m+o*p+2*a)+p*(o*m+p+2*d)+c}else p=r,m=Math.max(0,-(o*p+a)),h=-m*m+p*(p+2*d)+c;else p=-r,m=Math.max(0,-(o*p+a)),h=-m*m+p*(p+2*d)+c;else p<=-f?(m=Math.max(0,-(-o*r+a)),p=m>0?-r:Math.min(Math.max(-r,-d),r),h=-m*m+p*(p+2*d)+c):p<=f?(m=0,p=Math.min(Math.max(-r,-d),r),h=p*(p+2*d)+c):(m=Math.max(0,-(o*r+a)),p=m>0?r:Math.min(Math.max(-r,-d),r),h=-m*m+p*(p+2*d)+c);else p=o>0?-r:r,m=Math.max(0,-(o*p+a)),h=-m*m+p*(p+2*d)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,m),s&&s.copy(mu).addScaledVector(Xa,p),h}intersectSphere(e,t){si.subVectors(e.center,this.origin);let i=si.dot(this.direction),s=si.dot(si)-i*i,r=e.radius*e.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,d=i+o;return d<0?null:a<0?this.at(d,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,r,o,a,d,c=1/this.direction.x,u=1/this.direction.y,m=1/this.direction.z,p=this.origin;return c>=0?(i=(e.min.x-p.x)*c,s=(e.max.x-p.x)*c):(i=(e.max.x-p.x)*c,s=(e.min.x-p.x)*c),u>=0?(r=(e.min.y-p.y)*u,o=(e.max.y-p.y)*u):(r=(e.max.y-p.y)*u,o=(e.min.y-p.y)*u),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),m>=0?(a=(e.min.z-p.z)*m,d=(e.max.z-p.z)*m):(a=(e.max.z-p.z)*m,d=(e.min.z-p.z)*m),i>d||a>s)||((a>i||i!==i)&&(i=a),(d<s||s!==s)&&(s=d),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,si)!==null}intersectTriangle(e,t,i,s,r){gu.subVectors(t,e),Ya.subVectors(i,e),vu.crossVectors(gu,Ya);let o=this.direction.dot(vu),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;Ri.subVectors(this.origin,e);let d=a*this.direction.dot(Ya.crossVectors(Ri,Ya));if(d<0)return null;let c=a*this.direction.dot(gu.cross(Ri));if(c<0||d+c>o)return null;let u=-a*Ri.dot(vu);return u<0?null:this.at(u/o,r)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},ut=class n{constructor(e,t,i,s,r,o,a,d,c,u,m,p,h,f,y,g){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,r,o,a,d,c,u,m,p,h,f,y,g)}set(e,t,i,s,r,o,a,d,c,u,m,p,h,f,y,g){let v=this.elements;return v[0]=e,v[4]=t,v[8]=i,v[12]=s,v[1]=r,v[5]=o,v[9]=a,v[13]=d,v[2]=c,v[6]=u,v[10]=m,v[14]=p,v[3]=h,v[7]=f,v[11]=y,v[15]=g,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){let t=this.elements,i=e.elements,s=1/or.setFromMatrixColumn(e,0).length(),r=1/or.setFromMatrixColumn(e,1).length(),o=1/or.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*r,t[5]=i[5]*r,t[6]=i[6]*r,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,s=e.y,r=e.z,o=Math.cos(i),a=Math.sin(i),d=Math.cos(s),c=Math.sin(s),u=Math.cos(r),m=Math.sin(r);if(e.order==="XYZ"){let p=o*u,h=o*m,f=a*u,y=a*m;t[0]=d*u,t[4]=-d*m,t[8]=c,t[1]=h+f*c,t[5]=p-y*c,t[9]=-a*d,t[2]=y-p*c,t[6]=f+h*c,t[10]=o*d}else if(e.order==="YXZ"){let p=d*u,h=d*m,f=c*u,y=c*m;t[0]=p+y*a,t[4]=f*a-h,t[8]=o*c,t[1]=o*m,t[5]=o*u,t[9]=-a,t[2]=h*a-f,t[6]=y+p*a,t[10]=o*d}else if(e.order==="ZXY"){let p=d*u,h=d*m,f=c*u,y=c*m;t[0]=p-y*a,t[4]=-o*m,t[8]=f+h*a,t[1]=h+f*a,t[5]=o*u,t[9]=y-p*a,t[2]=-o*c,t[6]=a,t[10]=o*d}else if(e.order==="ZYX"){let p=o*u,h=o*m,f=a*u,y=a*m;t[0]=d*u,t[4]=f*c-h,t[8]=p*c+y,t[1]=d*m,t[5]=y*c+p,t[9]=h*c-f,t[2]=-c,t[6]=a*d,t[10]=o*d}else if(e.order==="YZX"){let p=o*d,h=o*c,f=a*d,y=a*c;t[0]=d*u,t[4]=y-p*m,t[8]=f*m+h,t[1]=m,t[5]=o*u,t[9]=-a*u,t[2]=-c*u,t[6]=h*m+f,t[10]=p-y*m}else if(e.order==="XZY"){let p=o*d,h=o*c,f=a*d,y=a*c;t[0]=d*u,t[4]=-m,t[8]=c*u,t[1]=p*m+y,t[5]=o*u,t[9]=h*m-f,t[2]=f*m-h,t[6]=a*u,t[10]=y*m+p}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(sw,e,rw)}lookAt(e,t,i){let s=this.elements;return jt.subVectors(e,t),jt.lengthSq()===0&&(jt.z=1),jt.normalize(),ki.crossVectors(i,jt),ki.lengthSq()===0&&(Math.abs(i.z)===1?jt.x+=1e-4:jt.z+=1e-4,jt.normalize(),ki.crossVectors(i,jt)),ki.normalize(),Ka.crossVectors(jt,ki),s[0]=ki.x,s[4]=Ka.x,s[8]=jt.x,s[1]=ki.y,s[5]=Ka.y,s[9]=jt.y,s[2]=ki.z,s[6]=Ka.z,s[10]=jt.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,s=t.elements,r=this.elements,o=i[0],a=i[4],d=i[8],c=i[12],u=i[1],m=i[5],p=i[9],h=i[13],f=i[2],y=i[6],g=i[10],v=i[14],x=i[3],_=i[7],b=i[11],A=i[15],T=s[0],E=s[4],w=s[8],M=s[12],S=s[1],k=s[5],N=s[9],O=s[13],$=s[2],P=s[6],F=s[10],W=s[14],I=s[3],J=s[7],j=s[11],Z=s[15];return r[0]=o*T+a*S+d*$+c*I,r[4]=o*E+a*k+d*P+c*J,r[8]=o*w+a*N+d*F+c*j,r[12]=o*M+a*O+d*W+c*Z,r[1]=u*T+m*S+p*$+h*I,r[5]=u*E+m*k+p*P+h*J,r[9]=u*w+m*N+p*F+h*j,r[13]=u*M+m*O+p*W+h*Z,r[2]=f*T+y*S+g*$+v*I,r[6]=f*E+y*k+g*P+v*J,r[10]=f*w+y*N+g*F+v*j,r[14]=f*M+y*O+g*W+v*Z,r[3]=x*T+_*S+b*$+A*I,r[7]=x*E+_*k+b*P+A*J,r[11]=x*w+_*N+b*F+A*j,r[15]=x*M+_*O+b*W+A*Z,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],s=e[8],r=e[12],o=e[1],a=e[5],d=e[9],c=e[13],u=e[2],m=e[6],p=e[10],h=e[14],f=e[3],y=e[7],g=e[11],v=e[15];return f*(+r*d*m-s*c*m-r*a*p+i*c*p+s*a*h-i*d*h)+y*(+t*d*h-t*c*p+r*o*p-s*o*h+s*c*u-r*d*u)+g*(+t*c*m-t*a*h-r*o*m+i*o*h+r*a*u-i*c*u)+v*(-s*a*u-t*d*m+t*a*p+s*o*m-i*o*p+i*d*u)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],s=e[2],r=e[3],o=e[4],a=e[5],d=e[6],c=e[7],u=e[8],m=e[9],p=e[10],h=e[11],f=e[12],y=e[13],g=e[14],v=e[15],x=m*g*c-y*p*c+y*d*h-a*g*h-m*d*v+a*p*v,_=f*p*c-u*g*c-f*d*h+o*g*h+u*d*v-o*p*v,b=u*y*c-f*m*c+f*a*h-o*y*h-u*a*v+o*m*v,A=f*m*d-u*y*d-f*a*p+o*y*p+u*a*g-o*m*g,T=t*x+i*_+s*b+r*A;if(T===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let E=1/T;return e[0]=x*E,e[1]=(y*p*r-m*g*r-y*s*h+i*g*h+m*s*v-i*p*v)*E,e[2]=(a*g*r-y*d*r+y*s*c-i*g*c-a*s*v+i*d*v)*E,e[3]=(m*d*r-a*p*r-m*s*c+i*p*c+a*s*h-i*d*h)*E,e[4]=_*E,e[5]=(u*g*r-f*p*r+f*s*h-t*g*h-u*s*v+t*p*v)*E,e[6]=(f*d*r-o*g*r-f*s*c+t*g*c+o*s*v-t*d*v)*E,e[7]=(o*p*r-u*d*r+u*s*c-t*p*c-o*s*h+t*d*h)*E,e[8]=b*E,e[9]=(f*m*r-u*y*r-f*i*h+t*y*h+u*i*v-t*m*v)*E,e[10]=(o*y*r-f*a*r+f*i*c-t*y*c-o*i*v+t*a*v)*E,e[11]=(u*a*r-o*m*r-u*i*c+t*m*c+o*i*h-t*a*h)*E,e[12]=A*E,e[13]=(u*y*s-f*m*s+f*i*p-t*y*p-u*i*g+t*m*g)*E,e[14]=(f*a*s-o*y*s-f*i*d+t*y*d+o*i*g-t*a*g)*E,e[15]=(o*m*s-u*a*s+u*i*d-t*m*d-o*i*p+t*a*p)*E,this}scale(e){let t=this.elements,i=e.x,s=e.y,r=e.z;return t[0]*=i,t[4]*=s,t[8]*=r,t[1]*=i,t[5]*=s,t[9]*=r,t[2]*=i,t[6]*=s,t[10]*=r,t[3]*=i,t[7]*=s,t[11]*=r,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),s=Math.sin(t),r=1-i,o=e.x,a=e.y,d=e.z,c=r*o,u=r*a;return this.set(c*o+i,c*a-s*d,c*d+s*a,0,c*a+s*d,u*a+i,u*d-s*o,0,c*d-s*a,u*d+s*o,r*d*d+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,r,o){return this.set(1,i,r,0,e,1,o,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){let s=this.elements,r=t._x,o=t._y,a=t._z,d=t._w,c=r+r,u=o+o,m=a+a,p=r*c,h=r*u,f=r*m,y=o*u,g=o*m,v=a*m,x=d*c,_=d*u,b=d*m,A=i.x,T=i.y,E=i.z;return s[0]=(1-(y+v))*A,s[1]=(h+b)*A,s[2]=(f-_)*A,s[3]=0,s[4]=(h-b)*T,s[5]=(1-(p+v))*T,s[6]=(g+x)*T,s[7]=0,s[8]=(f+_)*E,s[9]=(g-x)*E,s[10]=(1-(p+y))*E,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){let s=this.elements,r=or.set(s[0],s[1],s[2]).length(),o=or.set(s[4],s[5],s[6]).length(),a=or.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),e.x=s[12],e.y=s[13],e.z=s[14],fn.copy(this);let c=1/r,u=1/o,m=1/a;return fn.elements[0]*=c,fn.elements[1]*=c,fn.elements[2]*=c,fn.elements[4]*=u,fn.elements[5]*=u,fn.elements[6]*=u,fn.elements[8]*=m,fn.elements[9]*=m,fn.elements[10]*=m,t.setFromRotationMatrix(fn),i.x=r,i.y=o,i.z=a,this}makePerspective(e,t,i,s,r,o,a=ui){let d=this.elements,c=2*r/(t-e),u=2*r/(i-s),m=(t+e)/(t-e),p=(i+s)/(i-s),h,f;if(a===ui)h=-(o+r)/(o-r),f=-2*o*r/(o-r);else if(a===Cl)h=-o/(o-r),f=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return d[0]=c,d[4]=0,d[8]=m,d[12]=0,d[1]=0,d[5]=u,d[9]=p,d[13]=0,d[2]=0,d[6]=0,d[10]=h,d[14]=f,d[3]=0,d[7]=0,d[11]=-1,d[15]=0,this}makeOrthographic(e,t,i,s,r,o,a=ui){let d=this.elements,c=1/(t-e),u=1/(i-s),m=1/(o-r),p=(t+e)*c,h=(i+s)*u,f,y;if(a===ui)f=(o+r)*m,y=-2*m;else if(a===Cl)f=r*m,y=-1*m;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return d[0]=2*c,d[4]=0,d[8]=0,d[12]=-p,d[1]=0,d[5]=2*u,d[9]=0,d[13]=-h,d[2]=0,d[6]=0,d[10]=y,d[14]=-f,d[3]=0,d[7]=0,d[11]=0,d[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}},or=new H,fn=new ut,sw=new H(0,0,0),rw=new H(1,1,1),ki=new H,Ka=new H,jt=new H,Qm=new ut,eg=new Fi,$n=class n{constructor(e=0,t=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let s=e.elements,r=s[0],o=s[4],a=s[8],d=s[1],c=s[5],u=s[9],m=s[2],p=s[6],h=s[10];switch(t){case"XYZ":this._y=Math.asin(Vt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-u,h),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(p,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Vt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(a,h),this._z=Math.atan2(d,c)):(this._y=Math.atan2(-m,r),this._z=0);break;case"ZXY":this._x=Math.asin(Vt(p,-1,1)),Math.abs(p)<.9999999?(this._y=Math.atan2(-m,h),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(d,r));break;case"ZYX":this._y=Math.asin(-Vt(m,-1,1)),Math.abs(m)<.9999999?(this._x=Math.atan2(p,h),this._z=Math.atan2(d,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Vt(d,-1,1)),Math.abs(d)<.9999999?(this._x=Math.atan2(-u,c),this._y=Math.atan2(-m,r)):(this._x=0,this._y=Math.atan2(a,h));break;case"XZY":this._z=Math.asin(-Vt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(p,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-u,h),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return Qm.makeRotationFromQuaternion(e),this.setFromRotationMatrix(Qm,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return eg.setFromEuler(this),this.setFromQuaternion(eg,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};$n.DEFAULT_ORDER="XYZ";var Pl=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},ow=0,tg=new H,ar=new Fi,ri=new ut,ja=new H,xo=new H,aw=new H,lw=new Fi,ng=new H(1,0,0),ig=new H(0,1,0),sg=new H(0,0,1),rg={type:"added"},cw={type:"removed"},lr={type:"childadded",child:null},yu={type:"childremoved",child:null},Rt=class n extends $i{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:ow++}),this.uuid=Ui(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new H,t=new $n,i=new Fi,s=new H(1,1,1);function r(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new ut},normalMatrix:{value:new ze}}),this.matrix=new ut,this.matrixWorld=new ut,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Pl,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return ar.setFromAxisAngle(e,t),this.quaternion.multiply(ar),this}rotateOnWorldAxis(e,t){return ar.setFromAxisAngle(e,t),this.quaternion.premultiply(ar),this}rotateX(e){return this.rotateOnAxis(ng,e)}rotateY(e){return this.rotateOnAxis(ig,e)}rotateZ(e){return this.rotateOnAxis(sg,e)}translateOnAxis(e,t){return tg.copy(e).applyQuaternion(this.quaternion),this.position.add(tg.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(ng,e)}translateY(e){return this.translateOnAxis(ig,e)}translateZ(e){return this.translateOnAxis(sg,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(ri.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?ja.copy(e):ja.set(e,t,i);let s=this.parent;this.updateWorldMatrix(!0,!1),xo.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?ri.lookAt(xo,ja,this.up):ri.lookAt(ja,xo,this.up),this.quaternion.setFromRotationMatrix(ri),s&&(ri.extractRotation(s.matrixWorld),ar.setFromRotationMatrix(ri),this.quaternion.premultiply(ar.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(rg),lr.child=e,this.dispatchEvent(lr),lr.child=null):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(cw),yu.child=e,this.dispatchEvent(yu),yu.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),ri.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),ri.multiply(e.parent.matrixWorld)),e.applyMatrix4(ri),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(rg),lr.child=e,this.dispatchEvent(lr),lr.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(xo,e,aw),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(xo,lw,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].updateMatrixWorld(e)}updateWorldMatrix(e,t){let i=this.parent;if(e===!0&&i!==null&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),t===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].updateWorldMatrix(!1,!0)}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,d){return a[d.uuid]===void 0&&(a[d.uuid]=d.toJSON(e)),d.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(e.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let d=a.shapes;if(Array.isArray(d))for(let c=0,u=d.length;c<u;c++){let m=d[c];r(e.shapes,m)}else r(e.shapes,d)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let d=0,c=this.material.length;d<c;d++)a.push(r(e.materials,this.material[d]));s.material=a}else s.material=r(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let d=this.animations[a];s.animations.push(r(e.animations,d))}}if(t){let a=o(e.geometries),d=o(e.materials),c=o(e.textures),u=o(e.images),m=o(e.shapes),p=o(e.skeletons),h=o(e.animations),f=o(e.nodes);a.length>0&&(i.geometries=a),d.length>0&&(i.materials=d),c.length>0&&(i.textures=c),u.length>0&&(i.images=u),m.length>0&&(i.shapes=m),p.length>0&&(i.skeletons=p),h.length>0&&(i.animations=h),f.length>0&&(i.nodes=f)}return i.object=s,i;function o(a){let d=[];for(let c in a){let u=a[c];delete u.metadata,d.push(u)}return d}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let s=e.children[i];this.add(s.clone())}return this}};Rt.DEFAULT_UP=new H(0,1,0);Rt.DEFAULT_MATRIX_AUTO_UPDATE=!0;Rt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var mn=new H,oi=new H,xu=new H,ai=new H,cr=new H,dr=new H,og=new H,_u=new H,wu=new H,bu=new H,Rs=class n{constructor(e=new H,t=new H,i=new H){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),mn.subVectors(e,t),s.cross(mn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(e,t,i,s,r){mn.subVectors(s,t),oi.subVectors(i,t),xu.subVectors(e,t);let o=mn.dot(mn),a=mn.dot(oi),d=mn.dot(xu),c=oi.dot(oi),u=oi.dot(xu),m=o*c-a*a;if(m===0)return r.set(0,0,0),null;let p=1/m,h=(c*d-a*u)*p,f=(o*u-a*d)*p;return r.set(1-h-f,f,h)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,ai)===null?!1:ai.x>=0&&ai.y>=0&&ai.x+ai.y<=1}static getInterpolation(e,t,i,s,r,o,a,d){return this.getBarycoord(e,t,i,s,ai)===null?(d.x=0,d.y=0,"z"in d&&(d.z=0),"w"in d&&(d.w=0),null):(d.setScalar(0),d.addScaledVector(r,ai.x),d.addScaledVector(o,ai.y),d.addScaledVector(a,ai.z),d)}static isFrontFacing(e,t,i,s){return mn.subVectors(i,t),oi.subVectors(e,t),mn.cross(oi).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return mn.subVectors(this.c,this.b),oi.subVectors(this.a,this.b),mn.cross(oi).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,i,s,r){return n.getInterpolation(e,this.a,this.b,this.c,t,i,s,r)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,s=this.b,r=this.c,o,a;cr.subVectors(s,i),dr.subVectors(r,i),_u.subVectors(e,i);let d=cr.dot(_u),c=dr.dot(_u);if(d<=0&&c<=0)return t.copy(i);wu.subVectors(e,s);let u=cr.dot(wu),m=dr.dot(wu);if(u>=0&&m<=u)return t.copy(s);let p=d*m-u*c;if(p<=0&&d>=0&&u<=0)return o=d/(d-u),t.copy(i).addScaledVector(cr,o);bu.subVectors(e,r);let h=cr.dot(bu),f=dr.dot(bu);if(f>=0&&h<=f)return t.copy(r);let y=h*c-d*f;if(y<=0&&c>=0&&f<=0)return a=c/(c-f),t.copy(i).addScaledVector(dr,a);let g=u*f-h*m;if(g<=0&&m-u>=0&&h-f>=0)return og.subVectors(r,s),a=(m-u)/(m-u+(h-f)),t.copy(s).addScaledVector(og,a);let v=1/(g+y+p);return o=y*v,a=p*v,t.copy(i).addScaledVector(cr,o).addScaledVector(dr,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},dv={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Li={h:0,s:0,l:0},Ja={h:0,s:0,l:0};function Su(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var Le=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Nn){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,nt.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=nt.workingColorSpace){return this.r=e,this.g=t,this.b=i,nt.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=nt.workingColorSpace){if(e=J_(e,1),t=Vt(t,0,1),i=Vt(i,0,1),t===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+t):i+t-i*t,o=2*i-r;this.r=Su(o,r,e+1/3),this.g=Su(o,r,e),this.b=Su(o,r,e-1/3)}return nt.toWorkingColorSpace(this,s),this}setStyle(e,t=Nn){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,t);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,t);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(r,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Nn){let i=dv[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=Ar(e.r),this.g=Ar(e.g),this.b=Ar(e.b),this}copyLinearToSRGB(e){return this.r=du(e.r),this.g=du(e.g),this.b=du(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Nn){return nt.fromWorkingColorSpace(Ot.copy(this),e),Math.round(Vt(Ot.r*255,0,255))*65536+Math.round(Vt(Ot.g*255,0,255))*256+Math.round(Vt(Ot.b*255,0,255))}getHexString(e=Nn){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=nt.workingColorSpace){nt.fromWorkingColorSpace(Ot.copy(this),t);let i=Ot.r,s=Ot.g,r=Ot.b,o=Math.max(i,s,r),a=Math.min(i,s,r),d,c,u=(a+o)/2;if(a===o)d=0,c=0;else{let m=o-a;switch(c=u<=.5?m/(o+a):m/(2-o-a),o){case i:d=(s-r)/m+(s<r?6:0);break;case s:d=(r-i)/m+2;break;case r:d=(i-s)/m+4;break}d/=6}return e.h=d,e.s=c,e.l=u,e}getRGB(e,t=nt.workingColorSpace){return nt.fromWorkingColorSpace(Ot.copy(this),t),e.r=Ot.r,e.g=Ot.g,e.b=Ot.b,e}getStyle(e=Nn){nt.fromWorkingColorSpace(Ot.copy(this),e);let t=Ot.r,i=Ot.g,s=Ot.b;return e!==Nn?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(Li),this.setHSL(Li.h+e,Li.s+t,Li.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(Li),e.getHSL(Ja);let i=lu(Li.h,Ja.h,t),s=lu(Li.s,Ja.s,t),r=lu(Li.l,Ja.l,t);return this.setHSL(i,s,r),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,s=this.b,r=e.elements;return this.r=r[0]*t+r[3]*i+r[6]*s,this.g=r[1]*t+r[4]*i+r[7]*s,this.b=r[2]*t+r[5]*i+r[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Ot=new Le;Le.NAMES=dv;var dw=0,Fn=class extends $i{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:dw++}),this.uuid=Ui(),this.name="",this.type="Material",this.blending=Mr,this.side=Oi,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Uu,this.blendDst=Ou,this.blendEquation=Es,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new Le(0,0,0),this.blendAlpha=0,this.depthFunc=Sl,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Xm,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=tr,this.stencilZFail=tr,this.stencilZPass=tr,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}let s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.dispersion!==void 0&&(i.dispersion=this.dispersion),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapRotation!==void 0&&(i.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==Mr&&(i.blending=this.blending),this.side!==Oi&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==Uu&&(i.blendSrc=this.blendSrc),this.blendDst!==Ou&&(i.blendDst=this.blendDst),this.blendEquation!==Es&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==Sl&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Xm&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==tr&&(i.stencilFail=this.stencilFail),this.stencilZFail!==tr&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==tr&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let d=r[a];delete d.metadata,o.push(d)}return o}if(t){let r=s(e.textures),o=s(e.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let s=t.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=t[r].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}onBuild(){console.warn("Material: onBuild() has been removed.")}onBeforeRender(){console.warn("Material: onBeforeRender() has been removed.")}},Il=class extends Fn{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new Le(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new $n,this.combine=Kg,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}};var bt=new H,Za=new Pe,Zt=class{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=mh,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=di,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return sp("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)Za.fromBufferAttribute(this,t),Za.applyMatrix3(e),this.setXY(t,Za.x,Za.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)bt.fromBufferAttribute(this,t),bt.applyMatrix3(e),this.setXYZ(t,bt.x,bt.y,bt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)bt.fromBufferAttribute(this,t),bt.applyMatrix4(e),this.setXYZ(t,bt.x,bt.y,bt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)bt.fromBufferAttribute(this,t),bt.applyNormalMatrix(e),this.setXYZ(t,bt.x,bt.y,bt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)bt.fromBufferAttribute(this,t),bt.transformDirection(e),this.setXYZ(t,bt.x,bt.y,bt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=On(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=rt(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=On(t,this.array)),t}setX(e,t){return this.normalized&&(t=rt(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=On(t,this.array)),t}setY(e,t){return this.normalized&&(t=rt(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=On(t,this.array)),t}setZ(e,t){return this.normalized&&(t=rt(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=On(t,this.array)),t}setW(e,t){return this.normalized&&(t=rt(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=rt(t,this.array),i=rt(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=rt(t,this.array),i=rt(i,this.array),s=rt(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e*=this.itemSize,this.normalized&&(t=rt(t,this.array),i=rt(i,this.array),s=rt(s,this.array),r=rt(r,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=r,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==mh&&(e.usage=this.usage),e}};var Dl=class extends Zt{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var Nl=class extends Zt{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var et=class extends Zt{constructor(e,t,i){super(new Float32Array(e),t,i)}},uw=0,an=new ut,Mu=new Rt,ur=new H,Jt=new Ls,_o=new Ls,Ct=new H,kt=class n extends $i{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:uw++}),this.uuid=Ui(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(cv(e)?Nl:Dl)(e,1):this.index=e,this}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new ze().getNormalMatrix(e);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return an.makeRotationFromQuaternion(e),this.applyMatrix4(an),this}rotateX(e){return an.makeRotationX(e),this.applyMatrix4(an),this}rotateY(e){return an.makeRotationY(e),this.applyMatrix4(an),this}rotateZ(e){return an.makeRotationZ(e),this.applyMatrix4(an),this}translate(e,t,i){return an.makeTranslation(e,t,i),this.applyMatrix4(an),this}scale(e,t,i){return an.makeScale(e,t,i),this.applyMatrix4(an),this}lookAt(e){return Mu.lookAt(e),Mu.updateMatrix(),this.applyMatrix4(Mu.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(ur).negate(),this.translate(ur.x,ur.y,ur.z),this}setFromPoints(e){let t=[];for(let i=0,s=e.length;i<s;i++){let r=e[i];t.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new et(t,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Ls);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new H(-1/0,-1/0,-1/0),new H(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){let r=t[i];Jt.setFromBufferAttribute(r),this.morphTargetsRelative?(Ct.addVectors(this.boundingBox.min,Jt.min),this.boundingBox.expandByPoint(Ct),Ct.addVectors(this.boundingBox.max,Jt.max),this.boundingBox.expandByPoint(Ct)):(this.boundingBox.expandByPoint(Jt.min),this.boundingBox.expandByPoint(Jt.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Ps);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new H,1/0);return}if(e){let i=this.boundingSphere.center;if(Jt.setFromBufferAttribute(e),t)for(let r=0,o=t.length;r<o;r++){let a=t[r];_o.setFromBufferAttribute(a),this.morphTargetsRelative?(Ct.addVectors(Jt.min,_o.min),Jt.expandByPoint(Ct),Ct.addVectors(Jt.max,_o.max),Jt.expandByPoint(Ct)):(Jt.expandByPoint(_o.min),Jt.expandByPoint(_o.max))}Jt.getCenter(i);let s=0;for(let r=0,o=e.count;r<o;r++)Ct.fromBufferAttribute(e,r),s=Math.max(s,i.distanceToSquared(Ct));if(t)for(let r=0,o=t.length;r<o;r++){let a=t[r],d=this.morphTargetsRelative;for(let c=0,u=a.count;c<u;c++)Ct.fromBufferAttribute(a,c),d&&(ur.fromBufferAttribute(e,c),Ct.add(ur)),s=Math.max(s,i.distanceToSquared(Ct))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=t.position,s=t.normal,r=t.uv;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new Zt(new Float32Array(4*i.count),4));let o=this.getAttribute("tangent"),a=[],d=[];for(let w=0;w<i.count;w++)a[w]=new H,d[w]=new H;let c=new H,u=new H,m=new H,p=new Pe,h=new Pe,f=new Pe,y=new H,g=new H;function v(w,M,S){c.fromBufferAttribute(i,w),u.fromBufferAttribute(i,M),m.fromBufferAttribute(i,S),p.fromBufferAttribute(r,w),h.fromBufferAttribute(r,M),f.fromBufferAttribute(r,S),u.sub(c),m.sub(c),h.sub(p),f.sub(p);let k=1/(h.x*f.y-f.x*h.y);isFinite(k)&&(y.copy(u).multiplyScalar(f.y).addScaledVector(m,-h.y).multiplyScalar(k),g.copy(m).multiplyScalar(h.x).addScaledVector(u,-f.x).multiplyScalar(k),a[w].add(y),a[M].add(y),a[S].add(y),d[w].add(g),d[M].add(g),d[S].add(g))}let x=this.groups;x.length===0&&(x=[{start:0,count:e.count}]);for(let w=0,M=x.length;w<M;++w){let S=x[w],k=S.start,N=S.count;for(let O=k,$=k+N;O<$;O+=3)v(e.getX(O+0),e.getX(O+1),e.getX(O+2))}let _=new H,b=new H,A=new H,T=new H;function E(w){A.fromBufferAttribute(s,w),T.copy(A);let M=a[w];_.copy(M),_.sub(A.multiplyScalar(A.dot(M))).normalize(),b.crossVectors(T,M);let k=b.dot(d[w])<0?-1:1;o.setXYZW(w,_.x,_.y,_.z,k)}for(let w=0,M=x.length;w<M;++w){let S=x[w],k=S.start,N=S.count;for(let O=k,$=k+N;O<$;O+=3)E(e.getX(O+0)),E(e.getX(O+1)),E(e.getX(O+2))}}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new Zt(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let p=0,h=i.count;p<h;p++)i.setXYZ(p,0,0,0);let s=new H,r=new H,o=new H,a=new H,d=new H,c=new H,u=new H,m=new H;if(e)for(let p=0,h=e.count;p<h;p+=3){let f=e.getX(p+0),y=e.getX(p+1),g=e.getX(p+2);s.fromBufferAttribute(t,f),r.fromBufferAttribute(t,y),o.fromBufferAttribute(t,g),u.subVectors(o,r),m.subVectors(s,r),u.cross(m),a.fromBufferAttribute(i,f),d.fromBufferAttribute(i,y),c.fromBufferAttribute(i,g),a.add(u),d.add(u),c.add(u),i.setXYZ(f,a.x,a.y,a.z),i.setXYZ(y,d.x,d.y,d.z),i.setXYZ(g,c.x,c.y,c.z)}else for(let p=0,h=t.count;p<h;p+=3)s.fromBufferAttribute(t,p+0),r.fromBufferAttribute(t,p+1),o.fromBufferAttribute(t,p+2),u.subVectors(o,r),m.subVectors(s,r),u.cross(m),i.setXYZ(p+0,u.x,u.y,u.z),i.setXYZ(p+1,u.x,u.y,u.z),i.setXYZ(p+2,u.x,u.y,u.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)Ct.fromBufferAttribute(e,t),Ct.normalize(),e.setXYZ(t,Ct.x,Ct.y,Ct.z)}toNonIndexed(){function e(a,d){let c=a.array,u=a.itemSize,m=a.normalized,p=new c.constructor(d.length*u),h=0,f=0;for(let y=0,g=d.length;y<g;y++){a.isInterleavedBufferAttribute?h=d[y]*a.data.stride+a.offset:h=d[y]*u;for(let v=0;v<u;v++)p[f++]=c[h++]}return new Zt(p,u,m)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,s=this.attributes;for(let a in s){let d=s[a],c=e(d,i);t.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let d=[],c=r[a];for(let u=0,m=c.length;u<m;u++){let p=c[u],h=e(p,i);d.push(h)}t.morphAttributes[a]=d}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,d=o.length;a<d;a++){let c=o[a];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){let d=this.parameters;for(let c in d)d[c]!==void 0&&(e[c]=d[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let d in i){let c=i[d];e.data.attributes[d]=c.toJSON(e.data)}let s={},r=!1;for(let d in this.morphAttributes){let c=this.morphAttributes[d],u=[];for(let m=0,p=c.length;m<p;m++){let h=c[m];u.push(h.toJSON(e.data))}u.length>0&&(s[d]=u,r=!0)}r&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone(t));let s=e.attributes;for(let c in s){let u=s[c];this.setAttribute(c,u.clone(t))}let r=e.morphAttributes;for(let c in r){let u=[],m=r[c];for(let p=0,h=m.length;p<h;p++)u.push(m[p].clone(t));this.morphAttributes[c]=u}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,u=o.length;c<u;c++){let m=o[c];this.addGroup(m.start,m.count,m.materialIndex)}let a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());let d=e.boundingSphere;return d!==null&&(this.boundingSphere=d.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},ag=new ut,_s=new Co,Qa=new Ps,lg=new H,hr=new H,pr=new H,fr=new H,Eu=new H,el=new H,tl=new Pe,nl=new Pe,il=new Pe,cg=new H,dg=new H,ug=new H,sl=new H,rl=new H,it=class extends Rt{constructor(e=new kt,t=new Il){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(e,t){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(s,e);let a=this.morphTargetInfluences;if(r&&a){el.set(0,0,0);for(let d=0,c=r.length;d<c;d++){let u=a[d],m=r[d];u!==0&&(Eu.fromBufferAttribute(m,e),o?el.addScaledVector(Eu,u):el.addScaledVector(Eu.sub(t),u))}t.add(el)}return t}raycast(e,t){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),Qa.copy(i.boundingSphere),Qa.applyMatrix4(r),_s.copy(e.ray).recast(e.near),!(Qa.containsPoint(_s.origin)===!1&&(_s.intersectSphere(Qa,lg)===null||_s.origin.distanceToSquared(lg)>(e.far-e.near)**2))&&(ag.copy(r).invert(),_s.copy(e.ray).applyMatrix4(ag),!(i.boundingBox!==null&&_s.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,_s)))}_computeIntersections(e,t,i){let s,r=this.geometry,o=this.material,a=r.index,d=r.attributes.position,c=r.attributes.uv,u=r.attributes.uv1,m=r.attributes.normal,p=r.groups,h=r.drawRange;if(a!==null)if(Array.isArray(o))for(let f=0,y=p.length;f<y;f++){let g=p[f],v=o[g.materialIndex],x=Math.max(g.start,h.start),_=Math.min(a.count,Math.min(g.start+g.count,h.start+h.count));for(let b=x,A=_;b<A;b+=3){let T=a.getX(b),E=a.getX(b+1),w=a.getX(b+2);s=ol(this,v,e,i,c,u,m,T,E,w),s&&(s.faceIndex=Math.floor(b/3),s.face.materialIndex=g.materialIndex,t.push(s))}}else{let f=Math.max(0,h.start),y=Math.min(a.count,h.start+h.count);for(let g=f,v=y;g<v;g+=3){let x=a.getX(g),_=a.getX(g+1),b=a.getX(g+2);s=ol(this,o,e,i,c,u,m,x,_,b),s&&(s.faceIndex=Math.floor(g/3),t.push(s))}}else if(d!==void 0)if(Array.isArray(o))for(let f=0,y=p.length;f<y;f++){let g=p[f],v=o[g.materialIndex],x=Math.max(g.start,h.start),_=Math.min(d.count,Math.min(g.start+g.count,h.start+h.count));for(let b=x,A=_;b<A;b+=3){let T=b,E=b+1,w=b+2;s=ol(this,v,e,i,c,u,m,T,E,w),s&&(s.faceIndex=Math.floor(b/3),s.face.materialIndex=g.materialIndex,t.push(s))}}else{let f=Math.max(0,h.start),y=Math.min(d.count,h.start+h.count);for(let g=f,v=y;g<v;g+=3){let x=g,_=g+1,b=g+2;s=ol(this,o,e,i,c,u,m,x,_,b),s&&(s.faceIndex=Math.floor(g/3),t.push(s))}}}};function hw(n,e,t,i,s,r,o,a){let d;if(e.side===qt?d=i.intersectTriangle(o,r,s,!0,a):d=i.intersectTriangle(s,r,o,e.side===Oi,a),d===null)return null;rl.copy(a),rl.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(rl);return c<t.near||c>t.far?null:{distance:c,point:rl.clone(),object:n}}function ol(n,e,t,i,s,r,o,a,d,c){n.getVertexPosition(a,hr),n.getVertexPosition(d,pr),n.getVertexPosition(c,fr);let u=hw(n,e,t,i,hr,pr,fr,sl);if(u){s&&(tl.fromBufferAttribute(s,a),nl.fromBufferAttribute(s,d),il.fromBufferAttribute(s,c),u.uv=Rs.getInterpolation(sl,hr,pr,fr,tl,nl,il,new Pe)),r&&(tl.fromBufferAttribute(r,a),nl.fromBufferAttribute(r,d),il.fromBufferAttribute(r,c),u.uv1=Rs.getInterpolation(sl,hr,pr,fr,tl,nl,il,new Pe)),o&&(cg.fromBufferAttribute(o,a),dg.fromBufferAttribute(o,d),ug.fromBufferAttribute(o,c),u.normal=Rs.getInterpolation(sl,hr,pr,fr,cg,dg,ug,new H),u.normal.dot(i.direction)>0&&u.normal.multiplyScalar(-1));let m={a,b:d,c,normal:new H,materialIndex:0};Rs.getNormal(hr,pr,fr,m.normal),u.face=m}return u}var Is=class n extends kt{constructor(e=1,t=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let d=[],c=[],u=[],m=[],p=0,h=0;f("z","y","x",-1,-1,i,t,e,o,r,0),f("z","y","x",1,-1,i,t,-e,o,r,1),f("x","z","y",1,1,e,i,t,s,o,2),f("x","z","y",1,-1,e,i,-t,s,o,3),f("x","y","z",1,-1,e,t,i,s,r,4),f("x","y","z",-1,-1,e,t,-i,s,r,5),this.setIndex(d),this.setAttribute("position",new et(c,3)),this.setAttribute("normal",new et(u,3)),this.setAttribute("uv",new et(m,2));function f(y,g,v,x,_,b,A,T,E,w,M){let S=b/E,k=A/w,N=b/2,O=A/2,$=T/2,P=E+1,F=w+1,W=0,I=0,J=new H;for(let j=0;j<F;j++){let Z=j*k-O;for(let Y=0;Y<P;Y++){let he=Y*S-N;J[y]=he*x,J[g]=Z*_,J[v]=$,c.push(J.x,J.y,J.z),J[y]=0,J[g]=0,J[v]=T>0?1:-1,u.push(J.x,J.y,J.z),m.push(Y/E),m.push(1-j/w),W+=1}}for(let j=0;j<w;j++)for(let Z=0;Z<E;Z++){let Y=p+Z+P*j,he=p+Z+P*(j+1),q=p+(Z+1)+P*(j+1),te=p+(Z+1)+P*j;d.push(Y,he,te),d.push(he,q,te),I+=6}a.addGroup(h,I,M),h+=I,p+=W}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};function Pr(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function zt(n){let e={};for(let t=0;t<n.length;t++){let i=Pr(n[t]);for(let s in i)e[s]=i[s]}return e}function pw(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function uv(n){let e=n.getRenderTarget();return e===null?n.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:nt.workingColorSpace}var fw={clone:Pr,merge:zt},mw=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,gw=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Bn=class extends Fn{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=mw,this.fragmentShader=gw,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=Pr(e.uniforms),this.uniformsGroups=pw(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?t.uniforms[s]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[s]={type:"m4",value:o.toArray()}:t.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}},Ul=class extends Rt{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new ut,this.projectionMatrix=new ut,this.projectionMatrixInverse=new ut,this.coordinateSystem=ui}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},Pi=new H,hg=new Pe,pg=new Pe,Ht=class extends Ul{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=gh*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(au*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return gh*2*Math.atan(Math.tan(au*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,i){Pi.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(Pi.x,Pi.y).multiplyScalar(-e/Pi.z),Pi.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),i.set(Pi.x,Pi.y).multiplyScalar(-e/Pi.z)}getViewSize(e,t){return this.getViewBounds(e,hg,pg),t.subVectors(pg,hg)}setViewOffset(e,t,i,s,r,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(au*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let d=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/d,t-=o.offsetY*i/c,s*=o.width/d,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}},mr=-90,gr=1,_h=class extends Rt{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new Ht(mr,gr,e,t);s.layers=this.layers,this.add(s);let r=new Ht(mr,gr,e,t);r.layers=this.layers,this.add(r);let o=new Ht(mr,gr,e,t);o.layers=this.layers,this.add(o);let a=new Ht(mr,gr,e,t);a.layers=this.layers,this.add(a);let d=new Ht(mr,gr,e,t);d.layers=this.layers,this.add(d);let c=new Ht(mr,gr,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,s,r,o,a,d]=t;for(let c of t)this.remove(c);if(e===ui)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),d.up.set(0,1,0),d.lookAt(0,0,-1);else if(e===Cl)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),d.up.set(0,-1,0),d.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,d,c,u]=this.children,m=e.getRenderTarget(),p=e.getActiveCubeFace(),h=e.getActiveMipmapLevel(),f=e.xr.enabled;e.xr.enabled=!1;let y=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,r),e.setRenderTarget(i,1,s),e.render(t,o),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,d),e.setRenderTarget(i,4,s),e.render(t,c),i.texture.generateMipmaps=y,e.setRenderTarget(i,5,s),e.render(t,u),e.setRenderTarget(m,p,h),e.xr.enabled=f,i.texture.needsPMREMUpdate=!0}},Ol=class extends Qt{constructor(e,t,i,s,r,o,a,d,c,u){e=e!==void 0?e:[],t=t!==void 0?t:Cr,super(e,t,i,s,r,o,a,d,c,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},wh=class extends pi{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];this.texture=new Ol(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:vn}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new Is(5,5,5),r=new Bn({name:"CubemapFromEquirect",uniforms:Pr(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:qt,blending:Di});r.uniforms.tEquirect.value=t;let o=new it(s,r),a=t.minFilter;return t.minFilter===Cs&&(t.minFilter=vn),new _h(1,10,this).update(e,o),t.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(e,t,i,s){let r=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,s);e.setRenderTarget(r)}},Au=new H,vw=new H,yw=new ze,ci=class{constructor(e=new H(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let s=Au.subVectors(i,t).cross(vw.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){let i=e.delta(Au),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let r=-(e.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:t.copy(e.start).addScaledVector(i,r)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||yw.getNormalMatrix(e),s=this.coplanarPoint(Au).applyMatrix4(e),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}},ws=new Ps,al=new H,Ro=class{constructor(e=new ci,t=new ci,i=new ci,s=new ci,r=new ci,o=new ci){this.planes=[e,t,i,s,r,o]}set(e,t,i,s,r,o){let a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=ui){let i=this.planes,s=e.elements,r=s[0],o=s[1],a=s[2],d=s[3],c=s[4],u=s[5],m=s[6],p=s[7],h=s[8],f=s[9],y=s[10],g=s[11],v=s[12],x=s[13],_=s[14],b=s[15];if(i[0].setComponents(d-r,p-c,g-h,b-v).normalize(),i[1].setComponents(d+r,p+c,g+h,b+v).normalize(),i[2].setComponents(d+o,p+u,g+f,b+x).normalize(),i[3].setComponents(d-o,p-u,g-f,b-x).normalize(),i[4].setComponents(d-a,p-m,g-y,b-_).normalize(),t===ui)i[5].setComponents(d+a,p+m,g+y,b+_).normalize();else if(t===Cl)i[5].setComponents(a,m,y,_).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),ws.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),ws.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(ws)}intersectsSprite(e){return ws.center.set(0,0,0),ws.radius=.7071067811865476,ws.applyMatrix4(e.matrixWorld),this.intersectsSphere(ws)}intersectsSphere(e){let t=this.planes,i=e.center,s=-e.radius;for(let r=0;r<6;r++)if(t[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let s=t[i];if(al.x=s.normal.x>0?e.max.x:e.min.x,al.y=s.normal.y>0?e.max.y:e.min.y,al.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(al)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function hv(){let n=null,e=!1,t=null,i=null;function s(r,o){t(r,o),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(r){t=r},setContext:function(r){n=r}}}function xw(n){let e=new WeakMap;function t(a,d){let c=a.array,u=a.usage,m=c.byteLength,p=n.createBuffer();n.bindBuffer(d,p),n.bufferData(d,c,u),a.onUploadCallback();let h;if(c instanceof Float32Array)h=n.FLOAT;else if(c instanceof Uint16Array)a.isFloat16BufferAttribute?h=n.HALF_FLOAT:h=n.UNSIGNED_SHORT;else if(c instanceof Int16Array)h=n.SHORT;else if(c instanceof Uint32Array)h=n.UNSIGNED_INT;else if(c instanceof Int32Array)h=n.INT;else if(c instanceof Int8Array)h=n.BYTE;else if(c instanceof Uint8Array)h=n.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)h=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:p,type:h,bytesPerElement:c.BYTES_PER_ELEMENT,version:a.version,size:m}}function i(a,d,c){let u=d.array,m=d._updateRange,p=d.updateRanges;if(n.bindBuffer(c,a),m.count===-1&&p.length===0&&n.bufferSubData(c,0,u),p.length!==0){for(let h=0,f=p.length;h<f;h++){let y=p[h];n.bufferSubData(c,y.start*u.BYTES_PER_ELEMENT,u,y.start,y.count)}d.clearUpdateRanges()}m.count!==-1&&(n.bufferSubData(c,m.offset*u.BYTES_PER_ELEMENT,u,m.offset,m.count),m.count=-1),d.onUploadCallback()}function s(a){return a.isInterleavedBufferAttribute&&(a=a.data),e.get(a)}function r(a){a.isInterleavedBufferAttribute&&(a=a.data);let d=e.get(a);d&&(n.deleteBuffer(d.buffer),e.delete(a))}function o(a,d){if(a.isGLBufferAttribute){let u=e.get(a);(!u||u.version<a.version)&&e.set(a,{buffer:a.buffer,type:a.type,bytesPerElement:a.elementSize,version:a.version});return}a.isInterleavedBufferAttribute&&(a=a.data);let c=e.get(a);if(c===void 0)e.set(a,t(a,d));else if(c.version<a.version){if(c.size!==a.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");i(c.buffer,a,d),c.version=a.version}}return{get:s,remove:r,update:o}}var $l=class n extends kt{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};let r=e/2,o=t/2,a=Math.floor(i),d=Math.floor(s),c=a+1,u=d+1,m=e/a,p=t/d,h=[],f=[],y=[],g=[];for(let v=0;v<u;v++){let x=v*p-o;for(let _=0;_<c;_++){let b=_*m-r;f.push(b,-x,0),y.push(0,0,1),g.push(_/a),g.push(1-v/d)}}for(let v=0;v<d;v++)for(let x=0;x<a;x++){let _=x+c*v,b=x+c*(v+1),A=x+1+c*(v+1),T=x+1+c*v;h.push(_,b,T),h.push(b,A,T)}this.setIndex(h),this.setAttribute("position",new et(f,3)),this.setAttribute("normal",new et(y,3)),this.setAttribute("uv",new et(g,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},_w=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,ww=`#ifdef USE_ALPHAHASH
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
#endif`,bw=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,Sw=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Mw=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,Ew=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Aw=`#ifdef USE_AOMAP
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
#endif`,Tw=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,Cw=`#ifdef USE_BATCHING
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
#endif`,Rw=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,kw=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Lw=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,Pw=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,Iw=`#ifdef USE_IRIDESCENCE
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
#endif`,Dw=`#ifdef USE_BUMPMAP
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
#endif`,Nw=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,Uw=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Ow=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,$w=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Fw=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,Bw=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,zw=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec3 vColor;
#endif`,Hw=`#if defined( USE_COLOR_ALPHA )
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
#endif`,Vw=`#define PI 3.141592653589793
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
} // validated`,qw=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,Ww=`vec3 transformedNormal = objectNormal;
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
#endif`,Gw=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Xw=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Yw=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Kw=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,jw="gl_FragColor = linearToOutputTexel( gl_FragColor );",Jw=`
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
}`,Zw=`#ifdef USE_ENVMAP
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
#endif`,Qw=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,eb=`#ifdef USE_ENVMAP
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
#endif`,tb=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,nb=`#ifdef USE_ENVMAP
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
#endif`,ib=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,sb=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,rb=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,ob=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,ab=`#ifdef USE_GRADIENTMAP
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
}`,lb=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,cb=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,db=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,ub=`uniform bool receiveShadow;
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
#endif`,hb=`#ifdef USE_ENVMAP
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
#endif`,pb=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,fb=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,mb=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,gb=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,vb=`PhysicalMaterial material;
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
#endif`,yb=`struct PhysicalMaterial {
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
}`,xb=`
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
#endif`,_b=`#if defined( RE_IndirectDiffuse )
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
#endif`,wb=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,bb=`#if defined( USE_LOGDEPTHBUF )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Sb=`#if defined( USE_LOGDEPTHBUF )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Mb=`#ifdef USE_LOGDEPTHBUF
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Eb=`#ifdef USE_LOGDEPTHBUF
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Ab=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Tb=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Cb=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,Rb=`#if defined( USE_POINTS_UV )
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
#endif`,kb=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Lb=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,Pb=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,Ib=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Db=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Nb=`#ifdef USE_MORPHTARGETS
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
#endif`,Ub=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Ob=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,$b=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,Fb=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Bb=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,zb=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,Hb=`#ifdef USE_NORMALMAP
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
#endif`,Vb=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,qb=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,Wb=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,Gb=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,Xb=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Yb=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,Kb=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,jb=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,Jb=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,Zb=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Qb=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,eS=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,tS=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,nS=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,iS=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,sS=`float getShadowMask() {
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
}`,rS=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,oS=`#ifdef USE_SKINNING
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
#endif`,aS=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,lS=`#ifdef USE_SKINNING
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
#endif`,cS=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,dS=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,uS=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,hS=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,pS=`#ifdef USE_TRANSMISSION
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
#endif`,fS=`#ifdef USE_TRANSMISSION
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
#endif`,mS=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,gS=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,vS=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,yS=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,xS=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,_S=`uniform sampler2D t2D;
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
}`,wS=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,bS=`#ifdef ENVMAP_TYPE_CUBE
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
}`,SS=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,MS=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,ES=`#include <common>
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
}`,AS=`#if DEPTH_PACKING == 3200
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
}`,TS=`#define DISTANCE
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
}`,CS=`#define DISTANCE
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
}`,RS=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,kS=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,LS=`uniform float scale;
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
}`,PS=`uniform vec3 diffuse;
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
}`,IS=`#include <common>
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
}`,DS=`uniform vec3 diffuse;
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
}`,NS=`#define LAMBERT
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
}`,US=`#define LAMBERT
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
}`,OS=`#define MATCAP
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
}`,$S=`#define MATCAP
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
}`,FS=`#define NORMAL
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
}`,BS=`#define NORMAL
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
}`,zS=`#define PHONG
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
}`,HS=`#define PHONG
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
}`,VS=`#define STANDARD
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
}`,qS=`#define STANDARD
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
}`,WS=`#define TOON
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
}`,GS=`#define TOON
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
}`,XS=`uniform float size;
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
}`,YS=`uniform vec3 diffuse;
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
}`,KS=`#include <common>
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
}`,jS=`uniform vec3 color;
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
}`,JS=`uniform float rotation;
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
}`,ZS=`uniform vec3 diffuse;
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
}`,Be={alphahash_fragment:_w,alphahash_pars_fragment:ww,alphamap_fragment:bw,alphamap_pars_fragment:Sw,alphatest_fragment:Mw,alphatest_pars_fragment:Ew,aomap_fragment:Aw,aomap_pars_fragment:Tw,batching_pars_vertex:Cw,batching_vertex:Rw,begin_vertex:kw,beginnormal_vertex:Lw,bsdfs:Pw,iridescence_fragment:Iw,bumpmap_pars_fragment:Dw,clipping_planes_fragment:Nw,clipping_planes_pars_fragment:Uw,clipping_planes_pars_vertex:Ow,clipping_planes_vertex:$w,color_fragment:Fw,color_pars_fragment:Bw,color_pars_vertex:zw,color_vertex:Hw,common:Vw,cube_uv_reflection_fragment:qw,defaultnormal_vertex:Ww,displacementmap_pars_vertex:Gw,displacementmap_vertex:Xw,emissivemap_fragment:Yw,emissivemap_pars_fragment:Kw,colorspace_fragment:jw,colorspace_pars_fragment:Jw,envmap_fragment:Zw,envmap_common_pars_fragment:Qw,envmap_pars_fragment:eb,envmap_pars_vertex:tb,envmap_physical_pars_fragment:hb,envmap_vertex:nb,fog_vertex:ib,fog_pars_vertex:sb,fog_fragment:rb,fog_pars_fragment:ob,gradientmap_pars_fragment:ab,lightmap_pars_fragment:lb,lights_lambert_fragment:cb,lights_lambert_pars_fragment:db,lights_pars_begin:ub,lights_toon_fragment:pb,lights_toon_pars_fragment:fb,lights_phong_fragment:mb,lights_phong_pars_fragment:gb,lights_physical_fragment:vb,lights_physical_pars_fragment:yb,lights_fragment_begin:xb,lights_fragment_maps:_b,lights_fragment_end:wb,logdepthbuf_fragment:bb,logdepthbuf_pars_fragment:Sb,logdepthbuf_pars_vertex:Mb,logdepthbuf_vertex:Eb,map_fragment:Ab,map_pars_fragment:Tb,map_particle_fragment:Cb,map_particle_pars_fragment:Rb,metalnessmap_fragment:kb,metalnessmap_pars_fragment:Lb,morphinstance_vertex:Pb,morphcolor_vertex:Ib,morphnormal_vertex:Db,morphtarget_pars_vertex:Nb,morphtarget_vertex:Ub,normal_fragment_begin:Ob,normal_fragment_maps:$b,normal_pars_fragment:Fb,normal_pars_vertex:Bb,normal_vertex:zb,normalmap_pars_fragment:Hb,clearcoat_normal_fragment_begin:Vb,clearcoat_normal_fragment_maps:qb,clearcoat_pars_fragment:Wb,iridescence_pars_fragment:Gb,opaque_fragment:Xb,packing:Yb,premultiplied_alpha_fragment:Kb,project_vertex:jb,dithering_fragment:Jb,dithering_pars_fragment:Zb,roughnessmap_fragment:Qb,roughnessmap_pars_fragment:eS,shadowmap_pars_fragment:tS,shadowmap_pars_vertex:nS,shadowmap_vertex:iS,shadowmask_pars_fragment:sS,skinbase_vertex:rS,skinning_pars_vertex:oS,skinning_vertex:aS,skinnormal_vertex:lS,specularmap_fragment:cS,specularmap_pars_fragment:dS,tonemapping_fragment:uS,tonemapping_pars_fragment:hS,transmission_fragment:pS,transmission_pars_fragment:fS,uv_pars_fragment:mS,uv_pars_vertex:gS,uv_vertex:vS,worldpos_vertex:yS,background_vert:xS,background_frag:_S,backgroundCube_vert:wS,backgroundCube_frag:bS,cube_vert:SS,cube_frag:MS,depth_vert:ES,depth_frag:AS,distanceRGBA_vert:TS,distanceRGBA_frag:CS,equirect_vert:RS,equirect_frag:kS,linedashed_vert:LS,linedashed_frag:PS,meshbasic_vert:IS,meshbasic_frag:DS,meshlambert_vert:NS,meshlambert_frag:US,meshmatcap_vert:OS,meshmatcap_frag:$S,meshnormal_vert:FS,meshnormal_frag:BS,meshphong_vert:zS,meshphong_frag:HS,meshphysical_vert:VS,meshphysical_frag:qS,meshtoon_vert:WS,meshtoon_frag:GS,points_vert:XS,points_frag:YS,shadow_vert:KS,shadow_frag:jS,sprite_vert:JS,sprite_frag:ZS},ue={common:{diffuse:{value:new Le(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new ze},alphaMap:{value:null},alphaMapTransform:{value:new ze},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new ze}},envmap:{envMap:{value:null},envMapRotation:{value:new ze},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new ze}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new ze}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new ze},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new ze},normalScale:{value:new Pe(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new ze},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new ze}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new ze}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new ze}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new Le(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new Le(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new ze},alphaTest:{value:0},uvTransform:{value:new ze}},sprite:{diffuse:{value:new Le(16777215)},opacity:{value:1},center:{value:new Pe(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new ze},alphaMap:{value:null},alphaMapTransform:{value:new ze},alphaTest:{value:0}}},Un={basic:{uniforms:zt([ue.common,ue.specularmap,ue.envmap,ue.aomap,ue.lightmap,ue.fog]),vertexShader:Be.meshbasic_vert,fragmentShader:Be.meshbasic_frag},lambert:{uniforms:zt([ue.common,ue.specularmap,ue.envmap,ue.aomap,ue.lightmap,ue.emissivemap,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.fog,ue.lights,{emissive:{value:new Le(0)}}]),vertexShader:Be.meshlambert_vert,fragmentShader:Be.meshlambert_frag},phong:{uniforms:zt([ue.common,ue.specularmap,ue.envmap,ue.aomap,ue.lightmap,ue.emissivemap,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.fog,ue.lights,{emissive:{value:new Le(0)},specular:{value:new Le(1118481)},shininess:{value:30}}]),vertexShader:Be.meshphong_vert,fragmentShader:Be.meshphong_frag},standard:{uniforms:zt([ue.common,ue.envmap,ue.aomap,ue.lightmap,ue.emissivemap,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.roughnessmap,ue.metalnessmap,ue.fog,ue.lights,{emissive:{value:new Le(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:Be.meshphysical_vert,fragmentShader:Be.meshphysical_frag},toon:{uniforms:zt([ue.common,ue.aomap,ue.lightmap,ue.emissivemap,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.gradientmap,ue.fog,ue.lights,{emissive:{value:new Le(0)}}]),vertexShader:Be.meshtoon_vert,fragmentShader:Be.meshtoon_frag},matcap:{uniforms:zt([ue.common,ue.bumpmap,ue.normalmap,ue.displacementmap,ue.fog,{matcap:{value:null}}]),vertexShader:Be.meshmatcap_vert,fragmentShader:Be.meshmatcap_frag},points:{uniforms:zt([ue.points,ue.fog]),vertexShader:Be.points_vert,fragmentShader:Be.points_frag},dashed:{uniforms:zt([ue.common,ue.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:Be.linedashed_vert,fragmentShader:Be.linedashed_frag},depth:{uniforms:zt([ue.common,ue.displacementmap]),vertexShader:Be.depth_vert,fragmentShader:Be.depth_frag},normal:{uniforms:zt([ue.common,ue.bumpmap,ue.normalmap,ue.displacementmap,{opacity:{value:1}}]),vertexShader:Be.meshnormal_vert,fragmentShader:Be.meshnormal_frag},sprite:{uniforms:zt([ue.sprite,ue.fog]),vertexShader:Be.sprite_vert,fragmentShader:Be.sprite_frag},background:{uniforms:{uvTransform:{value:new ze},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:Be.background_vert,fragmentShader:Be.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new ze}},vertexShader:Be.backgroundCube_vert,fragmentShader:Be.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:Be.cube_vert,fragmentShader:Be.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:Be.equirect_vert,fragmentShader:Be.equirect_frag},distanceRGBA:{uniforms:zt([ue.common,ue.displacementmap,{referencePosition:{value:new H},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:Be.distanceRGBA_vert,fragmentShader:Be.distanceRGBA_frag},shadow:{uniforms:zt([ue.lights,ue.fog,{color:{value:new Le(0)},opacity:{value:1}}]),vertexShader:Be.shadow_vert,fragmentShader:Be.shadow_frag}};Un.physical={uniforms:zt([Un.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new ze},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new ze},clearcoatNormalScale:{value:new Pe(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new ze},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new ze},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new ze},sheen:{value:0},sheenColor:{value:new Le(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new ze},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new ze},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new ze},transmissionSamplerSize:{value:new Pe},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new ze},attenuationDistance:{value:0},attenuationColor:{value:new Le(0)},specularColor:{value:new Le(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new ze},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new ze},anisotropyVector:{value:new Pe},anisotropyMap:{value:null},anisotropyMapTransform:{value:new ze}}]),vertexShader:Be.meshphysical_vert,fragmentShader:Be.meshphysical_frag};var ll={r:0,b:0,g:0},bs=new $n,QS=new ut;function eM(n,e,t,i,s,r,o){let a=new Le(0),d=r===!0?0:1,c,u,m=null,p=0,h=null;function f(x){let _=x.isScene===!0?x.background:null;return _&&_.isTexture&&(_=(x.backgroundBlurriness>0?t:e).get(_)),_}function y(x){let _=!1,b=f(x);b===null?v(a,d):b&&b.isColor&&(v(b,1),_=!0);let A=n.xr.getEnvironmentBlendMode();A==="additive"?i.buffers.color.setClear(0,0,0,1,o):A==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||_)&&(i.buffers.depth.setTest(!0),i.buffers.depth.setMask(!0),i.buffers.color.setMask(!0),n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil))}function g(x,_){let b=f(_);b&&(b.isCubeTexture||b.mapping===ic)?(u===void 0&&(u=new it(new Is(1,1,1),new Bn({name:"BackgroundCubeMaterial",uniforms:Pr(Un.backgroundCube.uniforms),vertexShader:Un.backgroundCube.vertexShader,fragmentShader:Un.backgroundCube.fragmentShader,side:qt,depthTest:!1,depthWrite:!1,fog:!1})),u.geometry.deleteAttribute("normal"),u.geometry.deleteAttribute("uv"),u.onBeforeRender=function(A,T,E){this.matrixWorld.copyPosition(E.matrixWorld)},Object.defineProperty(u.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(u)),bs.copy(_.backgroundRotation),bs.x*=-1,bs.y*=-1,bs.z*=-1,b.isCubeTexture&&b.isRenderTargetTexture===!1&&(bs.y*=-1,bs.z*=-1),u.material.uniforms.envMap.value=b,u.material.uniforms.flipEnvMap.value=b.isCubeTexture&&b.isRenderTargetTexture===!1?-1:1,u.material.uniforms.backgroundBlurriness.value=_.backgroundBlurriness,u.material.uniforms.backgroundIntensity.value=_.backgroundIntensity,u.material.uniforms.backgroundRotation.value.setFromMatrix4(QS.makeRotationFromEuler(bs)),u.material.toneMapped=nt.getTransfer(b.colorSpace)!==ot,(m!==b||p!==b.version||h!==n.toneMapping)&&(u.material.needsUpdate=!0,m=b,p=b.version,h=n.toneMapping),u.layers.enableAll(),x.unshift(u,u.geometry,u.material,0,0,null)):b&&b.isTexture&&(c===void 0&&(c=new it(new $l(2,2),new Bn({name:"BackgroundMaterial",uniforms:Pr(Un.background.uniforms),vertexShader:Un.background.vertexShader,fragmentShader:Un.background.fragmentShader,side:Oi,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=b,c.material.uniforms.backgroundIntensity.value=_.backgroundIntensity,c.material.toneMapped=nt.getTransfer(b.colorSpace)!==ot,b.matrixAutoUpdate===!0&&b.updateMatrix(),c.material.uniforms.uvTransform.value.copy(b.matrix),(m!==b||p!==b.version||h!==n.toneMapping)&&(c.material.needsUpdate=!0,m=b,p=b.version,h=n.toneMapping),c.layers.enableAll(),x.unshift(c,c.geometry,c.material,0,0,null))}function v(x,_){x.getRGB(ll,uv(n)),i.buffers.color.setClear(ll.r,ll.g,ll.b,_,o)}return{getClearColor:function(){return a},setClearColor:function(x,_=1){a.set(x),d=_,v(a,d)},getClearAlpha:function(){return d},setClearAlpha:function(x){d=x,v(a,d)},render:y,addToRenderList:g}}function tM(n,e){let t=n.getParameter(n.MAX_VERTEX_ATTRIBS),i={},s=p(null),r=s,o=!1;function a(S,k,N,O,$){let P=!1,F=m(O,N,k);r!==F&&(r=F,c(r.object)),P=h(S,O,N,$),P&&f(S,O,N,$),$!==null&&e.update($,n.ELEMENT_ARRAY_BUFFER),(P||o)&&(o=!1,b(S,k,N,O),$!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,e.get($).buffer))}function d(){return n.createVertexArray()}function c(S){return n.bindVertexArray(S)}function u(S){return n.deleteVertexArray(S)}function m(S,k,N){let O=N.wireframe===!0,$=i[S.id];$===void 0&&($={},i[S.id]=$);let P=$[k.id];P===void 0&&(P={},$[k.id]=P);let F=P[O];return F===void 0&&(F=p(d()),P[O]=F),F}function p(S){let k=[],N=[],O=[];for(let $=0;$<t;$++)k[$]=0,N[$]=0,O[$]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:k,enabledAttributes:N,attributeDivisors:O,object:S,attributes:{},index:null}}function h(S,k,N,O){let $=r.attributes,P=k.attributes,F=0,W=N.getAttributes();for(let I in W)if(W[I].location>=0){let j=$[I],Z=P[I];if(Z===void 0&&(I==="instanceMatrix"&&S.instanceMatrix&&(Z=S.instanceMatrix),I==="instanceColor"&&S.instanceColor&&(Z=S.instanceColor)),j===void 0||j.attribute!==Z||Z&&j.data!==Z.data)return!0;F++}return r.attributesNum!==F||r.index!==O}function f(S,k,N,O){let $={},P=k.attributes,F=0,W=N.getAttributes();for(let I in W)if(W[I].location>=0){let j=P[I];j===void 0&&(I==="instanceMatrix"&&S.instanceMatrix&&(j=S.instanceMatrix),I==="instanceColor"&&S.instanceColor&&(j=S.instanceColor));let Z={};Z.attribute=j,j&&j.data&&(Z.data=j.data),$[I]=Z,F++}r.attributes=$,r.attributesNum=F,r.index=O}function y(){let S=r.newAttributes;for(let k=0,N=S.length;k<N;k++)S[k]=0}function g(S){v(S,0)}function v(S,k){let N=r.newAttributes,O=r.enabledAttributes,$=r.attributeDivisors;N[S]=1,O[S]===0&&(n.enableVertexAttribArray(S),O[S]=1),$[S]!==k&&(n.vertexAttribDivisor(S,k),$[S]=k)}function x(){let S=r.newAttributes,k=r.enabledAttributes;for(let N=0,O=k.length;N<O;N++)k[N]!==S[N]&&(n.disableVertexAttribArray(N),k[N]=0)}function _(S,k,N,O,$,P,F){F===!0?n.vertexAttribIPointer(S,k,N,$,P):n.vertexAttribPointer(S,k,N,O,$,P)}function b(S,k,N,O){y();let $=O.attributes,P=N.getAttributes(),F=k.defaultAttributeValues;for(let W in P){let I=P[W];if(I.location>=0){let J=$[W];if(J===void 0&&(W==="instanceMatrix"&&S.instanceMatrix&&(J=S.instanceMatrix),W==="instanceColor"&&S.instanceColor&&(J=S.instanceColor)),J!==void 0){let j=J.normalized,Z=J.itemSize,Y=e.get(J);if(Y===void 0)continue;let he=Y.buffer,q=Y.type,te=Y.bytesPerElement,le=q===n.INT||q===n.UNSIGNED_INT||J.gpuType===Jh;if(J.isInterleavedBufferAttribute){let re=J.data,ye=re.stride,ge=J.offset;if(re.isInstancedInterleavedBuffer){for(let Ue=0;Ue<I.locationSize;Ue++)v(I.location+Ue,re.meshPerAttribute);S.isInstancedMesh!==!0&&O._maxInstanceCount===void 0&&(O._maxInstanceCount=re.meshPerAttribute*re.count)}else for(let Ue=0;Ue<I.locationSize;Ue++)g(I.location+Ue);n.bindBuffer(n.ARRAY_BUFFER,he);for(let Ue=0;Ue<I.locationSize;Ue++)_(I.location+Ue,Z/I.locationSize,q,j,ye*te,(ge+Z/I.locationSize*Ue)*te,le)}else{if(J.isInstancedBufferAttribute){for(let re=0;re<I.locationSize;re++)v(I.location+re,J.meshPerAttribute);S.isInstancedMesh!==!0&&O._maxInstanceCount===void 0&&(O._maxInstanceCount=J.meshPerAttribute*J.count)}else for(let re=0;re<I.locationSize;re++)g(I.location+re);n.bindBuffer(n.ARRAY_BUFFER,he);for(let re=0;re<I.locationSize;re++)_(I.location+re,Z/I.locationSize,q,j,Z*te,Z/I.locationSize*re*te,le)}}else if(F!==void 0){let j=F[W];if(j!==void 0)switch(j.length){case 2:n.vertexAttrib2fv(I.location,j);break;case 3:n.vertexAttrib3fv(I.location,j);break;case 4:n.vertexAttrib4fv(I.location,j);break;default:n.vertexAttrib1fv(I.location,j)}}}}x()}function A(){w();for(let S in i){let k=i[S];for(let N in k){let O=k[N];for(let $ in O)u(O[$].object),delete O[$];delete k[N]}delete i[S]}}function T(S){if(i[S.id]===void 0)return;let k=i[S.id];for(let N in k){let O=k[N];for(let $ in O)u(O[$].object),delete O[$];delete k[N]}delete i[S.id]}function E(S){for(let k in i){let N=i[k];if(N[S.id]===void 0)continue;let O=N[S.id];for(let $ in O)u(O[$].object),delete O[$];delete N[S.id]}}function w(){M(),o=!0,r!==s&&(r=s,c(r.object))}function M(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:a,reset:w,resetDefaultState:M,dispose:A,releaseStatesOfGeometry:T,releaseStatesOfProgram:E,initAttributes:y,enableAttribute:g,disableUnusedAttributes:x}}function nM(n,e,t){let i;function s(c){i=c}function r(c,u){n.drawArrays(i,c,u),t.update(u,i,1)}function o(c,u,m){m!==0&&(n.drawArraysInstanced(i,c,u,m),t.update(u,i,m))}function a(c,u,m){if(m===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i,c,0,u,0,m);let h=0;for(let f=0;f<m;f++)h+=u[f];t.update(h,i,1)}function d(c,u,m,p){if(m===0)return;let h=e.get("WEBGL_multi_draw");if(h===null)for(let f=0;f<c.length;f++)o(c[f],u[f],p[f]);else{h.multiDrawArraysInstancedWEBGL(i,c,0,u,0,p,0,m);let f=0;for(let y=0;y<m;y++)f+=u[y];for(let y=0;y<p.length;y++)t.update(f,i,p[y])}}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=a,this.renderMultiDrawInstances=d}function iM(n,e,t,i){let s;function r(){if(s!==void 0)return s;if(e.has("EXT_texture_filter_anisotropic")===!0){let T=e.get("EXT_texture_filter_anisotropic");s=n.getParameter(T.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(T){return!(T!==yn&&i.convert(T)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(T){let E=T===Uo&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(T!==hi&&i.convert(T)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_TYPE)&&T!==di&&!E)}function d(T){if(T==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";T="mediump"}return T==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=t.precision!==void 0?t.precision:"highp",u=d(c);u!==c&&(console.warn("THREE.WebGLRenderer:",c,"not supported, using",u,"instead."),c=u);let m=t.logarithmicDepthBuffer===!0,p=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),h=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),f=n.getParameter(n.MAX_TEXTURE_SIZE),y=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),g=n.getParameter(n.MAX_VERTEX_ATTRIBS),v=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),x=n.getParameter(n.MAX_VARYING_VECTORS),_=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),b=h>0,A=n.getParameter(n.MAX_SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:d,textureFormatReadable:o,textureTypeReadable:a,precision:c,logarithmicDepthBuffer:m,maxTextures:p,maxVertexTextures:h,maxTextureSize:f,maxCubemapSize:y,maxAttributes:g,maxVertexUniforms:v,maxVaryings:x,maxFragmentUniforms:_,vertexTextures:b,maxSamples:A}}function sM(n){let e=this,t=null,i=0,s=!1,r=!1,o=new ci,a=new ze,d={value:null,needsUpdate:!1};this.uniform=d,this.numPlanes=0,this.numIntersection=0,this.init=function(m,p){let h=m.length!==0||p||i!==0||s;return s=p,i=m.length,h},this.beginShadows=function(){r=!0,u(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(m,p){t=u(m,p,0)},this.setState=function(m,p,h){let f=m.clippingPlanes,y=m.clipIntersection,g=m.clipShadows,v=n.get(m);if(!s||f===null||f.length===0||r&&!g)r?u(null):c();else{let x=r?0:i,_=x*4,b=v.clippingState||null;d.value=b,b=u(f,p,_,h);for(let A=0;A!==_;++A)b[A]=t[A];v.clippingState=b,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=x}};function c(){d.value!==t&&(d.value=t,d.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function u(m,p,h,f){let y=m!==null?m.length:0,g=null;if(y!==0){if(g=d.value,f!==!0||g===null){let v=h+y*4,x=p.matrixWorldInverse;a.getNormalMatrix(x),(g===null||g.length<v)&&(g=new Float32Array(v));for(let _=0,b=h;_!==y;++_,b+=4)o.copy(m[_]).applyMatrix4(x,a),o.normal.toArray(g,b),g[b+3]=o.constant}d.value=g,d.needsUpdate=!0}return e.numPlanes=y,e.numIntersection=0,g}}function rM(n){let e=new WeakMap;function t(o,a){return a===$u?o.mapping=Cr:a===Fu&&(o.mapping=Rr),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===$u||a===Fu)if(e.has(o)){let d=e.get(o).texture;return t(d,o.mapping)}else{let d=o.image;if(d&&d.height>0){let c=new wh(d.height);return c.fromEquirectangularTexture(n,o),e.set(o,c),o.addEventListener("dispose",s),t(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let d=e.get(a);d!==void 0&&(e.delete(a),d.dispose())}function r(){e=new WeakMap}return{get:i,dispose:r}}var Fl=class extends Ul{constructor(e=-1,t=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-e,o=i+e,a=s+t,d=s-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=u*this.view.offsetY,d=a-u*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,d,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}},br=4,fg=[.125,.215,.35,.446,.526,.582],As=20,Tu=new Fl,mg=new Le,Cu=null,Ru=0,ku=0,Lu=!1,Ms=(1+Math.sqrt(5))/2,vr=1/Ms,gg=[new H(-Ms,vr,0),new H(Ms,vr,0),new H(-vr,0,Ms),new H(vr,0,Ms),new H(0,Ms,-vr),new H(0,Ms,vr),new H(-1,1,-1),new H(1,1,-1),new H(-1,1,1),new H(1,1,1)],Bl=class{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100){Cu=this._renderer.getRenderTarget(),Ru=this._renderer.getActiveCubeFace(),ku=this._renderer.getActiveMipmapLevel(),Lu=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(e,i,s,r),t>0&&this._blur(r,0,0,t),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=xg(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=yg(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(Cu,Ru,ku),this._renderer.xr.enabled=Lu,e.scissorTest=!1,cl(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===Cr||e.mapping===Rr?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),Cu=this._renderer.getRenderTarget(),Ru=this._renderer.getActiveCubeFace(),ku=this._renderer.getActiveMipmapLevel(),Lu=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;let i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:vn,minFilter:vn,generateMipmaps:!1,type:Uo,format:yn,colorSpace:Bi,depthBuffer:!1},s=vg(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=vg(e,t,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=oM(r)),this._blurMaterial=aM(r,e,t)}return s}_compileMaterial(e){let t=new it(this._lodPlanes[0],e);this._renderer.compile(t,Tu)}_sceneToCubeUV(e,t,i,s){let a=new Ht(90,1,t,i),d=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],u=this._renderer,m=u.autoClear,p=u.toneMapping;u.getClearColor(mg),u.toneMapping=Ni,u.autoClear=!1;let h=new Il({name:"PMREM.Background",side:qt,depthWrite:!1,depthTest:!1}),f=new it(new Is,h),y=!1,g=e.background;g?g.isColor&&(h.color.copy(g),e.background=null,y=!0):(h.color.copy(mg),y=!0);for(let v=0;v<6;v++){let x=v%3;x===0?(a.up.set(0,d[v],0),a.lookAt(c[v],0,0)):x===1?(a.up.set(0,0,d[v]),a.lookAt(0,c[v],0)):(a.up.set(0,d[v],0),a.lookAt(0,0,c[v]));let _=this._cubeSize;cl(s,x*_,v>2?_:0,_,_),u.setRenderTarget(s),y&&u.render(f,a),u.render(e,a)}f.geometry.dispose(),f.material.dispose(),u.toneMapping=p,u.autoClear=m,e.background=g}_textureToCubeUV(e,t){let i=this._renderer,s=e.mapping===Cr||e.mapping===Rr;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=xg()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=yg());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new it(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=e;let d=this._cubeSize;cl(t,0,0,3*d,2*d),i.setRenderTarget(t),i.render(o,Tu)}_applyPMREM(e){let t=this._renderer,i=t.autoClear;t.autoClear=!1;let s=this._lodPlanes.length;for(let r=1;r<s;r++){let o=Math.sqrt(this._sigmas[r]*this._sigmas[r]-this._sigmas[r-1]*this._sigmas[r-1]),a=gg[(s-r-1)%gg.length];this._blur(e,r-1,r,o,a)}t.autoClear=i}_blur(e,t,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(e,o,t,i,s,"latitudinal",r),this._halfBlur(o,e,i,i,s,"longitudinal",r)}_halfBlur(e,t,i,s,r,o,a){let d=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let u=3,m=new it(this._lodPlanes[s],c),p=c.uniforms,h=this._sizeLods[i]-1,f=isFinite(r)?Math.PI/(2*h):2*Math.PI/(2*As-1),y=r/f,g=isFinite(r)?1+Math.floor(u*y):As;g>As&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${g} samples when the maximum is set to ${As}`);let v=[],x=0;for(let E=0;E<As;++E){let w=E/y,M=Math.exp(-w*w/2);v.push(M),E===0?x+=M:E<g&&(x+=2*M)}for(let E=0;E<v.length;E++)v[E]=v[E]/x;p.envMap.value=e.texture,p.samples.value=g,p.weights.value=v,p.latitudinal.value=o==="latitudinal",a&&(p.poleAxis.value=a);let{_lodMax:_}=this;p.dTheta.value=f,p.mipInt.value=_-i;let b=this._sizeLods[s],A=3*b*(s>_-br?s-_+br:0),T=4*(this._cubeSize-b);cl(t,A,T,3*b,2*b),d.setRenderTarget(t),d.render(m,Tu)}};function oM(n){let e=[],t=[],i=[],s=n,r=n-br+1+fg.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);t.push(a);let d=1/a;o>n-br?d=fg[o-n+br-1]:o===0&&(d=0),i.push(d);let c=1/(a-2),u=-c,m=1+c,p=[u,u,m,u,m,m,u,u,m,m,u,m],h=6,f=6,y=3,g=2,v=1,x=new Float32Array(y*f*h),_=new Float32Array(g*f*h),b=new Float32Array(v*f*h);for(let T=0;T<h;T++){let E=T%3*2/3-1,w=T>2?0:-1,M=[E,w,0,E+2/3,w,0,E+2/3,w+1,0,E,w,0,E+2/3,w+1,0,E,w+1,0];x.set(M,y*f*T),_.set(p,g*f*T);let S=[T,T,T,T,T,T];b.set(S,v*f*T)}let A=new kt;A.setAttribute("position",new Zt(x,y)),A.setAttribute("uv",new Zt(_,g)),A.setAttribute("faceIndex",new Zt(b,v)),e.push(A),s>br&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function vg(n,e,t){let i=new pi(n,e,t);return i.texture.mapping=ic,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function cl(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function aM(n,e,t){let i=new Float32Array(As),s=new H(0,1,0);return new Bn({name:"SphericalGaussianBlur",defines:{n:As,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:rp(),fragmentShader:`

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
		`,blending:Di,depthTest:!1,depthWrite:!1})}function yg(){return new Bn({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:rp(),fragmentShader:`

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
		`,blending:Di,depthTest:!1,depthWrite:!1})}function xg(){return new Bn({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:rp(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:Di,depthTest:!1,depthWrite:!1})}function rp(){return`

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
	`}function lM(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){let d=a.mapping,c=d===$u||d===Fu,u=d===Cr||d===Rr;if(c||u){let m=e.get(a),p=m!==void 0?m.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==p)return t===null&&(t=new Bl(n)),m=c?t.fromEquirectangular(a,m):t.fromCubemap(a,m),m.texture.pmremVersion=a.pmremVersion,e.set(a,m),m.texture;if(m!==void 0)return m.texture;{let h=a.image;return c&&h&&h.height>0||u&&h&&s(h)?(t===null&&(t=new Bl(n)),m=c?t.fromEquirectangular(a):t.fromCubemap(a),m.texture.pmremVersion=a.pmremVersion,e.set(a,m),a.addEventListener("dispose",r),m.texture):null}}}return a}function s(a){let d=0,c=6;for(let u=0;u<c;u++)a[u]!==void 0&&d++;return d===c}function r(a){let d=a.target;d.removeEventListener("dispose",r);let c=e.get(d);c!==void 0&&(e.delete(d),c.dispose())}function o(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:o}}function cM(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(i){let s=t(i);return s===null&&sp("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function dM(n,e,t,i){let s={},r=new WeakMap;function o(m){let p=m.target;p.index!==null&&e.remove(p.index);for(let f in p.attributes)e.remove(p.attributes[f]);for(let f in p.morphAttributes){let y=p.morphAttributes[f];for(let g=0,v=y.length;g<v;g++)e.remove(y[g])}p.removeEventListener("dispose",o),delete s[p.id];let h=r.get(p);h&&(e.remove(h),r.delete(p)),i.releaseStatesOfGeometry(p),p.isInstancedBufferGeometry===!0&&delete p._maxInstanceCount,t.memory.geometries--}function a(m,p){return s[p.id]===!0||(p.addEventListener("dispose",o),s[p.id]=!0,t.memory.geometries++),p}function d(m){let p=m.attributes;for(let f in p)e.update(p[f],n.ARRAY_BUFFER);let h=m.morphAttributes;for(let f in h){let y=h[f];for(let g=0,v=y.length;g<v;g++)e.update(y[g],n.ARRAY_BUFFER)}}function c(m){let p=[],h=m.index,f=m.attributes.position,y=0;if(h!==null){let x=h.array;y=h.version;for(let _=0,b=x.length;_<b;_+=3){let A=x[_+0],T=x[_+1],E=x[_+2];p.push(A,T,T,E,E,A)}}else if(f!==void 0){let x=f.array;y=f.version;for(let _=0,b=x.length/3-1;_<b;_+=3){let A=_+0,T=_+1,E=_+2;p.push(A,T,T,E,E,A)}}else return;let g=new(cv(p)?Nl:Dl)(p,1);g.version=y;let v=r.get(m);v&&e.remove(v),r.set(m,g)}function u(m){let p=r.get(m);if(p){let h=m.index;h!==null&&p.version<h.version&&c(m)}else c(m);return r.get(m)}return{get:a,update:d,getWireframeAttribute:u}}function uM(n,e,t){let i;function s(p){i=p}let r,o;function a(p){r=p.type,o=p.bytesPerElement}function d(p,h){n.drawElements(i,h,r,p*o),t.update(h,i,1)}function c(p,h,f){f!==0&&(n.drawElementsInstanced(i,h,r,p*o,f),t.update(h,i,f))}function u(p,h,f){if(f===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i,h,0,r,p,0,f);let g=0;for(let v=0;v<f;v++)g+=h[v];t.update(g,i,1)}function m(p,h,f,y){if(f===0)return;let g=e.get("WEBGL_multi_draw");if(g===null)for(let v=0;v<p.length;v++)c(p[v]/o,h[v],y[v]);else{g.multiDrawElementsInstancedWEBGL(i,h,0,r,p,0,y,0,f);let v=0;for(let x=0;x<f;x++)v+=h[x];for(let x=0;x<y.length;x++)t.update(v,i,y[x])}}this.setMode=s,this.setIndex=a,this.render=d,this.renderInstances=c,this.renderMultiDraw=u,this.renderMultiDrawInstances=m}function hM(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=a*(r/3);break;case n.LINES:t.lines+=a*(r/2);break;case n.LINE_STRIP:t.lines+=a*(r-1);break;case n.LINE_LOOP:t.lines+=a*r;break;case n.POINTS:t.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function pM(n,e,t){let i=new WeakMap,s=new Mt;function r(o,a,d){let c=o.morphTargetInfluences,u=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,m=u!==void 0?u.length:0,p=i.get(a);if(p===void 0||p.count!==m){let M=function(){E.dispose(),i.delete(a),a.removeEventListener("dispose",M)};p!==void 0&&p.texture.dispose();let h=a.morphAttributes.position!==void 0,f=a.morphAttributes.normal!==void 0,y=a.morphAttributes.color!==void 0,g=a.morphAttributes.position||[],v=a.morphAttributes.normal||[],x=a.morphAttributes.color||[],_=0;h===!0&&(_=1),f===!0&&(_=2),y===!0&&(_=3);let b=a.attributes.position.count*_,A=1;b>e.maxTextureSize&&(A=Math.ceil(b/e.maxTextureSize),b=e.maxTextureSize);let T=new Float32Array(b*A*4*m),E=new Ll(T,b,A,m);E.type=di,E.needsUpdate=!0;let w=_*4;for(let S=0;S<m;S++){let k=g[S],N=v[S],O=x[S],$=b*A*4*S;for(let P=0;P<k.count;P++){let F=P*w;h===!0&&(s.fromBufferAttribute(k,P),T[$+F+0]=s.x,T[$+F+1]=s.y,T[$+F+2]=s.z,T[$+F+3]=0),f===!0&&(s.fromBufferAttribute(N,P),T[$+F+4]=s.x,T[$+F+5]=s.y,T[$+F+6]=s.z,T[$+F+7]=0),y===!0&&(s.fromBufferAttribute(O,P),T[$+F+8]=s.x,T[$+F+9]=s.y,T[$+F+10]=s.z,T[$+F+11]=O.itemSize===4?s.w:1)}}p={count:m,texture:E,size:new Pe(b,A)},i.set(a,p),a.addEventListener("dispose",M)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)d.getUniforms().setValue(n,"morphTexture",o.morphTexture,t);else{let h=0;for(let y=0;y<c.length;y++)h+=c[y];let f=a.morphTargetsRelative?1:1-h;d.getUniforms().setValue(n,"morphTargetBaseInfluence",f),d.getUniforms().setValue(n,"morphTargetInfluences",c)}d.getUniforms().setValue(n,"morphTargetsTexture",p.texture,t),d.getUniforms().setValue(n,"morphTargetsTextureSize",p.size)}return{update:r}}function fM(n,e,t,i){let s=new WeakMap;function r(d){let c=i.render.frame,u=d.geometry,m=e.get(d,u);if(s.get(m)!==c&&(e.update(m),s.set(m,c)),d.isInstancedMesh&&(d.hasEventListener("dispose",a)===!1&&d.addEventListener("dispose",a),s.get(d)!==c&&(t.update(d.instanceMatrix,n.ARRAY_BUFFER),d.instanceColor!==null&&t.update(d.instanceColor,n.ARRAY_BUFFER),s.set(d,c))),d.isSkinnedMesh){let p=d.skeleton;s.get(p)!==c&&(p.update(),s.set(p,c))}return m}function o(){s=new WeakMap}function a(d){let c=d.target;c.removeEventListener("dispose",a),t.remove(c.instanceMatrix),c.instanceColor!==null&&t.remove(c.instanceColor)}return{update:r,dispose:o}}var zl=class extends Qt{constructor(e,t,i,s,r,o,a,d,c,u=Er){if(u!==Er&&u!==Lr)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&u===Er&&(i=ks),i===void 0&&u===Lr&&(i=kr),super(null,s,r,o,a,d,u,i,c),this.isDepthTexture=!0,this.image={width:e,height:t},this.magFilter=a!==void 0?a:ln,this.minFilter=d!==void 0?d:ln,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}},pv=new Qt,_g=new zl(1,1),fv=new Ll,mv=new xh,gv=new Ol,wg=[],bg=[],Sg=new Float32Array(16),Mg=new Float32Array(9),Eg=new Float32Array(4);function Dr(n,e,t){let i=n[0];if(i<=0||i>0)return n;let s=e*t,r=wg[s];if(r===void 0&&(r=new Float32Array(s),wg[s]=r),e!==0){i.toArray(r,0);for(let o=1,a=0;o!==e;++o)a+=t,n[o].toArray(r,a)}return r}function Et(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function At(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function rc(n,e){let t=bg[e];t===void 0&&(t=new Int32Array(e),bg[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function mM(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function gM(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Et(t,e))return;n.uniform2fv(this.addr,e),At(t,e)}}function vM(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(Et(t,e))return;n.uniform3fv(this.addr,e),At(t,e)}}function yM(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Et(t,e))return;n.uniform4fv(this.addr,e),At(t,e)}}function xM(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Et(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),At(t,e)}else{if(Et(t,i))return;Eg.set(i),n.uniformMatrix2fv(this.addr,!1,Eg),At(t,i)}}function _M(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Et(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),At(t,e)}else{if(Et(t,i))return;Mg.set(i),n.uniformMatrix3fv(this.addr,!1,Mg),At(t,i)}}function wM(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(Et(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),At(t,e)}else{if(Et(t,i))return;Sg.set(i),n.uniformMatrix4fv(this.addr,!1,Sg),At(t,i)}}function bM(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function SM(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Et(t,e))return;n.uniform2iv(this.addr,e),At(t,e)}}function MM(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Et(t,e))return;n.uniform3iv(this.addr,e),At(t,e)}}function EM(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Et(t,e))return;n.uniform4iv(this.addr,e),At(t,e)}}function AM(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function TM(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(Et(t,e))return;n.uniform2uiv(this.addr,e),At(t,e)}}function CM(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(Et(t,e))return;n.uniform3uiv(this.addr,e),At(t,e)}}function RM(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(Et(t,e))return;n.uniform4uiv(this.addr,e),At(t,e)}}function kM(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r;this.type===n.SAMPLER_2D_SHADOW?(_g.compareFunction=lv,r=_g):r=pv,t.setTexture2D(e||r,s)}function LM(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||mv,s)}function PM(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||gv,s)}function IM(n,e,t){let i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||fv,s)}function DM(n){switch(n){case 5126:return mM;case 35664:return gM;case 35665:return vM;case 35666:return yM;case 35674:return xM;case 35675:return _M;case 35676:return wM;case 5124:case 35670:return bM;case 35667:case 35671:return SM;case 35668:case 35672:return MM;case 35669:case 35673:return EM;case 5125:return AM;case 36294:return TM;case 36295:return CM;case 36296:return RM;case 35678:case 36198:case 36298:case 36306:case 35682:return kM;case 35679:case 36299:case 36307:return LM;case 35680:case 36300:case 36308:case 36293:return PM;case 36289:case 36303:case 36311:case 36292:return IM}}function NM(n,e){n.uniform1fv(this.addr,e)}function UM(n,e){let t=Dr(e,this.size,2);n.uniform2fv(this.addr,t)}function OM(n,e){let t=Dr(e,this.size,3);n.uniform3fv(this.addr,t)}function $M(n,e){let t=Dr(e,this.size,4);n.uniform4fv(this.addr,t)}function FM(n,e){let t=Dr(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function BM(n,e){let t=Dr(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function zM(n,e){let t=Dr(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function HM(n,e){n.uniform1iv(this.addr,e)}function VM(n,e){n.uniform2iv(this.addr,e)}function qM(n,e){n.uniform3iv(this.addr,e)}function WM(n,e){n.uniform4iv(this.addr,e)}function GM(n,e){n.uniform1uiv(this.addr,e)}function XM(n,e){n.uniform2uiv(this.addr,e)}function YM(n,e){n.uniform3uiv(this.addr,e)}function KM(n,e){n.uniform4uiv(this.addr,e)}function jM(n,e,t){let i=this.cache,s=e.length,r=rc(t,s);Et(i,r)||(n.uniform1iv(this.addr,r),At(i,r));for(let o=0;o!==s;++o)t.setTexture2D(e[o]||pv,r[o])}function JM(n,e,t){let i=this.cache,s=e.length,r=rc(t,s);Et(i,r)||(n.uniform1iv(this.addr,r),At(i,r));for(let o=0;o!==s;++o)t.setTexture3D(e[o]||mv,r[o])}function ZM(n,e,t){let i=this.cache,s=e.length,r=rc(t,s);Et(i,r)||(n.uniform1iv(this.addr,r),At(i,r));for(let o=0;o!==s;++o)t.setTextureCube(e[o]||gv,r[o])}function QM(n,e,t){let i=this.cache,s=e.length,r=rc(t,s);Et(i,r)||(n.uniform1iv(this.addr,r),At(i,r));for(let o=0;o!==s;++o)t.setTexture2DArray(e[o]||fv,r[o])}function e1(n){switch(n){case 5126:return NM;case 35664:return UM;case 35665:return OM;case 35666:return $M;case 35674:return FM;case 35675:return BM;case 35676:return zM;case 5124:case 35670:return HM;case 35667:case 35671:return VM;case 35668:case 35672:return qM;case 35669:case 35673:return WM;case 5125:return GM;case 36294:return XM;case 36295:return YM;case 36296:return KM;case 35678:case 36198:case 36298:case 36306:case 35682:return jM;case 35679:case 36299:case 36307:return JM;case 35680:case 36300:case 36308:case 36293:return ZM;case 36289:case 36303:case 36311:case 36292:return QM}}var bh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=DM(t.type)}},Sh=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=e1(t.type)}},Mh=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(e,t[a.id],i)}}},Pu=/(\w+)(\])?(\[|\.)?/g;function Ag(n,e){n.seq.push(e),n.map[e.id]=e}function t1(n,e,t){let i=n.name,s=i.length;for(Pu.lastIndex=0;;){let r=Pu.exec(i),o=Pu.lastIndex,a=r[1],d=r[2]==="]",c=r[3];if(d&&(a=a|0),c===void 0||c==="["&&o+2===s){Ag(t,c===void 0?new bh(a,n,e):new Sh(a,n,e));break}else{let m=t.map[a];m===void 0&&(m=new Mh(a),Ag(t,m)),t=m}}}var Tr=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=e.getActiveUniform(t,s),o=e.getUniformLocation(t,r.name);t1(r,o,this)}}setValue(e,t,i,s){let r=this.map[t];r!==void 0&&r.setValue(e,i,s)}setOptional(e,t,i){let s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let r=0,o=t.length;r!==o;++r){let a=t[r],d=i[a.id];d.needsUpdate!==!1&&a.setValue(e,d.value,s)}}static seqWithValue(e,t){let i=[];for(let s=0,r=e.length;s!==r;++s){let o=e[s];o.id in t&&i.push(o)}return i}};function Tg(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var n1=37297,i1=0;function s1(n,e){let t=n.split(`
`),i=[],s=Math.max(e-6,0),r=Math.min(e+6,t.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===e?">":" "} ${a}: ${t[o]}`)}return i.join(`
`)}function r1(n){let e=nt.getPrimaries(nt.workingColorSpace),t=nt.getPrimaries(n),i;switch(e===t?i="":e===Tl&&t===Al?i="LinearDisplayP3ToLinearSRGB":e===Al&&t===Tl&&(i="LinearSRGBToLinearDisplayP3"),n){case Bi:case sc:return[i,"LinearTransferOETF"];case Nn:case ip:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function Cg(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return t.toUpperCase()+`

`+s+`

`+s1(n.getShaderSource(e),o)}else return s}function o1(n,e){let t=r1(e);return`vec4 ${n}( vec4 value ) { return ${t[0]}( ${t[1]}( value ) ); }`}function a1(n,e){let t;switch(e){case I_:t="Linear";break;case D_:t="Reinhard";break;case N_:t="OptimizedCineon";break;case U_:t="ACESFilmic";break;case $_:t="AgX";break;case F_:t="Neutral";break;case O_:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}function l1(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",n.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(Eo).join(`
`)}function c1(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function d1(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(e,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),t[o]={type:r.type,location:n.getAttribLocation(e,o),locationSize:a}}return t}function Eo(n){return n!==""}function Rg(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function kg(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var u1=/^[ \t]*#include +<([\w\d./]+)>/gm;function Eh(n){return n.replace(u1,p1)}var h1=new Map;function p1(n,e){let t=Be[e];if(t===void 0){let i=h1.get(e);if(i!==void 0)t=Be[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return Eh(t)}var f1=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Lg(n){return n.replace(f1,m1)}function m1(n,e,t,i){let s="";for(let r=parseInt(e);r<parseInt(t);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Pg(n){let e=`precision ${n.precision} float;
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
	`;return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function g1(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===Yg?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===r_?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===li&&(e="SHADOWMAP_TYPE_VSM"),e}function v1(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case Cr:case Rr:e="ENVMAP_TYPE_CUBE";break;case ic:e="ENVMAP_TYPE_CUBE_UV";break}return e}function y1(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case Rr:e="ENVMAP_MODE_REFRACTION";break}return e}function x1(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case Kg:e="ENVMAP_BLENDING_MULTIPLY";break;case L_:e="ENVMAP_BLENDING_MIX";break;case P_:e="ENVMAP_BLENDING_ADD";break}return e}function _1(n){let e=n.envMapCubeUVHeight;if(e===null)return null;let t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),7*16)),texelHeight:i,maxMip:t}}function w1(n,e,t,i){let s=n.getContext(),r=t.defines,o=t.vertexShader,a=t.fragmentShader,d=g1(t),c=v1(t),u=y1(t),m=x1(t),p=_1(t),h=l1(t),f=c1(r),y=s.createProgram(),g,v,x=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(g=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,f].filter(Eo).join(`
`),g.length>0&&(g+=`
`),v=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,f].filter(Eo).join(`
`),v.length>0&&(v+=`
`)):(g=[Pg(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,f,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+d:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Eo).join(`
`),v=[Pg(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,f,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+u:"",t.envMap?"#define "+m:"",p?"#define CUBEUV_TEXEL_WIDTH "+p.texelWidth:"",p?"#define CUBEUV_TEXEL_HEIGHT "+p.texelHeight:"",p?"#define CUBEUV_MAX_MIP "+p.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor||t.batchingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+d:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Ni?"#define TONE_MAPPING":"",t.toneMapping!==Ni?Be.tonemapping_pars_fragment:"",t.toneMapping!==Ni?a1("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",Be.colorspace_pars_fragment,o1("linearToOutputTexel",t.outputColorSpace),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(Eo).join(`
`)),o=Eh(o),o=Rg(o,t),o=kg(o,t),a=Eh(a),a=Rg(a,t),a=kg(a,t),o=Lg(o),a=Lg(a),t.isRawShaderMaterial!==!0&&(x=`#version 300 es
`,g=[h,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+g,v=["#define varying in",t.glslVersion===Ym?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===Ym?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+v);let _=x+g+o,b=x+v+a,A=Tg(s,s.VERTEX_SHADER,_),T=Tg(s,s.FRAGMENT_SHADER,b);s.attachShader(y,A),s.attachShader(y,T),t.index0AttributeName!==void 0?s.bindAttribLocation(y,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(y,0,"position"),s.linkProgram(y);function E(k){if(n.debug.checkShaderErrors){let N=s.getProgramInfoLog(y).trim(),O=s.getShaderInfoLog(A).trim(),$=s.getShaderInfoLog(T).trim(),P=!0,F=!0;if(s.getProgramParameter(y,s.LINK_STATUS)===!1)if(P=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,y,A,T);else{let W=Cg(s,A,"vertex"),I=Cg(s,T,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(y,s.VALIDATE_STATUS)+`

Material Name: `+k.name+`
Material Type: `+k.type+`

Program Info Log: `+N+`
`+W+`
`+I)}else N!==""?console.warn("THREE.WebGLProgram: Program Info Log:",N):(O===""||$==="")&&(F=!1);F&&(k.diagnostics={runnable:P,programLog:N,vertexShader:{log:O,prefix:g},fragmentShader:{log:$,prefix:v}})}s.deleteShader(A),s.deleteShader(T),w=new Tr(s,y),M=d1(s,y)}let w;this.getUniforms=function(){return w===void 0&&E(this),w};let M;this.getAttributes=function(){return M===void 0&&E(this),M};let S=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return S===!1&&(S=s.getProgramParameter(y,n1)),S},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(y),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=i1++,this.cacheKey=e,this.usedTimes=1,this.program=y,this.vertexShader=A,this.fragmentShader=T,this}var b1=0,Ah=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){let t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(e);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new Th(e),t.set(e,i)),i}},Th=class{constructor(e){this.id=b1++,this.code=e,this.usedTimes=0}};function S1(n,e,t,i,s,r,o){let a=new Pl,d=new Ah,c=new Set,u=[],m=s.logarithmicDepthBuffer,p=s.vertexTextures,h=s.precision,f={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function y(M){return c.add(M),M===0?"uv":`uv${M}`}function g(M,S,k,N,O){let $=N.fog,P=O.geometry,F=M.isMeshStandardMaterial?N.environment:null,W=(M.isMeshStandardMaterial?t:e).get(M.envMap||F),I=W&&W.mapping===ic?W.image.height:null,J=f[M.type];M.precision!==null&&(h=s.getMaxPrecision(M.precision),h!==M.precision&&console.warn("THREE.WebGLProgram.getParameters:",M.precision,"not supported, using",h,"instead."));let j=P.morphAttributes.position||P.morphAttributes.normal||P.morphAttributes.color,Z=j!==void 0?j.length:0,Y=0;P.morphAttributes.position!==void 0&&(Y=1),P.morphAttributes.normal!==void 0&&(Y=2),P.morphAttributes.color!==void 0&&(Y=3);let he,q,te,le;if(J){let je=Un[J];he=je.vertexShader,q=je.fragmentShader}else he=M.vertexShader,q=M.fragmentShader,d.update(M),te=d.getVertexShaderID(M),le=d.getFragmentShaderID(M);let re=n.getRenderTarget(),ye=O.isInstancedMesh===!0,ge=O.isBatchedMesh===!0,Ue=!!M.map,ht=!!M.matcap,U=!!W,vt=!!M.aoMap,tt=!!M.lightMap,st=!!M.bumpMap,Se=!!M.normalMap,yt=!!M.displacementMap,De=!!M.emissiveMap,$e=!!M.metalnessMap,D=!!M.roughnessMap,C=M.anisotropy>0,K=M.clearcoat>0,ie=M.dispersion>0,se=M.iridescence>0,ne=M.sheen>0,Ee=M.transmission>0,pe=C&&!!M.anisotropyMap,ve=K&&!!M.clearcoatMap,Fe=K&&!!M.clearcoatNormalMap,oe=K&&!!M.clearcoatRoughnessMap,me=se&&!!M.iridescenceMap,We=se&&!!M.iridescenceThicknessMap,ke=ne&&!!M.sheenColorMap,xe=ne&&!!M.sheenRoughnessMap,Ne=!!M.specularMap,He=!!M.specularColorMap,ct=!!M.specularIntensityMap,B=Ee&&!!M.transmissionMap,ae=Ee&&!!M.thicknessMap,Q=!!M.gradientMap,ee=!!M.alphaMap,de=M.alphaTest>0,Te=!!M.alphaHash,Xe=!!M.extensions,xt=Ni;M.toneMapped&&(re===null||re.isXRRenderTarget===!0)&&(xt=n.toneMapping);let Lt={shaderID:J,shaderType:M.type,shaderName:M.name,vertexShader:he,fragmentShader:q,defines:M.defines,customVertexShaderID:te,customFragmentShaderID:le,isRawShaderMaterial:M.isRawShaderMaterial===!0,glslVersion:M.glslVersion,precision:h,batching:ge,batchingColor:ge&&O._colorsTexture!==null,instancing:ye,instancingColor:ye&&O.instanceColor!==null,instancingMorph:ye&&O.morphTexture!==null,supportsVertexTextures:p,outputColorSpace:re===null?n.outputColorSpace:re.isXRRenderTarget===!0?re.texture.colorSpace:Bi,alphaToCoverage:!!M.alphaToCoverage,map:Ue,matcap:ht,envMap:U,envMapMode:U&&W.mapping,envMapCubeUVHeight:I,aoMap:vt,lightMap:tt,bumpMap:st,normalMap:Se,displacementMap:p&&yt,emissiveMap:De,normalMapObjectSpace:Se&&M.normalMapType===V_,normalMapTangentSpace:Se&&M.normalMapType===av,metalnessMap:$e,roughnessMap:D,anisotropy:C,anisotropyMap:pe,clearcoat:K,clearcoatMap:ve,clearcoatNormalMap:Fe,clearcoatRoughnessMap:oe,dispersion:ie,iridescence:se,iridescenceMap:me,iridescenceThicknessMap:We,sheen:ne,sheenColorMap:ke,sheenRoughnessMap:xe,specularMap:Ne,specularColorMap:He,specularIntensityMap:ct,transmission:Ee,transmissionMap:B,thicknessMap:ae,gradientMap:Q,opaque:M.transparent===!1&&M.blending===Mr&&M.alphaToCoverage===!1,alphaMap:ee,alphaTest:de,alphaHash:Te,combine:M.combine,mapUv:Ue&&y(M.map.channel),aoMapUv:vt&&y(M.aoMap.channel),lightMapUv:tt&&y(M.lightMap.channel),bumpMapUv:st&&y(M.bumpMap.channel),normalMapUv:Se&&y(M.normalMap.channel),displacementMapUv:yt&&y(M.displacementMap.channel),emissiveMapUv:De&&y(M.emissiveMap.channel),metalnessMapUv:$e&&y(M.metalnessMap.channel),roughnessMapUv:D&&y(M.roughnessMap.channel),anisotropyMapUv:pe&&y(M.anisotropyMap.channel),clearcoatMapUv:ve&&y(M.clearcoatMap.channel),clearcoatNormalMapUv:Fe&&y(M.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:oe&&y(M.clearcoatRoughnessMap.channel),iridescenceMapUv:me&&y(M.iridescenceMap.channel),iridescenceThicknessMapUv:We&&y(M.iridescenceThicknessMap.channel),sheenColorMapUv:ke&&y(M.sheenColorMap.channel),sheenRoughnessMapUv:xe&&y(M.sheenRoughnessMap.channel),specularMapUv:Ne&&y(M.specularMap.channel),specularColorMapUv:He&&y(M.specularColorMap.channel),specularIntensityMapUv:ct&&y(M.specularIntensityMap.channel),transmissionMapUv:B&&y(M.transmissionMap.channel),thicknessMapUv:ae&&y(M.thicknessMap.channel),alphaMapUv:ee&&y(M.alphaMap.channel),vertexTangents:!!P.attributes.tangent&&(Se||C),vertexColors:M.vertexColors,vertexAlphas:M.vertexColors===!0&&!!P.attributes.color&&P.attributes.color.itemSize===4,pointsUvs:O.isPoints===!0&&!!P.attributes.uv&&(Ue||ee),fog:!!$,useFog:M.fog===!0,fogExp2:!!$&&$.isFogExp2,flatShading:M.flatShading===!0,sizeAttenuation:M.sizeAttenuation===!0,logarithmicDepthBuffer:m,skinning:O.isSkinnedMesh===!0,morphTargets:P.morphAttributes.position!==void 0,morphNormals:P.morphAttributes.normal!==void 0,morphColors:P.morphAttributes.color!==void 0,morphTargetsCount:Z,morphTextureStride:Y,numDirLights:S.directional.length,numPointLights:S.point.length,numSpotLights:S.spot.length,numSpotLightMaps:S.spotLightMap.length,numRectAreaLights:S.rectArea.length,numHemiLights:S.hemi.length,numDirLightShadows:S.directionalShadowMap.length,numPointLightShadows:S.pointShadowMap.length,numSpotLightShadows:S.spotShadowMap.length,numSpotLightShadowsWithMaps:S.numSpotLightShadowsWithMaps,numLightProbes:S.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:M.dithering,shadowMapEnabled:n.shadowMap.enabled&&k.length>0,shadowMapType:n.shadowMap.type,toneMapping:xt,decodeVideoTexture:Ue&&M.map.isVideoTexture===!0&&nt.getTransfer(M.map.colorSpace)===ot,premultipliedAlpha:M.premultipliedAlpha,doubleSided:M.side===gn,flipSided:M.side===qt,useDepthPacking:M.depthPacking>=0,depthPacking:M.depthPacking||0,index0AttributeName:M.index0AttributeName,extensionClipCullDistance:Xe&&M.extensions.clipCullDistance===!0&&i.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(Xe&&M.extensions.multiDraw===!0||ge)&&i.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:M.customProgramCacheKey()};return Lt.vertexUv1s=c.has(1),Lt.vertexUv2s=c.has(2),Lt.vertexUv3s=c.has(3),c.clear(),Lt}function v(M){let S=[];if(M.shaderID?S.push(M.shaderID):(S.push(M.customVertexShaderID),S.push(M.customFragmentShaderID)),M.defines!==void 0)for(let k in M.defines)S.push(k),S.push(M.defines[k]);return M.isRawShaderMaterial===!1&&(x(S,M),_(S,M),S.push(n.outputColorSpace)),S.push(M.customProgramCacheKey),S.join()}function x(M,S){M.push(S.precision),M.push(S.outputColorSpace),M.push(S.envMapMode),M.push(S.envMapCubeUVHeight),M.push(S.mapUv),M.push(S.alphaMapUv),M.push(S.lightMapUv),M.push(S.aoMapUv),M.push(S.bumpMapUv),M.push(S.normalMapUv),M.push(S.displacementMapUv),M.push(S.emissiveMapUv),M.push(S.metalnessMapUv),M.push(S.roughnessMapUv),M.push(S.anisotropyMapUv),M.push(S.clearcoatMapUv),M.push(S.clearcoatNormalMapUv),M.push(S.clearcoatRoughnessMapUv),M.push(S.iridescenceMapUv),M.push(S.iridescenceThicknessMapUv),M.push(S.sheenColorMapUv),M.push(S.sheenRoughnessMapUv),M.push(S.specularMapUv),M.push(S.specularColorMapUv),M.push(S.specularIntensityMapUv),M.push(S.transmissionMapUv),M.push(S.thicknessMapUv),M.push(S.combine),M.push(S.fogExp2),M.push(S.sizeAttenuation),M.push(S.morphTargetsCount),M.push(S.morphAttributeCount),M.push(S.numDirLights),M.push(S.numPointLights),M.push(S.numSpotLights),M.push(S.numSpotLightMaps),M.push(S.numHemiLights),M.push(S.numRectAreaLights),M.push(S.numDirLightShadows),M.push(S.numPointLightShadows),M.push(S.numSpotLightShadows),M.push(S.numSpotLightShadowsWithMaps),M.push(S.numLightProbes),M.push(S.shadowMapType),M.push(S.toneMapping),M.push(S.numClippingPlanes),M.push(S.numClipIntersection),M.push(S.depthPacking)}function _(M,S){a.disableAll(),S.supportsVertexTextures&&a.enable(0),S.instancing&&a.enable(1),S.instancingColor&&a.enable(2),S.instancingMorph&&a.enable(3),S.matcap&&a.enable(4),S.envMap&&a.enable(5),S.normalMapObjectSpace&&a.enable(6),S.normalMapTangentSpace&&a.enable(7),S.clearcoat&&a.enable(8),S.iridescence&&a.enable(9),S.alphaTest&&a.enable(10),S.vertexColors&&a.enable(11),S.vertexAlphas&&a.enable(12),S.vertexUv1s&&a.enable(13),S.vertexUv2s&&a.enable(14),S.vertexUv3s&&a.enable(15),S.vertexTangents&&a.enable(16),S.anisotropy&&a.enable(17),S.alphaHash&&a.enable(18),S.batching&&a.enable(19),S.dispersion&&a.enable(20),S.batchingColor&&a.enable(21),M.push(a.mask),a.disableAll(),S.fog&&a.enable(0),S.useFog&&a.enable(1),S.flatShading&&a.enable(2),S.logarithmicDepthBuffer&&a.enable(3),S.skinning&&a.enable(4),S.morphTargets&&a.enable(5),S.morphNormals&&a.enable(6),S.morphColors&&a.enable(7),S.premultipliedAlpha&&a.enable(8),S.shadowMapEnabled&&a.enable(9),S.doubleSided&&a.enable(10),S.flipSided&&a.enable(11),S.useDepthPacking&&a.enable(12),S.dithering&&a.enable(13),S.transmission&&a.enable(14),S.sheen&&a.enable(15),S.opaque&&a.enable(16),S.pointsUvs&&a.enable(17),S.decodeVideoTexture&&a.enable(18),S.alphaToCoverage&&a.enable(19),M.push(a.mask)}function b(M){let S=f[M.type],k;if(S){let N=Un[S];k=fw.clone(N.uniforms)}else k=M.uniforms;return k}function A(M,S){let k;for(let N=0,O=u.length;N<O;N++){let $=u[N];if($.cacheKey===S){k=$,++k.usedTimes;break}}return k===void 0&&(k=new w1(n,S,M,r),u.push(k)),k}function T(M){if(--M.usedTimes===0){let S=u.indexOf(M);u[S]=u[u.length-1],u.pop(),M.destroy()}}function E(M){d.remove(M)}function w(){d.dispose()}return{getParameters:g,getProgramCacheKey:v,getUniforms:b,acquireProgram:A,releaseProgram:T,releaseShaderCache:E,programs:u,dispose:w}}function M1(){let n=new WeakMap;function e(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function t(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:e,remove:t,update:i,dispose:s}}function E1(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function Ig(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function Dg(){let n=[],e=0,t=[],i=[],s=[];function r(){e=0,t.length=0,i.length=0,s.length=0}function o(m,p,h,f,y,g){let v=n[e];return v===void 0?(v={id:m.id,object:m,geometry:p,material:h,groupOrder:f,renderOrder:m.renderOrder,z:y,group:g},n[e]=v):(v.id=m.id,v.object=m,v.geometry=p,v.material=h,v.groupOrder=f,v.renderOrder=m.renderOrder,v.z=y,v.group=g),e++,v}function a(m,p,h,f,y,g){let v=o(m,p,h,f,y,g);h.transmission>0?i.push(v):h.transparent===!0?s.push(v):t.push(v)}function d(m,p,h,f,y,g){let v=o(m,p,h,f,y,g);h.transmission>0?i.unshift(v):h.transparent===!0?s.unshift(v):t.unshift(v)}function c(m,p){t.length>1&&t.sort(m||E1),i.length>1&&i.sort(p||Ig),s.length>1&&s.sort(p||Ig)}function u(){for(let m=e,p=n.length;m<p;m++){let h=n[m];if(h.id===null)break;h.id=null,h.object=null,h.geometry=null,h.material=null,h.group=null}}return{opaque:t,transmissive:i,transparent:s,init:r,push:a,unshift:d,finish:u,sort:c}}function A1(){let n=new WeakMap;function e(i,s){let r=n.get(i),o;return r===void 0?(o=new Dg,n.set(i,[o])):s>=r.length?(o=new Dg,r.push(o)):o=r[s],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function T1(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new H,color:new Le};break;case"SpotLight":t={position:new H,direction:new H,color:new Le,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new H,color:new Le,distance:0,decay:0};break;case"HemisphereLight":t={direction:new H,skyColor:new Le,groundColor:new Le};break;case"RectAreaLight":t={color:new Le,position:new H,halfWidth:new H,halfHeight:new H};break}return n[e.id]=t,t}}}function C1(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Pe};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Pe};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Pe,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var R1=0;function k1(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function L1(n){let e=new T1,t=C1(),i={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)i.probe.push(new H);let s=new H,r=new ut,o=new ut;function a(c){let u=0,m=0,p=0;for(let M=0;M<9;M++)i.probe[M].set(0,0,0);let h=0,f=0,y=0,g=0,v=0,x=0,_=0,b=0,A=0,T=0,E=0;c.sort(k1);for(let M=0,S=c.length;M<S;M++){let k=c[M],N=k.color,O=k.intensity,$=k.distance,P=k.shadow&&k.shadow.map?k.shadow.map.texture:null;if(k.isAmbientLight)u+=N.r*O,m+=N.g*O,p+=N.b*O;else if(k.isLightProbe){for(let F=0;F<9;F++)i.probe[F].addScaledVector(k.sh.coefficients[F],O);E++}else if(k.isDirectionalLight){let F=e.get(k);if(F.color.copy(k.color).multiplyScalar(k.intensity),k.castShadow){let W=k.shadow,I=t.get(k);I.shadowIntensity=W.intensity,I.shadowBias=W.bias,I.shadowNormalBias=W.normalBias,I.shadowRadius=W.radius,I.shadowMapSize=W.mapSize,i.directionalShadow[h]=I,i.directionalShadowMap[h]=P,i.directionalShadowMatrix[h]=k.shadow.matrix,x++}i.directional[h]=F,h++}else if(k.isSpotLight){let F=e.get(k);F.position.setFromMatrixPosition(k.matrixWorld),F.color.copy(N).multiplyScalar(O),F.distance=$,F.coneCos=Math.cos(k.angle),F.penumbraCos=Math.cos(k.angle*(1-k.penumbra)),F.decay=k.decay,i.spot[y]=F;let W=k.shadow;if(k.map&&(i.spotLightMap[A]=k.map,A++,W.updateMatrices(k),k.castShadow&&T++),i.spotLightMatrix[y]=W.matrix,k.castShadow){let I=t.get(k);I.shadowIntensity=W.intensity,I.shadowBias=W.bias,I.shadowNormalBias=W.normalBias,I.shadowRadius=W.radius,I.shadowMapSize=W.mapSize,i.spotShadow[y]=I,i.spotShadowMap[y]=P,b++}y++}else if(k.isRectAreaLight){let F=e.get(k);F.color.copy(N).multiplyScalar(O),F.halfWidth.set(k.width*.5,0,0),F.halfHeight.set(0,k.height*.5,0),i.rectArea[g]=F,g++}else if(k.isPointLight){let F=e.get(k);if(F.color.copy(k.color).multiplyScalar(k.intensity),F.distance=k.distance,F.decay=k.decay,k.castShadow){let W=k.shadow,I=t.get(k);I.shadowIntensity=W.intensity,I.shadowBias=W.bias,I.shadowNormalBias=W.normalBias,I.shadowRadius=W.radius,I.shadowMapSize=W.mapSize,I.shadowCameraNear=W.camera.near,I.shadowCameraFar=W.camera.far,i.pointShadow[f]=I,i.pointShadowMap[f]=P,i.pointShadowMatrix[f]=k.shadow.matrix,_++}i.point[f]=F,f++}else if(k.isHemisphereLight){let F=e.get(k);F.skyColor.copy(k.color).multiplyScalar(O),F.groundColor.copy(k.groundColor).multiplyScalar(O),i.hemi[v]=F,v++}}g>0&&(n.has("OES_texture_float_linear")===!0?(i.rectAreaLTC1=ue.LTC_FLOAT_1,i.rectAreaLTC2=ue.LTC_FLOAT_2):(i.rectAreaLTC1=ue.LTC_HALF_1,i.rectAreaLTC2=ue.LTC_HALF_2)),i.ambient[0]=u,i.ambient[1]=m,i.ambient[2]=p;let w=i.hash;(w.directionalLength!==h||w.pointLength!==f||w.spotLength!==y||w.rectAreaLength!==g||w.hemiLength!==v||w.numDirectionalShadows!==x||w.numPointShadows!==_||w.numSpotShadows!==b||w.numSpotMaps!==A||w.numLightProbes!==E)&&(i.directional.length=h,i.spot.length=y,i.rectArea.length=g,i.point.length=f,i.hemi.length=v,i.directionalShadow.length=x,i.directionalShadowMap.length=x,i.pointShadow.length=_,i.pointShadowMap.length=_,i.spotShadow.length=b,i.spotShadowMap.length=b,i.directionalShadowMatrix.length=x,i.pointShadowMatrix.length=_,i.spotLightMatrix.length=b+A-T,i.spotLightMap.length=A,i.numSpotLightShadowsWithMaps=T,i.numLightProbes=E,w.directionalLength=h,w.pointLength=f,w.spotLength=y,w.rectAreaLength=g,w.hemiLength=v,w.numDirectionalShadows=x,w.numPointShadows=_,w.numSpotShadows=b,w.numSpotMaps=A,w.numLightProbes=E,i.version=R1++)}function d(c,u){let m=0,p=0,h=0,f=0,y=0,g=u.matrixWorldInverse;for(let v=0,x=c.length;v<x;v++){let _=c[v];if(_.isDirectionalLight){let b=i.directional[m];b.direction.setFromMatrixPosition(_.matrixWorld),s.setFromMatrixPosition(_.target.matrixWorld),b.direction.sub(s),b.direction.transformDirection(g),m++}else if(_.isSpotLight){let b=i.spot[h];b.position.setFromMatrixPosition(_.matrixWorld),b.position.applyMatrix4(g),b.direction.setFromMatrixPosition(_.matrixWorld),s.setFromMatrixPosition(_.target.matrixWorld),b.direction.sub(s),b.direction.transformDirection(g),h++}else if(_.isRectAreaLight){let b=i.rectArea[f];b.position.setFromMatrixPosition(_.matrixWorld),b.position.applyMatrix4(g),o.identity(),r.copy(_.matrixWorld),r.premultiply(g),o.extractRotation(r),b.halfWidth.set(_.width*.5,0,0),b.halfHeight.set(0,_.height*.5,0),b.halfWidth.applyMatrix4(o),b.halfHeight.applyMatrix4(o),f++}else if(_.isPointLight){let b=i.point[p];b.position.setFromMatrixPosition(_.matrixWorld),b.position.applyMatrix4(g),p++}else if(_.isHemisphereLight){let b=i.hemi[y];b.direction.setFromMatrixPosition(_.matrixWorld),b.direction.transformDirection(g),y++}}}return{setup:a,setupView:d,state:i}}function Ng(n){let e=new L1(n),t=[],i=[];function s(u){c.camera=u,t.length=0,i.length=0}function r(u){t.push(u)}function o(u){i.push(u)}function a(){e.setup(t)}function d(u){e.setupView(t,u)}let c={lightsArray:t,shadowsArray:i,camera:null,lights:e,transmissionRenderTarget:{}};return{init:s,state:c,setupLights:a,setupLightsView:d,pushLight:r,pushShadow:o}}function P1(n){let e=new WeakMap;function t(s,r=0){let o=e.get(s),a;return o===void 0?(a=new Ng(n),e.set(s,[a])):r>=o.length?(a=new Ng(n),o.push(a)):a=o[r],a}function i(){e=new WeakMap}return{get:t,dispose:i}}var Ch=class extends Fn{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=z_,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},Rh=class extends Fn{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}},I1=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,D1=`uniform sampler2D shadow_pass;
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
}`;function N1(n,e,t){let i=new Ro,s=new Pe,r=new Pe,o=new Mt,a=new Ch({depthPacking:H_}),d=new Rh,c={},u=t.maxTextureSize,m={[Oi]:qt,[qt]:Oi,[gn]:gn},p=new Bn({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Pe},radius:{value:4}},vertexShader:I1,fragmentShader:D1}),h=p.clone();h.defines.HORIZONTAL_PASS=1;let f=new kt;f.setAttribute("position",new Zt(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let y=new it(f,p),g=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Yg;let v=this.type;this.render=function(T,E,w){if(g.enabled===!1||g.autoUpdate===!1&&g.needsUpdate===!1||T.length===0)return;let M=n.getRenderTarget(),S=n.getActiveCubeFace(),k=n.getActiveMipmapLevel(),N=n.state;N.setBlending(Di),N.buffers.color.setClear(1,1,1,1),N.buffers.depth.setTest(!0),N.setScissorTest(!1);let O=v!==li&&this.type===li,$=v===li&&this.type!==li;for(let P=0,F=T.length;P<F;P++){let W=T[P],I=W.shadow;if(I===void 0){console.warn("THREE.WebGLShadowMap:",W,"has no shadow.");continue}if(I.autoUpdate===!1&&I.needsUpdate===!1)continue;s.copy(I.mapSize);let J=I.getFrameExtents();if(s.multiply(J),r.copy(I.mapSize),(s.x>u||s.y>u)&&(s.x>u&&(r.x=Math.floor(u/J.x),s.x=r.x*J.x,I.mapSize.x=r.x),s.y>u&&(r.y=Math.floor(u/J.y),s.y=r.y*J.y,I.mapSize.y=r.y)),I.map===null||O===!0||$===!0){let Z=this.type!==li?{minFilter:ln,magFilter:ln}:{};I.map!==null&&I.map.dispose(),I.map=new pi(s.x,s.y,Z),I.map.texture.name=W.name+".shadowMap",I.camera.updateProjectionMatrix()}n.setRenderTarget(I.map),n.clear();let j=I.getViewportCount();for(let Z=0;Z<j;Z++){let Y=I.getViewport(Z);o.set(r.x*Y.x,r.y*Y.y,r.x*Y.z,r.y*Y.w),N.viewport(o),I.updateMatrices(W,Z),i=I.getFrustum(),b(E,w,I.camera,W,this.type)}I.isPointLightShadow!==!0&&this.type===li&&x(I,w),I.needsUpdate=!1}v=this.type,g.needsUpdate=!1,n.setRenderTarget(M,S,k)};function x(T,E){let w=e.update(y);p.defines.VSM_SAMPLES!==T.blurSamples&&(p.defines.VSM_SAMPLES=T.blurSamples,h.defines.VSM_SAMPLES=T.blurSamples,p.needsUpdate=!0,h.needsUpdate=!0),T.mapPass===null&&(T.mapPass=new pi(s.x,s.y)),p.uniforms.shadow_pass.value=T.map.texture,p.uniforms.resolution.value=T.mapSize,p.uniforms.radius.value=T.radius,n.setRenderTarget(T.mapPass),n.clear(),n.renderBufferDirect(E,null,w,p,y,null),h.uniforms.shadow_pass.value=T.mapPass.texture,h.uniforms.resolution.value=T.mapSize,h.uniforms.radius.value=T.radius,n.setRenderTarget(T.map),n.clear(),n.renderBufferDirect(E,null,w,h,y,null)}function _(T,E,w,M){let S=null,k=w.isPointLight===!0?T.customDistanceMaterial:T.customDepthMaterial;if(k!==void 0)S=k;else if(S=w.isPointLight===!0?d:a,n.localClippingEnabled&&E.clipShadows===!0&&Array.isArray(E.clippingPlanes)&&E.clippingPlanes.length!==0||E.displacementMap&&E.displacementScale!==0||E.alphaMap&&E.alphaTest>0||E.map&&E.alphaTest>0){let N=S.uuid,O=E.uuid,$=c[N];$===void 0&&($={},c[N]=$);let P=$[O];P===void 0&&(P=S.clone(),$[O]=P,E.addEventListener("dispose",A)),S=P}if(S.visible=E.visible,S.wireframe=E.wireframe,M===li?S.side=E.shadowSide!==null?E.shadowSide:E.side:S.side=E.shadowSide!==null?E.shadowSide:m[E.side],S.alphaMap=E.alphaMap,S.alphaTest=E.alphaTest,S.map=E.map,S.clipShadows=E.clipShadows,S.clippingPlanes=E.clippingPlanes,S.clipIntersection=E.clipIntersection,S.displacementMap=E.displacementMap,S.displacementScale=E.displacementScale,S.displacementBias=E.displacementBias,S.wireframeLinewidth=E.wireframeLinewidth,S.linewidth=E.linewidth,w.isPointLight===!0&&S.isMeshDistanceMaterial===!0){let N=n.properties.get(S);N.light=w}return S}function b(T,E,w,M,S){if(T.visible===!1)return;if(T.layers.test(E.layers)&&(T.isMesh||T.isLine||T.isPoints)&&(T.castShadow||T.receiveShadow&&S===li)&&(!T.frustumCulled||i.intersectsObject(T))){T.modelViewMatrix.multiplyMatrices(w.matrixWorldInverse,T.matrixWorld);let O=e.update(T),$=T.material;if(Array.isArray($)){let P=O.groups;for(let F=0,W=P.length;F<W;F++){let I=P[F],J=$[I.materialIndex];if(J&&J.visible){let j=_(T,J,M,S);T.onBeforeShadow(n,T,E,w,O,j,I),n.renderBufferDirect(w,null,O,j,T,I),T.onAfterShadow(n,T,E,w,O,j,I)}}}else if($.visible){let P=_(T,$,M,S);T.onBeforeShadow(n,T,E,w,O,P,null),n.renderBufferDirect(w,null,O,P,T,null),T.onAfterShadow(n,T,E,w,O,P,null)}}let N=T.children;for(let O=0,$=N.length;O<$;O++)b(N[O],E,w,M,S)}function A(T){T.target.removeEventListener("dispose",A);for(let w in c){let M=c[w],S=T.target.uuid;S in M&&(M[S].dispose(),delete M[S])}}}function U1(n){function e(){let B=!1,ae=new Mt,Q=null,ee=new Mt(0,0,0,0);return{setMask:function(de){Q!==de&&!B&&(n.colorMask(de,de,de,de),Q=de)},setLocked:function(de){B=de},setClear:function(de,Te,Xe,xt,Lt){Lt===!0&&(de*=xt,Te*=xt,Xe*=xt),ae.set(de,Te,Xe,xt),ee.equals(ae)===!1&&(n.clearColor(de,Te,Xe,xt),ee.copy(ae))},reset:function(){B=!1,Q=null,ee.set(-1,0,0,0)}}}function t(){let B=!1,ae=null,Q=null,ee=null;return{setTest:function(de){de?le(n.DEPTH_TEST):re(n.DEPTH_TEST)},setMask:function(de){ae!==de&&!B&&(n.depthMask(de),ae=de)},setFunc:function(de){if(Q!==de){switch(de){case M_:n.depthFunc(n.NEVER);break;case E_:n.depthFunc(n.ALWAYS);break;case A_:n.depthFunc(n.LESS);break;case Sl:n.depthFunc(n.LEQUAL);break;case T_:n.depthFunc(n.EQUAL);break;case C_:n.depthFunc(n.GEQUAL);break;case R_:n.depthFunc(n.GREATER);break;case k_:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}Q=de}},setLocked:function(de){B=de},setClear:function(de){ee!==de&&(n.clearDepth(de),ee=de)},reset:function(){B=!1,ae=null,Q=null,ee=null}}}function i(){let B=!1,ae=null,Q=null,ee=null,de=null,Te=null,Xe=null,xt=null,Lt=null;return{setTest:function(je){B||(je?le(n.STENCIL_TEST):re(n.STENCIL_TEST))},setMask:function(je){ae!==je&&!B&&(n.stencilMask(je),ae=je)},setFunc:function(je,jn,En){(Q!==je||ee!==jn||de!==En)&&(n.stencilFunc(je,jn,En),Q=je,ee=jn,de=En)},setOp:function(je,jn,En){(Te!==je||Xe!==jn||xt!==En)&&(n.stencilOp(je,jn,En),Te=je,Xe=jn,xt=En)},setLocked:function(je){B=je},setClear:function(je){Lt!==je&&(n.clearStencil(je),Lt=je)},reset:function(){B=!1,ae=null,Q=null,ee=null,de=null,Te=null,Xe=null,xt=null,Lt=null}}}let s=new e,r=new t,o=new i,a=new WeakMap,d=new WeakMap,c={},u={},m=new WeakMap,p=[],h=null,f=!1,y=null,g=null,v=null,x=null,_=null,b=null,A=null,T=new Le(0,0,0),E=0,w=!1,M=null,S=null,k=null,N=null,O=null,$=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),P=!1,F=0,W=n.getParameter(n.VERSION);W.indexOf("WebGL")!==-1?(F=parseFloat(/^WebGL (\d)/.exec(W)[1]),P=F>=1):W.indexOf("OpenGL ES")!==-1&&(F=parseFloat(/^OpenGL ES (\d)/.exec(W)[1]),P=F>=2);let I=null,J={},j=n.getParameter(n.SCISSOR_BOX),Z=n.getParameter(n.VIEWPORT),Y=new Mt().fromArray(j),he=new Mt().fromArray(Z);function q(B,ae,Q,ee){let de=new Uint8Array(4),Te=n.createTexture();n.bindTexture(B,Te),n.texParameteri(B,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(B,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let Xe=0;Xe<Q;Xe++)B===n.TEXTURE_3D||B===n.TEXTURE_2D_ARRAY?n.texImage3D(ae,0,n.RGBA,1,1,ee,0,n.RGBA,n.UNSIGNED_BYTE,de):n.texImage2D(ae+Xe,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,de);return Te}let te={};te[n.TEXTURE_2D]=q(n.TEXTURE_2D,n.TEXTURE_2D,1),te[n.TEXTURE_CUBE_MAP]=q(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),te[n.TEXTURE_2D_ARRAY]=q(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),te[n.TEXTURE_3D]=q(n.TEXTURE_3D,n.TEXTURE_3D,1,1),s.setClear(0,0,0,1),r.setClear(1),o.setClear(0),le(n.DEPTH_TEST),r.setFunc(Sl),st(!1),Se(Bm),le(n.CULL_FACE),vt(Di);function le(B){c[B]!==!0&&(n.enable(B),c[B]=!0)}function re(B){c[B]!==!1&&(n.disable(B),c[B]=!1)}function ye(B,ae){return u[B]!==ae?(n.bindFramebuffer(B,ae),u[B]=ae,B===n.DRAW_FRAMEBUFFER&&(u[n.FRAMEBUFFER]=ae),B===n.FRAMEBUFFER&&(u[n.DRAW_FRAMEBUFFER]=ae),!0):!1}function ge(B,ae){let Q=p,ee=!1;if(B){Q=m.get(ae),Q===void 0&&(Q=[],m.set(ae,Q));let de=B.textures;if(Q.length!==de.length||Q[0]!==n.COLOR_ATTACHMENT0){for(let Te=0,Xe=de.length;Te<Xe;Te++)Q[Te]=n.COLOR_ATTACHMENT0+Te;Q.length=de.length,ee=!0}}else Q[0]!==n.BACK&&(Q[0]=n.BACK,ee=!0);ee&&n.drawBuffers(Q)}function Ue(B){return h!==B?(n.useProgram(B),h=B,!0):!1}let ht={[Es]:n.FUNC_ADD,[a_]:n.FUNC_SUBTRACT,[l_]:n.FUNC_REVERSE_SUBTRACT};ht[c_]=n.MIN,ht[d_]=n.MAX;let U={[u_]:n.ZERO,[h_]:n.ONE,[p_]:n.SRC_COLOR,[Uu]:n.SRC_ALPHA,[x_]:n.SRC_ALPHA_SATURATE,[v_]:n.DST_COLOR,[m_]:n.DST_ALPHA,[f_]:n.ONE_MINUS_SRC_COLOR,[Ou]:n.ONE_MINUS_SRC_ALPHA,[y_]:n.ONE_MINUS_DST_COLOR,[g_]:n.ONE_MINUS_DST_ALPHA,[__]:n.CONSTANT_COLOR,[w_]:n.ONE_MINUS_CONSTANT_COLOR,[b_]:n.CONSTANT_ALPHA,[S_]:n.ONE_MINUS_CONSTANT_ALPHA};function vt(B,ae,Q,ee,de,Te,Xe,xt,Lt,je){if(B===Di){f===!0&&(re(n.BLEND),f=!1);return}if(f===!1&&(le(n.BLEND),f=!0),B!==o_){if(B!==y||je!==w){if((g!==Es||_!==Es)&&(n.blendEquation(n.FUNC_ADD),g=Es,_=Es),je)switch(B){case Mr:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case zm:n.blendFunc(n.ONE,n.ONE);break;case Hm:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Vm:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",B);break}else switch(B){case Mr:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case zm:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case Hm:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case Vm:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",B);break}v=null,x=null,b=null,A=null,T.set(0,0,0),E=0,y=B,w=je}return}de=de||ae,Te=Te||Q,Xe=Xe||ee,(ae!==g||de!==_)&&(n.blendEquationSeparate(ht[ae],ht[de]),g=ae,_=de),(Q!==v||ee!==x||Te!==b||Xe!==A)&&(n.blendFuncSeparate(U[Q],U[ee],U[Te],U[Xe]),v=Q,x=ee,b=Te,A=Xe),(xt.equals(T)===!1||Lt!==E)&&(n.blendColor(xt.r,xt.g,xt.b,Lt),T.copy(xt),E=Lt),y=B,w=!1}function tt(B,ae){B.side===gn?re(n.CULL_FACE):le(n.CULL_FACE);let Q=B.side===qt;ae&&(Q=!Q),st(Q),B.blending===Mr&&B.transparent===!1?vt(Di):vt(B.blending,B.blendEquation,B.blendSrc,B.blendDst,B.blendEquationAlpha,B.blendSrcAlpha,B.blendDstAlpha,B.blendColor,B.blendAlpha,B.premultipliedAlpha),r.setFunc(B.depthFunc),r.setTest(B.depthTest),r.setMask(B.depthWrite),s.setMask(B.colorWrite);let ee=B.stencilWrite;o.setTest(ee),ee&&(o.setMask(B.stencilWriteMask),o.setFunc(B.stencilFunc,B.stencilRef,B.stencilFuncMask),o.setOp(B.stencilFail,B.stencilZFail,B.stencilZPass)),De(B.polygonOffset,B.polygonOffsetFactor,B.polygonOffsetUnits),B.alphaToCoverage===!0?le(n.SAMPLE_ALPHA_TO_COVERAGE):re(n.SAMPLE_ALPHA_TO_COVERAGE)}function st(B){M!==B&&(B?n.frontFace(n.CW):n.frontFace(n.CCW),M=B)}function Se(B){B!==i_?(le(n.CULL_FACE),B!==S&&(B===Bm?n.cullFace(n.BACK):B===s_?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):re(n.CULL_FACE),S=B}function yt(B){B!==k&&(P&&n.lineWidth(B),k=B)}function De(B,ae,Q){B?(le(n.POLYGON_OFFSET_FILL),(N!==ae||O!==Q)&&(n.polygonOffset(ae,Q),N=ae,O=Q)):re(n.POLYGON_OFFSET_FILL)}function $e(B){B?le(n.SCISSOR_TEST):re(n.SCISSOR_TEST)}function D(B){B===void 0&&(B=n.TEXTURE0+$-1),I!==B&&(n.activeTexture(B),I=B)}function C(B,ae,Q){Q===void 0&&(I===null?Q=n.TEXTURE0+$-1:Q=I);let ee=J[Q];ee===void 0&&(ee={type:void 0,texture:void 0},J[Q]=ee),(ee.type!==B||ee.texture!==ae)&&(I!==Q&&(n.activeTexture(Q),I=Q),n.bindTexture(B,ae||te[B]),ee.type=B,ee.texture=ae)}function K(){let B=J[I];B!==void 0&&B.type!==void 0&&(n.bindTexture(B.type,null),B.type=void 0,B.texture=void 0)}function ie(){try{n.compressedTexImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function se(){try{n.compressedTexImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function ne(){try{n.texSubImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Ee(){try{n.texSubImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function pe(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function ve(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Fe(){try{n.texStorage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function oe(){try{n.texStorage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function me(){try{n.texImage2D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function We(){try{n.texImage3D.apply(n,arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function ke(B){Y.equals(B)===!1&&(n.scissor(B.x,B.y,B.z,B.w),Y.copy(B))}function xe(B){he.equals(B)===!1&&(n.viewport(B.x,B.y,B.z,B.w),he.copy(B))}function Ne(B,ae){let Q=d.get(ae);Q===void 0&&(Q=new WeakMap,d.set(ae,Q));let ee=Q.get(B);ee===void 0&&(ee=n.getUniformBlockIndex(ae,B.name),Q.set(B,ee))}function He(B,ae){let ee=d.get(ae).get(B);a.get(ae)!==ee&&(n.uniformBlockBinding(ae,ee,B.__bindingPointIndex),a.set(ae,ee))}function ct(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),c={},I=null,J={},u={},m=new WeakMap,p=[],h=null,f=!1,y=null,g=null,v=null,x=null,_=null,b=null,A=null,T=new Le(0,0,0),E=0,w=!1,M=null,S=null,k=null,N=null,O=null,Y.set(0,0,n.canvas.width,n.canvas.height),he.set(0,0,n.canvas.width,n.canvas.height),s.reset(),r.reset(),o.reset()}return{buffers:{color:s,depth:r,stencil:o},enable:le,disable:re,bindFramebuffer:ye,drawBuffers:ge,useProgram:Ue,setBlending:vt,setMaterial:tt,setFlipSided:st,setCullFace:Se,setLineWidth:yt,setPolygonOffset:De,setScissorTest:$e,activeTexture:D,bindTexture:C,unbindTexture:K,compressedTexImage2D:ie,compressedTexImage3D:se,texImage2D:me,texImage3D:We,updateUBOMapping:Ne,uniformBlockBinding:He,texStorage2D:Fe,texStorage3D:oe,texSubImage2D:ne,texSubImage3D:Ee,compressedTexSubImage2D:pe,compressedTexSubImage3D:ve,scissor:ke,viewport:xe,reset:ct}}function Ug(n,e,t,i){let s=O1(i);switch(t){case ev:return n*e;case nv:return n*e;case iv:return n*e*2;case sv:return n*e/s.components*s.byteLength;case ep:return n*e/s.components*s.byteLength;case rv:return n*e*2/s.components*s.byteLength;case tp:return n*e*2/s.components*s.byteLength;case tv:return n*e*3/s.components*s.byteLength;case yn:return n*e*4/s.components*s.byteLength;case np:return n*e*4/s.components*s.byteLength;case yl:case xl:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case _l:case wl:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case Vu:case Wu:return Math.max(n,16)*Math.max(e,8)/4;case Hu:case qu:return Math.max(n,8)*Math.max(e,8)/2;case Gu:case Xu:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case Yu:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case Ku:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case ju:return Math.floor((n+4)/5)*Math.floor((e+3)/4)*16;case Ju:return Math.floor((n+4)/5)*Math.floor((e+4)/5)*16;case Zu:return Math.floor((n+5)/6)*Math.floor((e+4)/5)*16;case Qu:return Math.floor((n+5)/6)*Math.floor((e+5)/6)*16;case eh:return Math.floor((n+7)/8)*Math.floor((e+4)/5)*16;case th:return Math.floor((n+7)/8)*Math.floor((e+5)/6)*16;case nh:return Math.floor((n+7)/8)*Math.floor((e+7)/8)*16;case ih:return Math.floor((n+9)/10)*Math.floor((e+4)/5)*16;case sh:return Math.floor((n+9)/10)*Math.floor((e+5)/6)*16;case rh:return Math.floor((n+9)/10)*Math.floor((e+7)/8)*16;case oh:return Math.floor((n+9)/10)*Math.floor((e+9)/10)*16;case ah:return Math.floor((n+11)/12)*Math.floor((e+9)/10)*16;case lh:return Math.floor((n+11)/12)*Math.floor((e+11)/12)*16;case bl:case ch:case dh:return Math.ceil(n/4)*Math.ceil(e/4)*16;case ov:case uh:return Math.ceil(n/4)*Math.ceil(e/4)*8;case hh:case ph:return Math.ceil(n/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function O1(n){switch(n){case hi:case Jg:return{byteLength:1,components:1};case To:case Zg:case Uo:return{byteLength:2,components:1};case Zh:case Qh:return{byteLength:2,components:4};case ks:case Jh:case di:return{byteLength:4,components:1};case Qg:return{byteLength:4,components:3}}throw new Error(`Unknown texture type ${n}.`)}function $1(n,e,t,i,s,r,o){let a=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,d=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new Pe,u=new WeakMap,m,p=new WeakMap,h=!1;try{h=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function f(D,C){return h?new OffscreenCanvas(D,C):Rl("canvas")}function y(D,C,K){let ie=1,se=$e(D);if((se.width>K||se.height>K)&&(ie=K/Math.max(se.width,se.height)),ie<1)if(typeof HTMLImageElement<"u"&&D instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&D instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&D instanceof ImageBitmap||typeof VideoFrame<"u"&&D instanceof VideoFrame){let ne=Math.floor(ie*se.width),Ee=Math.floor(ie*se.height);m===void 0&&(m=f(ne,Ee));let pe=C?f(ne,Ee):m;return pe.width=ne,pe.height=Ee,pe.getContext("2d").drawImage(D,0,0,ne,Ee),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+se.width+"x"+se.height+") to ("+ne+"x"+Ee+")."),pe}else return"data"in D&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+se.width+"x"+se.height+")."),D;return D}function g(D){return D.generateMipmaps&&D.minFilter!==ln&&D.minFilter!==vn}function v(D){n.generateMipmap(D)}function x(D,C,K,ie,se=!1){if(D!==null){if(n[D]!==void 0)return n[D];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+D+"'")}let ne=C;if(C===n.RED&&(K===n.FLOAT&&(ne=n.R32F),K===n.HALF_FLOAT&&(ne=n.R16F),K===n.UNSIGNED_BYTE&&(ne=n.R8)),C===n.RED_INTEGER&&(K===n.UNSIGNED_BYTE&&(ne=n.R8UI),K===n.UNSIGNED_SHORT&&(ne=n.R16UI),K===n.UNSIGNED_INT&&(ne=n.R32UI),K===n.BYTE&&(ne=n.R8I),K===n.SHORT&&(ne=n.R16I),K===n.INT&&(ne=n.R32I)),C===n.RG&&(K===n.FLOAT&&(ne=n.RG32F),K===n.HALF_FLOAT&&(ne=n.RG16F),K===n.UNSIGNED_BYTE&&(ne=n.RG8)),C===n.RG_INTEGER&&(K===n.UNSIGNED_BYTE&&(ne=n.RG8UI),K===n.UNSIGNED_SHORT&&(ne=n.RG16UI),K===n.UNSIGNED_INT&&(ne=n.RG32UI),K===n.BYTE&&(ne=n.RG8I),K===n.SHORT&&(ne=n.RG16I),K===n.INT&&(ne=n.RG32I)),C===n.RGB&&K===n.UNSIGNED_INT_5_9_9_9_REV&&(ne=n.RGB9_E5),C===n.RGBA){let Ee=se?El:nt.getTransfer(ie);K===n.FLOAT&&(ne=n.RGBA32F),K===n.HALF_FLOAT&&(ne=n.RGBA16F),K===n.UNSIGNED_BYTE&&(ne=Ee===ot?n.SRGB8_ALPHA8:n.RGBA8),K===n.UNSIGNED_SHORT_4_4_4_4&&(ne=n.RGBA4),K===n.UNSIGNED_SHORT_5_5_5_1&&(ne=n.RGB5_A1)}return(ne===n.R16F||ne===n.R32F||ne===n.RG16F||ne===n.RG32F||ne===n.RGBA16F||ne===n.RGBA32F)&&e.get("EXT_color_buffer_float"),ne}function _(D,C){let K;return D?C===null||C===ks||C===kr?K=n.DEPTH24_STENCIL8:C===di?K=n.DEPTH32F_STENCIL8:C===To&&(K=n.DEPTH24_STENCIL8,console.warn("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):C===null||C===ks||C===kr?K=n.DEPTH_COMPONENT24:C===di?K=n.DEPTH_COMPONENT32F:C===To&&(K=n.DEPTH_COMPONENT16),K}function b(D,C){return g(D)===!0||D.isFramebufferTexture&&D.minFilter!==ln&&D.minFilter!==vn?Math.log2(Math.max(C.width,C.height))+1:D.mipmaps!==void 0&&D.mipmaps.length>0?D.mipmaps.length:D.isCompressedTexture&&Array.isArray(D.image)?C.mipmaps.length:1}function A(D){let C=D.target;C.removeEventListener("dispose",A),E(C),C.isVideoTexture&&u.delete(C)}function T(D){let C=D.target;C.removeEventListener("dispose",T),M(C)}function E(D){let C=i.get(D);if(C.__webglInit===void 0)return;let K=D.source,ie=p.get(K);if(ie){let se=ie[C.__cacheKey];se.usedTimes--,se.usedTimes===0&&w(D),Object.keys(ie).length===0&&p.delete(K)}i.remove(D)}function w(D){let C=i.get(D);n.deleteTexture(C.__webglTexture);let K=D.source,ie=p.get(K);delete ie[C.__cacheKey],o.memory.textures--}function M(D){let C=i.get(D);if(D.depthTexture&&D.depthTexture.dispose(),D.isWebGLCubeRenderTarget)for(let ie=0;ie<6;ie++){if(Array.isArray(C.__webglFramebuffer[ie]))for(let se=0;se<C.__webglFramebuffer[ie].length;se++)n.deleteFramebuffer(C.__webglFramebuffer[ie][se]);else n.deleteFramebuffer(C.__webglFramebuffer[ie]);C.__webglDepthbuffer&&n.deleteRenderbuffer(C.__webglDepthbuffer[ie])}else{if(Array.isArray(C.__webglFramebuffer))for(let ie=0;ie<C.__webglFramebuffer.length;ie++)n.deleteFramebuffer(C.__webglFramebuffer[ie]);else n.deleteFramebuffer(C.__webglFramebuffer);if(C.__webglDepthbuffer&&n.deleteRenderbuffer(C.__webglDepthbuffer),C.__webglMultisampledFramebuffer&&n.deleteFramebuffer(C.__webglMultisampledFramebuffer),C.__webglColorRenderbuffer)for(let ie=0;ie<C.__webglColorRenderbuffer.length;ie++)C.__webglColorRenderbuffer[ie]&&n.deleteRenderbuffer(C.__webglColorRenderbuffer[ie]);C.__webglDepthRenderbuffer&&n.deleteRenderbuffer(C.__webglDepthRenderbuffer)}let K=D.textures;for(let ie=0,se=K.length;ie<se;ie++){let ne=i.get(K[ie]);ne.__webglTexture&&(n.deleteTexture(ne.__webglTexture),o.memory.textures--),i.remove(K[ie])}i.remove(D)}let S=0;function k(){S=0}function N(){let D=S;return D>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+D+" texture units while this GPU supports only "+s.maxTextures),S+=1,D}function O(D){let C=[];return C.push(D.wrapS),C.push(D.wrapT),C.push(D.wrapR||0),C.push(D.magFilter),C.push(D.minFilter),C.push(D.anisotropy),C.push(D.internalFormat),C.push(D.format),C.push(D.type),C.push(D.generateMipmaps),C.push(D.premultiplyAlpha),C.push(D.flipY),C.push(D.unpackAlignment),C.push(D.colorSpace),C.join()}function $(D,C){let K=i.get(D);if(D.isVideoTexture&&yt(D),D.isRenderTargetTexture===!1&&D.version>0&&K.__version!==D.version){let ie=D.image;if(ie===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(ie.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{he(K,D,C);return}}t.bindTexture(n.TEXTURE_2D,K.__webglTexture,n.TEXTURE0+C)}function P(D,C){let K=i.get(D);if(D.version>0&&K.__version!==D.version){he(K,D,C);return}t.bindTexture(n.TEXTURE_2D_ARRAY,K.__webglTexture,n.TEXTURE0+C)}function F(D,C){let K=i.get(D);if(D.version>0&&K.__version!==D.version){he(K,D,C);return}t.bindTexture(n.TEXTURE_3D,K.__webglTexture,n.TEXTURE0+C)}function W(D,C){let K=i.get(D);if(D.version>0&&K.__version!==D.version){q(K,D,C);return}t.bindTexture(n.TEXTURE_CUBE_MAP,K.__webglTexture,n.TEXTURE0+C)}let I={[Bu]:n.REPEAT,[Ts]:n.CLAMP_TO_EDGE,[zu]:n.MIRRORED_REPEAT},J={[ln]:n.NEAREST,[B_]:n.NEAREST_MIPMAP_NEAREST,[Ha]:n.NEAREST_MIPMAP_LINEAR,[vn]:n.LINEAR,[ru]:n.LINEAR_MIPMAP_NEAREST,[Cs]:n.LINEAR_MIPMAP_LINEAR},j={[q_]:n.NEVER,[j_]:n.ALWAYS,[W_]:n.LESS,[lv]:n.LEQUAL,[G_]:n.EQUAL,[K_]:n.GEQUAL,[X_]:n.GREATER,[Y_]:n.NOTEQUAL};function Z(D,C){if(C.type===di&&e.has("OES_texture_float_linear")===!1&&(C.magFilter===vn||C.magFilter===ru||C.magFilter===Ha||C.magFilter===Cs||C.minFilter===vn||C.minFilter===ru||C.minFilter===Ha||C.minFilter===Cs)&&console.warn("THREE.WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),n.texParameteri(D,n.TEXTURE_WRAP_S,I[C.wrapS]),n.texParameteri(D,n.TEXTURE_WRAP_T,I[C.wrapT]),(D===n.TEXTURE_3D||D===n.TEXTURE_2D_ARRAY)&&n.texParameteri(D,n.TEXTURE_WRAP_R,I[C.wrapR]),n.texParameteri(D,n.TEXTURE_MAG_FILTER,J[C.magFilter]),n.texParameteri(D,n.TEXTURE_MIN_FILTER,J[C.minFilter]),C.compareFunction&&(n.texParameteri(D,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(D,n.TEXTURE_COMPARE_FUNC,j[C.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(C.magFilter===ln||C.minFilter!==Ha&&C.minFilter!==Cs||C.type===di&&e.has("OES_texture_float_linear")===!1)return;if(C.anisotropy>1||i.get(C).__currentAnisotropy){let K=e.get("EXT_texture_filter_anisotropic");n.texParameterf(D,K.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(C.anisotropy,s.getMaxAnisotropy())),i.get(C).__currentAnisotropy=C.anisotropy}}}function Y(D,C){let K=!1;D.__webglInit===void 0&&(D.__webglInit=!0,C.addEventListener("dispose",A));let ie=C.source,se=p.get(ie);se===void 0&&(se={},p.set(ie,se));let ne=O(C);if(ne!==D.__cacheKey){se[ne]===void 0&&(se[ne]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,K=!0),se[ne].usedTimes++;let Ee=se[D.__cacheKey];Ee!==void 0&&(se[D.__cacheKey].usedTimes--,Ee.usedTimes===0&&w(C)),D.__cacheKey=ne,D.__webglTexture=se[ne].texture}return K}function he(D,C,K){let ie=n.TEXTURE_2D;(C.isDataArrayTexture||C.isCompressedArrayTexture)&&(ie=n.TEXTURE_2D_ARRAY),C.isData3DTexture&&(ie=n.TEXTURE_3D);let se=Y(D,C),ne=C.source;t.bindTexture(ie,D.__webglTexture,n.TEXTURE0+K);let Ee=i.get(ne);if(ne.version!==Ee.__version||se===!0){t.activeTexture(n.TEXTURE0+K);let pe=nt.getPrimaries(nt.workingColorSpace),ve=C.colorSpace===Ii?null:nt.getPrimaries(C.colorSpace),Fe=C.colorSpace===Ii||pe===ve?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,C.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,C.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,C.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Fe);let oe=y(C.image,!1,s.maxTextureSize);oe=De(C,oe);let me=r.convert(C.format,C.colorSpace),We=r.convert(C.type),ke=x(C.internalFormat,me,We,C.colorSpace,C.isVideoTexture);Z(ie,C);let xe,Ne=C.mipmaps,He=C.isVideoTexture!==!0,ct=Ee.__version===void 0||se===!0,B=ne.dataReady,ae=b(C,oe);if(C.isDepthTexture)ke=_(C.format===Lr,C.type),ct&&(He?t.texStorage2D(n.TEXTURE_2D,1,ke,oe.width,oe.height):t.texImage2D(n.TEXTURE_2D,0,ke,oe.width,oe.height,0,me,We,null));else if(C.isDataTexture)if(Ne.length>0){He&&ct&&t.texStorage2D(n.TEXTURE_2D,ae,ke,Ne[0].width,Ne[0].height);for(let Q=0,ee=Ne.length;Q<ee;Q++)xe=Ne[Q],He?B&&t.texSubImage2D(n.TEXTURE_2D,Q,0,0,xe.width,xe.height,me,We,xe.data):t.texImage2D(n.TEXTURE_2D,Q,ke,xe.width,xe.height,0,me,We,xe.data);C.generateMipmaps=!1}else He?(ct&&t.texStorage2D(n.TEXTURE_2D,ae,ke,oe.width,oe.height),B&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,oe.width,oe.height,me,We,oe.data)):t.texImage2D(n.TEXTURE_2D,0,ke,oe.width,oe.height,0,me,We,oe.data);else if(C.isCompressedTexture)if(C.isCompressedArrayTexture){He&&ct&&t.texStorage3D(n.TEXTURE_2D_ARRAY,ae,ke,Ne[0].width,Ne[0].height,oe.depth);for(let Q=0,ee=Ne.length;Q<ee;Q++)if(xe=Ne[Q],C.format!==yn)if(me!==null)if(He){if(B)if(C.layerUpdates.size>0){let de=Ug(xe.width,xe.height,C.format,C.type);for(let Te of C.layerUpdates){let Xe=xe.data.subarray(Te*de/xe.data.BYTES_PER_ELEMENT,(Te+1)*de/xe.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,Q,0,0,Te,xe.width,xe.height,1,me,Xe,0,0)}C.clearLayerUpdates()}else t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,Q,0,0,0,xe.width,xe.height,oe.depth,me,xe.data,0,0)}else t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,Q,ke,xe.width,xe.height,oe.depth,0,xe.data,0,0);else console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else He?B&&t.texSubImage3D(n.TEXTURE_2D_ARRAY,Q,0,0,0,xe.width,xe.height,oe.depth,me,We,xe.data):t.texImage3D(n.TEXTURE_2D_ARRAY,Q,ke,xe.width,xe.height,oe.depth,0,me,We,xe.data)}else{He&&ct&&t.texStorage2D(n.TEXTURE_2D,ae,ke,Ne[0].width,Ne[0].height);for(let Q=0,ee=Ne.length;Q<ee;Q++)xe=Ne[Q],C.format!==yn?me!==null?He?B&&t.compressedTexSubImage2D(n.TEXTURE_2D,Q,0,0,xe.width,xe.height,me,xe.data):t.compressedTexImage2D(n.TEXTURE_2D,Q,ke,xe.width,xe.height,0,xe.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):He?B&&t.texSubImage2D(n.TEXTURE_2D,Q,0,0,xe.width,xe.height,me,We,xe.data):t.texImage2D(n.TEXTURE_2D,Q,ke,xe.width,xe.height,0,me,We,xe.data)}else if(C.isDataArrayTexture)if(He){if(ct&&t.texStorage3D(n.TEXTURE_2D_ARRAY,ae,ke,oe.width,oe.height,oe.depth),B)if(C.layerUpdates.size>0){let Q=Ug(oe.width,oe.height,C.format,C.type);for(let ee of C.layerUpdates){let de=oe.data.subarray(ee*Q/oe.data.BYTES_PER_ELEMENT,(ee+1)*Q/oe.data.BYTES_PER_ELEMENT);t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,ee,oe.width,oe.height,1,me,We,de)}C.clearLayerUpdates()}else t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,oe.width,oe.height,oe.depth,me,We,oe.data)}else t.texImage3D(n.TEXTURE_2D_ARRAY,0,ke,oe.width,oe.height,oe.depth,0,me,We,oe.data);else if(C.isData3DTexture)He?(ct&&t.texStorage3D(n.TEXTURE_3D,ae,ke,oe.width,oe.height,oe.depth),B&&t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,oe.width,oe.height,oe.depth,me,We,oe.data)):t.texImage3D(n.TEXTURE_3D,0,ke,oe.width,oe.height,oe.depth,0,me,We,oe.data);else if(C.isFramebufferTexture){if(ct)if(He)t.texStorage2D(n.TEXTURE_2D,ae,ke,oe.width,oe.height);else{let Q=oe.width,ee=oe.height;for(let de=0;de<ae;de++)t.texImage2D(n.TEXTURE_2D,de,ke,Q,ee,0,me,We,null),Q>>=1,ee>>=1}}else if(Ne.length>0){if(He&&ct){let Q=$e(Ne[0]);t.texStorage2D(n.TEXTURE_2D,ae,ke,Q.width,Q.height)}for(let Q=0,ee=Ne.length;Q<ee;Q++)xe=Ne[Q],He?B&&t.texSubImage2D(n.TEXTURE_2D,Q,0,0,me,We,xe):t.texImage2D(n.TEXTURE_2D,Q,ke,me,We,xe);C.generateMipmaps=!1}else if(He){if(ct){let Q=$e(oe);t.texStorage2D(n.TEXTURE_2D,ae,ke,Q.width,Q.height)}B&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,me,We,oe)}else t.texImage2D(n.TEXTURE_2D,0,ke,me,We,oe);g(C)&&v(ie),Ee.__version=ne.version,C.onUpdate&&C.onUpdate(C)}D.__version=C.version}function q(D,C,K){if(C.image.length!==6)return;let ie=Y(D,C),se=C.source;t.bindTexture(n.TEXTURE_CUBE_MAP,D.__webglTexture,n.TEXTURE0+K);let ne=i.get(se);if(se.version!==ne.__version||ie===!0){t.activeTexture(n.TEXTURE0+K);let Ee=nt.getPrimaries(nt.workingColorSpace),pe=C.colorSpace===Ii?null:nt.getPrimaries(C.colorSpace),ve=C.colorSpace===Ii||Ee===pe?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,C.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,C.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,C.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,ve);let Fe=C.isCompressedTexture||C.image[0].isCompressedTexture,oe=C.image[0]&&C.image[0].isDataTexture,me=[];for(let ee=0;ee<6;ee++)!Fe&&!oe?me[ee]=y(C.image[ee],!0,s.maxCubemapSize):me[ee]=oe?C.image[ee].image:C.image[ee],me[ee]=De(C,me[ee]);let We=me[0],ke=r.convert(C.format,C.colorSpace),xe=r.convert(C.type),Ne=x(C.internalFormat,ke,xe,C.colorSpace),He=C.isVideoTexture!==!0,ct=ne.__version===void 0||ie===!0,B=se.dataReady,ae=b(C,We);Z(n.TEXTURE_CUBE_MAP,C);let Q;if(Fe){He&&ct&&t.texStorage2D(n.TEXTURE_CUBE_MAP,ae,Ne,We.width,We.height);for(let ee=0;ee<6;ee++){Q=me[ee].mipmaps;for(let de=0;de<Q.length;de++){let Te=Q[de];C.format!==yn?ke!==null?He?B&&t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,de,0,0,Te.width,Te.height,ke,Te.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,de,Ne,Te.width,Te.height,0,Te.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):He?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,de,0,0,Te.width,Te.height,ke,xe,Te.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,de,Ne,Te.width,Te.height,0,ke,xe,Te.data)}}}else{if(Q=C.mipmaps,He&&ct){Q.length>0&&ae++;let ee=$e(me[0]);t.texStorage2D(n.TEXTURE_CUBE_MAP,ae,Ne,ee.width,ee.height)}for(let ee=0;ee<6;ee++)if(oe){He?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,0,0,0,me[ee].width,me[ee].height,ke,xe,me[ee].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,0,Ne,me[ee].width,me[ee].height,0,ke,xe,me[ee].data);for(let de=0;de<Q.length;de++){let Xe=Q[de].image[ee].image;He?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,de+1,0,0,Xe.width,Xe.height,ke,xe,Xe.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,de+1,Ne,Xe.width,Xe.height,0,ke,xe,Xe.data)}}else{He?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,0,0,0,ke,xe,me[ee]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,0,Ne,ke,xe,me[ee]);for(let de=0;de<Q.length;de++){let Te=Q[de];He?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,de+1,0,0,ke,xe,Te.image[ee]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+ee,de+1,Ne,ke,xe,Te.image[ee])}}}g(C)&&v(n.TEXTURE_CUBE_MAP),ne.__version=se.version,C.onUpdate&&C.onUpdate(C)}D.__version=C.version}function te(D,C,K,ie,se,ne){let Ee=r.convert(K.format,K.colorSpace),pe=r.convert(K.type),ve=x(K.internalFormat,Ee,pe,K.colorSpace);if(!i.get(C).__hasExternalTextures){let oe=Math.max(1,C.width>>ne),me=Math.max(1,C.height>>ne);se===n.TEXTURE_3D||se===n.TEXTURE_2D_ARRAY?t.texImage3D(se,ne,ve,oe,me,C.depth,0,Ee,pe,null):t.texImage2D(se,ne,ve,oe,me,0,Ee,pe,null)}t.bindFramebuffer(n.FRAMEBUFFER,D),Se(C)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ie,se,i.get(K).__webglTexture,0,st(C)):(se===n.TEXTURE_2D||se>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&se<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,ie,se,i.get(K).__webglTexture,ne),t.bindFramebuffer(n.FRAMEBUFFER,null)}function le(D,C,K){if(n.bindRenderbuffer(n.RENDERBUFFER,D),C.depthBuffer){let ie=C.depthTexture,se=ie&&ie.isDepthTexture?ie.type:null,ne=_(C.stencilBuffer,se),Ee=C.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,pe=st(C);Se(C)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,pe,ne,C.width,C.height):K?n.renderbufferStorageMultisample(n.RENDERBUFFER,pe,ne,C.width,C.height):n.renderbufferStorage(n.RENDERBUFFER,ne,C.width,C.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,Ee,n.RENDERBUFFER,D)}else{let ie=C.textures;for(let se=0;se<ie.length;se++){let ne=ie[se],Ee=r.convert(ne.format,ne.colorSpace),pe=r.convert(ne.type),ve=x(ne.internalFormat,Ee,pe,ne.colorSpace),Fe=st(C);K&&Se(C)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,Fe,ve,C.width,C.height):Se(C)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,Fe,ve,C.width,C.height):n.renderbufferStorage(n.RENDERBUFFER,ve,C.width,C.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function re(D,C){if(C&&C.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,D),!(C.depthTexture&&C.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(C.depthTexture).__webglTexture||C.depthTexture.image.width!==C.width||C.depthTexture.image.height!==C.height)&&(C.depthTexture.image.width=C.width,C.depthTexture.image.height=C.height,C.depthTexture.needsUpdate=!0),$(C.depthTexture,0);let ie=i.get(C.depthTexture).__webglTexture,se=st(C);if(C.depthTexture.format===Er)Se(C)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ie,0,se):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,ie,0);else if(C.depthTexture.format===Lr)Se(C)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ie,0,se):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,ie,0);else throw new Error("Unknown depthTexture format")}function ye(D){let C=i.get(D),K=D.isWebGLCubeRenderTarget===!0;if(D.depthTexture&&!C.__autoAllocateDepthBuffer){if(K)throw new Error("target.depthTexture not supported in Cube render targets");re(C.__webglFramebuffer,D)}else if(K){C.__webglDepthbuffer=[];for(let ie=0;ie<6;ie++)t.bindFramebuffer(n.FRAMEBUFFER,C.__webglFramebuffer[ie]),C.__webglDepthbuffer[ie]=n.createRenderbuffer(),le(C.__webglDepthbuffer[ie],D,!1)}else t.bindFramebuffer(n.FRAMEBUFFER,C.__webglFramebuffer),C.__webglDepthbuffer=n.createRenderbuffer(),le(C.__webglDepthbuffer,D,!1);t.bindFramebuffer(n.FRAMEBUFFER,null)}function ge(D,C,K){let ie=i.get(D);C!==void 0&&te(ie.__webglFramebuffer,D,D.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),K!==void 0&&ye(D)}function Ue(D){let C=D.texture,K=i.get(D),ie=i.get(C);D.addEventListener("dispose",T);let se=D.textures,ne=D.isWebGLCubeRenderTarget===!0,Ee=se.length>1;if(Ee||(ie.__webglTexture===void 0&&(ie.__webglTexture=n.createTexture()),ie.__version=C.version,o.memory.textures++),ne){K.__webglFramebuffer=[];for(let pe=0;pe<6;pe++)if(C.mipmaps&&C.mipmaps.length>0){K.__webglFramebuffer[pe]=[];for(let ve=0;ve<C.mipmaps.length;ve++)K.__webglFramebuffer[pe][ve]=n.createFramebuffer()}else K.__webglFramebuffer[pe]=n.createFramebuffer()}else{if(C.mipmaps&&C.mipmaps.length>0){K.__webglFramebuffer=[];for(let pe=0;pe<C.mipmaps.length;pe++)K.__webglFramebuffer[pe]=n.createFramebuffer()}else K.__webglFramebuffer=n.createFramebuffer();if(Ee)for(let pe=0,ve=se.length;pe<ve;pe++){let Fe=i.get(se[pe]);Fe.__webglTexture===void 0&&(Fe.__webglTexture=n.createTexture(),o.memory.textures++)}if(D.samples>0&&Se(D)===!1){K.__webglMultisampledFramebuffer=n.createFramebuffer(),K.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,K.__webglMultisampledFramebuffer);for(let pe=0;pe<se.length;pe++){let ve=se[pe];K.__webglColorRenderbuffer[pe]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,K.__webglColorRenderbuffer[pe]);let Fe=r.convert(ve.format,ve.colorSpace),oe=r.convert(ve.type),me=x(ve.internalFormat,Fe,oe,ve.colorSpace,D.isXRRenderTarget===!0),We=st(D);n.renderbufferStorageMultisample(n.RENDERBUFFER,We,me,D.width,D.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+pe,n.RENDERBUFFER,K.__webglColorRenderbuffer[pe])}n.bindRenderbuffer(n.RENDERBUFFER,null),D.depthBuffer&&(K.__webglDepthRenderbuffer=n.createRenderbuffer(),le(K.__webglDepthRenderbuffer,D,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(ne){t.bindTexture(n.TEXTURE_CUBE_MAP,ie.__webglTexture),Z(n.TEXTURE_CUBE_MAP,C);for(let pe=0;pe<6;pe++)if(C.mipmaps&&C.mipmaps.length>0)for(let ve=0;ve<C.mipmaps.length;ve++)te(K.__webglFramebuffer[pe][ve],D,C,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+pe,ve);else te(K.__webglFramebuffer[pe],D,C,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+pe,0);g(C)&&v(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(Ee){for(let pe=0,ve=se.length;pe<ve;pe++){let Fe=se[pe],oe=i.get(Fe);t.bindTexture(n.TEXTURE_2D,oe.__webglTexture),Z(n.TEXTURE_2D,Fe),te(K.__webglFramebuffer,D,Fe,n.COLOR_ATTACHMENT0+pe,n.TEXTURE_2D,0),g(Fe)&&v(n.TEXTURE_2D)}t.unbindTexture()}else{let pe=n.TEXTURE_2D;if((D.isWebGL3DRenderTarget||D.isWebGLArrayRenderTarget)&&(pe=D.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(pe,ie.__webglTexture),Z(pe,C),C.mipmaps&&C.mipmaps.length>0)for(let ve=0;ve<C.mipmaps.length;ve++)te(K.__webglFramebuffer[ve],D,C,n.COLOR_ATTACHMENT0,pe,ve);else te(K.__webglFramebuffer,D,C,n.COLOR_ATTACHMENT0,pe,0);g(C)&&v(pe),t.unbindTexture()}D.depthBuffer&&ye(D)}function ht(D){let C=D.textures;for(let K=0,ie=C.length;K<ie;K++){let se=C[K];if(g(se)){let ne=D.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,Ee=i.get(se).__webglTexture;t.bindTexture(ne,Ee),v(ne),t.unbindTexture()}}}let U=[],vt=[];function tt(D){if(D.samples>0){if(Se(D)===!1){let C=D.textures,K=D.width,ie=D.height,se=n.COLOR_BUFFER_BIT,ne=D.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Ee=i.get(D),pe=C.length>1;if(pe)for(let ve=0;ve<C.length;ve++)t.bindFramebuffer(n.FRAMEBUFFER,Ee.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ve,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Ee.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ve,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Ee.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Ee.__webglFramebuffer);for(let ve=0;ve<C.length;ve++){if(D.resolveDepthBuffer&&(D.depthBuffer&&(se|=n.DEPTH_BUFFER_BIT),D.stencilBuffer&&D.resolveStencilBuffer&&(se|=n.STENCIL_BUFFER_BIT)),pe){n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Ee.__webglColorRenderbuffer[ve]);let Fe=i.get(C[ve]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,Fe,0)}n.blitFramebuffer(0,0,K,ie,0,0,K,ie,se,n.NEAREST),d===!0&&(U.length=0,vt.length=0,U.push(n.COLOR_ATTACHMENT0+ve),D.depthBuffer&&D.resolveDepthBuffer===!1&&(U.push(ne),vt.push(ne),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,vt)),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,U))}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),pe)for(let ve=0;ve<C.length;ve++){t.bindFramebuffer(n.FRAMEBUFFER,Ee.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ve,n.RENDERBUFFER,Ee.__webglColorRenderbuffer[ve]);let Fe=i.get(C[ve]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Ee.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ve,n.TEXTURE_2D,Fe,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Ee.__webglMultisampledFramebuffer)}else if(D.depthBuffer&&D.resolveDepthBuffer===!1&&d){let C=D.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[C])}}}function st(D){return Math.min(s.maxSamples,D.samples)}function Se(D){let C=i.get(D);return D.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&C.__useRenderToTexture!==!1}function yt(D){let C=o.render.frame;u.get(D)!==C&&(u.set(D,C),D.update())}function De(D,C){let K=D.colorSpace,ie=D.format,se=D.type;return D.isCompressedTexture===!0||D.isVideoTexture===!0||K!==Bi&&K!==Ii&&(nt.getTransfer(K)===ot?(ie!==yn||se!==hi)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",K)),C}function $e(D){return typeof HTMLImageElement<"u"&&D instanceof HTMLImageElement?(c.width=D.naturalWidth||D.width,c.height=D.naturalHeight||D.height):typeof VideoFrame<"u"&&D instanceof VideoFrame?(c.width=D.displayWidth,c.height=D.displayHeight):(c.width=D.width,c.height=D.height),c}this.allocateTextureUnit=N,this.resetTextureUnits=k,this.setTexture2D=$,this.setTexture2DArray=P,this.setTexture3D=F,this.setTextureCube=W,this.rebindTextures=ge,this.setupRenderTarget=Ue,this.updateRenderTargetMipmap=ht,this.updateMultisampleRenderTarget=tt,this.setupDepthRenderbuffer=ye,this.setupFrameBufferTexture=te,this.useMultisampledRTT=Se}function F1(n,e){function t(i,s=Ii){let r,o=nt.getTransfer(s);if(i===hi)return n.UNSIGNED_BYTE;if(i===Zh)return n.UNSIGNED_SHORT_4_4_4_4;if(i===Qh)return n.UNSIGNED_SHORT_5_5_5_1;if(i===Qg)return n.UNSIGNED_INT_5_9_9_9_REV;if(i===Jg)return n.BYTE;if(i===Zg)return n.SHORT;if(i===To)return n.UNSIGNED_SHORT;if(i===Jh)return n.INT;if(i===ks)return n.UNSIGNED_INT;if(i===di)return n.FLOAT;if(i===Uo)return n.HALF_FLOAT;if(i===ev)return n.ALPHA;if(i===tv)return n.RGB;if(i===yn)return n.RGBA;if(i===nv)return n.LUMINANCE;if(i===iv)return n.LUMINANCE_ALPHA;if(i===Er)return n.DEPTH_COMPONENT;if(i===Lr)return n.DEPTH_STENCIL;if(i===sv)return n.RED;if(i===ep)return n.RED_INTEGER;if(i===rv)return n.RG;if(i===tp)return n.RG_INTEGER;if(i===np)return n.RGBA_INTEGER;if(i===yl||i===xl||i===_l||i===wl)if(o===ot)if(r=e.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(i===yl)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(i===xl)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(i===_l)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(i===wl)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=e.get("WEBGL_compressed_texture_s3tc"),r!==null){if(i===yl)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(i===xl)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(i===_l)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(i===wl)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(i===Hu||i===Vu||i===qu||i===Wu)if(r=e.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(i===Hu)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(i===Vu)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(i===qu)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(i===Wu)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(i===Gu||i===Xu||i===Yu)if(r=e.get("WEBGL_compressed_texture_etc"),r!==null){if(i===Gu||i===Xu)return o===ot?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(i===Yu)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(i===Ku||i===ju||i===Ju||i===Zu||i===Qu||i===eh||i===th||i===nh||i===ih||i===sh||i===rh||i===oh||i===ah||i===lh)if(r=e.get("WEBGL_compressed_texture_astc"),r!==null){if(i===Ku)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(i===ju)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(i===Ju)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(i===Zu)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(i===Qu)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(i===eh)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(i===th)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(i===nh)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(i===ih)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(i===sh)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(i===rh)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(i===oh)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(i===ah)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(i===lh)return o===ot?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(i===bl||i===ch||i===dh)if(r=e.get("EXT_texture_compression_bptc"),r!==null){if(i===bl)return o===ot?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(i===ch)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(i===dh)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(i===ov||i===uh||i===hh||i===ph)if(r=e.get("EXT_texture_compression_rgtc"),r!==null){if(i===bl)return r.COMPRESSED_RED_RGTC1_EXT;if(i===uh)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(i===hh)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(i===ph)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return i===kr?n.UNSIGNED_INT_24_8:n[i]!==void 0?n[i]:null}return{convert:t}}var kh=class extends Ht{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e}},Sr=class extends Rt{constructor(){super(),this.isGroup=!0,this.type="Group"}},B1={type:"move"},Ao=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Sr,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Sr,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new H,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new H),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Sr,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new H,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new H),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,r=null,o=null,a=this._targetRay,d=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let y of e.hand.values()){let g=t.getJointPose(y,i),v=this._getHandJoint(c,y);g!==null&&(v.matrix.fromArray(g.transform.matrix),v.matrix.decompose(v.position,v.rotation,v.scale),v.matrixWorldNeedsUpdate=!0,v.jointRadius=g.radius),v.visible=g!==null}let u=c.joints["index-finger-tip"],m=c.joints["thumb-tip"],p=u.position.distanceTo(m.position),h=.02,f=.005;c.inputState.pinching&&p>h+f?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&p<=h-f&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else d!==null&&e.gripSpace&&(r=t.getPose(e.gripSpace,i),r!==null&&(d.matrix.fromArray(r.transform.matrix),d.matrix.decompose(d.position,d.rotation,d.scale),d.matrixWorldNeedsUpdate=!0,r.linearVelocity?(d.hasLinearVelocity=!0,d.linearVelocity.copy(r.linearVelocity)):d.hasLinearVelocity=!1,r.angularVelocity?(d.hasAngularVelocity=!0,d.angularVelocity.copy(r.angularVelocity)):d.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(B1)))}return a!==null&&(a.visible=s!==null),d!==null&&(d.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new Sr;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},z1=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,H1=`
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

}`,Lh=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t,i){if(this.texture===null){let s=new Qt,r=e.properties.get(s);r.__webglTexture=t.texture,(t.depthNear!=i.depthNear||t.depthFar!=i.depthFar)&&(this.depthNear=t.depthNear,this.depthFar=t.depthFar),this.texture=s}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,i=new Bn({vertexShader:z1,fragmentShader:H1,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new it(new $l(20,20),i)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},Ph=class extends $i{constructor(e,t){super();let i=this,s=null,r=1,o=null,a="local-floor",d=1,c=null,u=null,m=null,p=null,h=null,f=null,y=new Lh,g=t.getContextAttributes(),v=null,x=null,_=[],b=[],A=new Pe,T=null,E=new Ht;E.layers.enable(1),E.viewport=new Mt;let w=new Ht;w.layers.enable(2),w.viewport=new Mt;let M=[E,w],S=new kh;S.layers.enable(1),S.layers.enable(2);let k=null,N=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(q){let te=_[q];return te===void 0&&(te=new Ao,_[q]=te),te.getTargetRaySpace()},this.getControllerGrip=function(q){let te=_[q];return te===void 0&&(te=new Ao,_[q]=te),te.getGripSpace()},this.getHand=function(q){let te=_[q];return te===void 0&&(te=new Ao,_[q]=te),te.getHandSpace()};function O(q){let te=b.indexOf(q.inputSource);if(te===-1)return;let le=_[te];le!==void 0&&(le.update(q.inputSource,q.frame,c||o),le.dispatchEvent({type:q.type,data:q.inputSource}))}function $(){s.removeEventListener("select",O),s.removeEventListener("selectstart",O),s.removeEventListener("selectend",O),s.removeEventListener("squeeze",O),s.removeEventListener("squeezestart",O),s.removeEventListener("squeezeend",O),s.removeEventListener("end",$),s.removeEventListener("inputsourceschange",P);for(let q=0;q<_.length;q++){let te=b[q];te!==null&&(b[q]=null,_[q].disconnect(te))}k=null,N=null,y.reset(),e.setRenderTarget(v),h=null,p=null,m=null,s=null,x=null,he.stop(),i.isPresenting=!1,e.setPixelRatio(T),e.setSize(A.width,A.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(q){r=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(q){a=q,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(q){c=q},this.getBaseLayer=function(){return p!==null?p:h},this.getBinding=function(){return m},this.getFrame=function(){return f},this.getSession=function(){return s},this.setSession=async function(q){if(s=q,s!==null){if(v=e.getRenderTarget(),s.addEventListener("select",O),s.addEventListener("selectstart",O),s.addEventListener("selectend",O),s.addEventListener("squeeze",O),s.addEventListener("squeezestart",O),s.addEventListener("squeezeend",O),s.addEventListener("end",$),s.addEventListener("inputsourceschange",P),g.xrCompatible!==!0&&await t.makeXRCompatible(),T=e.getPixelRatio(),e.getSize(A),s.renderState.layers===void 0){let te={antialias:g.antialias,alpha:!0,depth:g.depth,stencil:g.stencil,framebufferScaleFactor:r};h=new XRWebGLLayer(s,t,te),s.updateRenderState({baseLayer:h}),e.setPixelRatio(1),e.setSize(h.framebufferWidth,h.framebufferHeight,!1),x=new pi(h.framebufferWidth,h.framebufferHeight,{format:yn,type:hi,colorSpace:e.outputColorSpace,stencilBuffer:g.stencil})}else{let te=null,le=null,re=null;g.depth&&(re=g.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,te=g.stencil?Lr:Er,le=g.stencil?kr:ks);let ye={colorFormat:t.RGBA8,depthFormat:re,scaleFactor:r};m=new XRWebGLBinding(s,t),p=m.createProjectionLayer(ye),s.updateRenderState({layers:[p]}),e.setPixelRatio(1),e.setSize(p.textureWidth,p.textureHeight,!1),x=new pi(p.textureWidth,p.textureHeight,{format:yn,type:hi,depthTexture:new zl(p.textureWidth,p.textureHeight,le,void 0,void 0,void 0,void 0,void 0,void 0,te),stencilBuffer:g.stencil,colorSpace:e.outputColorSpace,samples:g.antialias?4:0,resolveDepthBuffer:p.ignoreDepthValues===!1})}x.isXRRenderTarget=!0,this.setFoveation(d),c=null,o=await s.requestReferenceSpace(a),he.setContext(s),he.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return y.getDepthTexture()};function P(q){for(let te=0;te<q.removed.length;te++){let le=q.removed[te],re=b.indexOf(le);re>=0&&(b[re]=null,_[re].disconnect(le))}for(let te=0;te<q.added.length;te++){let le=q.added[te],re=b.indexOf(le);if(re===-1){for(let ge=0;ge<_.length;ge++)if(ge>=b.length){b.push(le),re=ge;break}else if(b[ge]===null){b[ge]=le,re=ge;break}if(re===-1)break}let ye=_[re];ye&&ye.connect(le)}}let F=new H,W=new H;function I(q,te,le){F.setFromMatrixPosition(te.matrixWorld),W.setFromMatrixPosition(le.matrixWorld);let re=F.distanceTo(W),ye=te.projectionMatrix.elements,ge=le.projectionMatrix.elements,Ue=ye[14]/(ye[10]-1),ht=ye[14]/(ye[10]+1),U=(ye[9]+1)/ye[5],vt=(ye[9]-1)/ye[5],tt=(ye[8]-1)/ye[0],st=(ge[8]+1)/ge[0],Se=Ue*tt,yt=Ue*st,De=re/(-tt+st),$e=De*-tt;te.matrixWorld.decompose(q.position,q.quaternion,q.scale),q.translateX($e),q.translateZ(De),q.matrixWorld.compose(q.position,q.quaternion,q.scale),q.matrixWorldInverse.copy(q.matrixWorld).invert();let D=Ue+De,C=ht+De,K=Se-$e,ie=yt+(re-$e),se=U*ht/C*D,ne=vt*ht/C*D;q.projectionMatrix.makePerspective(K,ie,se,ne,D,C),q.projectionMatrixInverse.copy(q.projectionMatrix).invert()}function J(q,te){te===null?q.matrixWorld.copy(q.matrix):q.matrixWorld.multiplyMatrices(te.matrixWorld,q.matrix),q.matrixWorldInverse.copy(q.matrixWorld).invert()}this.updateCamera=function(q){if(s===null)return;y.texture!==null&&(q.near=y.depthNear,q.far=y.depthFar),S.near=w.near=E.near=q.near,S.far=w.far=E.far=q.far,(k!==S.near||N!==S.far)&&(s.updateRenderState({depthNear:S.near,depthFar:S.far}),k=S.near,N=S.far,E.near=k,E.far=N,w.near=k,w.far=N,E.updateProjectionMatrix(),w.updateProjectionMatrix(),q.updateProjectionMatrix());let te=q.parent,le=S.cameras;J(S,te);for(let re=0;re<le.length;re++)J(le[re],te);le.length===2?I(S,E,w):S.projectionMatrix.copy(E.projectionMatrix),j(q,S,te)};function j(q,te,le){le===null?q.matrix.copy(te.matrixWorld):(q.matrix.copy(le.matrixWorld),q.matrix.invert(),q.matrix.multiply(te.matrixWorld)),q.matrix.decompose(q.position,q.quaternion,q.scale),q.updateMatrixWorld(!0),q.projectionMatrix.copy(te.projectionMatrix),q.projectionMatrixInverse.copy(te.projectionMatrixInverse),q.isPerspectiveCamera&&(q.fov=gh*2*Math.atan(1/q.projectionMatrix.elements[5]),q.zoom=1)}this.getCamera=function(){return S},this.getFoveation=function(){if(!(p===null&&h===null))return d},this.setFoveation=function(q){d=q,p!==null&&(p.fixedFoveation=q),h!==null&&h.fixedFoveation!==void 0&&(h.fixedFoveation=q)},this.hasDepthSensing=function(){return y.texture!==null},this.getDepthSensingMesh=function(){return y.getMesh(S)};let Z=null;function Y(q,te){if(u=te.getViewerPose(c||o),f=te,u!==null){let le=u.views;h!==null&&(e.setRenderTargetFramebuffer(x,h.framebuffer),e.setRenderTarget(x));let re=!1;le.length!==S.cameras.length&&(S.cameras.length=0,re=!0);for(let ge=0;ge<le.length;ge++){let Ue=le[ge],ht=null;if(h!==null)ht=h.getViewport(Ue);else{let vt=m.getViewSubImage(p,Ue);ht=vt.viewport,ge===0&&(e.setRenderTargetTextures(x,vt.colorTexture,p.ignoreDepthValues?void 0:vt.depthStencilTexture),e.setRenderTarget(x))}let U=M[ge];U===void 0&&(U=new Ht,U.layers.enable(ge),U.viewport=new Mt,M[ge]=U),U.matrix.fromArray(Ue.transform.matrix),U.matrix.decompose(U.position,U.quaternion,U.scale),U.projectionMatrix.fromArray(Ue.projectionMatrix),U.projectionMatrixInverse.copy(U.projectionMatrix).invert(),U.viewport.set(ht.x,ht.y,ht.width,ht.height),ge===0&&(S.matrix.copy(U.matrix),S.matrix.decompose(S.position,S.quaternion,S.scale)),re===!0&&S.cameras.push(U)}let ye=s.enabledFeatures;if(ye&&ye.includes("depth-sensing")){let ge=m.getDepthInformation(le[0]);ge&&ge.isValid&&ge.texture&&y.init(e,ge,s.renderState)}}for(let le=0;le<_.length;le++){let re=b[le],ye=_[le];re!==null&&ye!==void 0&&ye.update(re,te,c||o)}Z&&Z(q,te),te.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:te}),f=null}let he=new hv;he.setAnimationLoop(Y),this.setAnimationLoop=function(q){Z=q},this.dispose=function(){}}},Ss=new $n,V1=new ut;function q1(n,e){function t(g,v){g.matrixAutoUpdate===!0&&g.updateMatrix(),v.value.copy(g.matrix)}function i(g,v){v.color.getRGB(g.fogColor.value,uv(n)),v.isFog?(g.fogNear.value=v.near,g.fogFar.value=v.far):v.isFogExp2&&(g.fogDensity.value=v.density)}function s(g,v,x,_,b){v.isMeshBasicMaterial||v.isMeshLambertMaterial?r(g,v):v.isMeshToonMaterial?(r(g,v),m(g,v)):v.isMeshPhongMaterial?(r(g,v),u(g,v)):v.isMeshStandardMaterial?(r(g,v),p(g,v),v.isMeshPhysicalMaterial&&h(g,v,b)):v.isMeshMatcapMaterial?(r(g,v),f(g,v)):v.isMeshDepthMaterial?r(g,v):v.isMeshDistanceMaterial?(r(g,v),y(g,v)):v.isMeshNormalMaterial?r(g,v):v.isLineBasicMaterial?(o(g,v),v.isLineDashedMaterial&&a(g,v)):v.isPointsMaterial?d(g,v,x,_):v.isSpriteMaterial?c(g,v):v.isShadowMaterial?(g.color.value.copy(v.color),g.opacity.value=v.opacity):v.isShaderMaterial&&(v.uniformsNeedUpdate=!1)}function r(g,v){g.opacity.value=v.opacity,v.color&&g.diffuse.value.copy(v.color),v.emissive&&g.emissive.value.copy(v.emissive).multiplyScalar(v.emissiveIntensity),v.map&&(g.map.value=v.map,t(v.map,g.mapTransform)),v.alphaMap&&(g.alphaMap.value=v.alphaMap,t(v.alphaMap,g.alphaMapTransform)),v.bumpMap&&(g.bumpMap.value=v.bumpMap,t(v.bumpMap,g.bumpMapTransform),g.bumpScale.value=v.bumpScale,v.side===qt&&(g.bumpScale.value*=-1)),v.normalMap&&(g.normalMap.value=v.normalMap,t(v.normalMap,g.normalMapTransform),g.normalScale.value.copy(v.normalScale),v.side===qt&&g.normalScale.value.negate()),v.displacementMap&&(g.displacementMap.value=v.displacementMap,t(v.displacementMap,g.displacementMapTransform),g.displacementScale.value=v.displacementScale,g.displacementBias.value=v.displacementBias),v.emissiveMap&&(g.emissiveMap.value=v.emissiveMap,t(v.emissiveMap,g.emissiveMapTransform)),v.specularMap&&(g.specularMap.value=v.specularMap,t(v.specularMap,g.specularMapTransform)),v.alphaTest>0&&(g.alphaTest.value=v.alphaTest);let x=e.get(v),_=x.envMap,b=x.envMapRotation;_&&(g.envMap.value=_,Ss.copy(b),Ss.x*=-1,Ss.y*=-1,Ss.z*=-1,_.isCubeTexture&&_.isRenderTargetTexture===!1&&(Ss.y*=-1,Ss.z*=-1),g.envMapRotation.value.setFromMatrix4(V1.makeRotationFromEuler(Ss)),g.flipEnvMap.value=_.isCubeTexture&&_.isRenderTargetTexture===!1?-1:1,g.reflectivity.value=v.reflectivity,g.ior.value=v.ior,g.refractionRatio.value=v.refractionRatio),v.lightMap&&(g.lightMap.value=v.lightMap,g.lightMapIntensity.value=v.lightMapIntensity,t(v.lightMap,g.lightMapTransform)),v.aoMap&&(g.aoMap.value=v.aoMap,g.aoMapIntensity.value=v.aoMapIntensity,t(v.aoMap,g.aoMapTransform))}function o(g,v){g.diffuse.value.copy(v.color),g.opacity.value=v.opacity,v.map&&(g.map.value=v.map,t(v.map,g.mapTransform))}function a(g,v){g.dashSize.value=v.dashSize,g.totalSize.value=v.dashSize+v.gapSize,g.scale.value=v.scale}function d(g,v,x,_){g.diffuse.value.copy(v.color),g.opacity.value=v.opacity,g.size.value=v.size*x,g.scale.value=_*.5,v.map&&(g.map.value=v.map,t(v.map,g.uvTransform)),v.alphaMap&&(g.alphaMap.value=v.alphaMap,t(v.alphaMap,g.alphaMapTransform)),v.alphaTest>0&&(g.alphaTest.value=v.alphaTest)}function c(g,v){g.diffuse.value.copy(v.color),g.opacity.value=v.opacity,g.rotation.value=v.rotation,v.map&&(g.map.value=v.map,t(v.map,g.mapTransform)),v.alphaMap&&(g.alphaMap.value=v.alphaMap,t(v.alphaMap,g.alphaMapTransform)),v.alphaTest>0&&(g.alphaTest.value=v.alphaTest)}function u(g,v){g.specular.value.copy(v.specular),g.shininess.value=Math.max(v.shininess,1e-4)}function m(g,v){v.gradientMap&&(g.gradientMap.value=v.gradientMap)}function p(g,v){g.metalness.value=v.metalness,v.metalnessMap&&(g.metalnessMap.value=v.metalnessMap,t(v.metalnessMap,g.metalnessMapTransform)),g.roughness.value=v.roughness,v.roughnessMap&&(g.roughnessMap.value=v.roughnessMap,t(v.roughnessMap,g.roughnessMapTransform)),v.envMap&&(g.envMapIntensity.value=v.envMapIntensity)}function h(g,v,x){g.ior.value=v.ior,v.sheen>0&&(g.sheenColor.value.copy(v.sheenColor).multiplyScalar(v.sheen),g.sheenRoughness.value=v.sheenRoughness,v.sheenColorMap&&(g.sheenColorMap.value=v.sheenColorMap,t(v.sheenColorMap,g.sheenColorMapTransform)),v.sheenRoughnessMap&&(g.sheenRoughnessMap.value=v.sheenRoughnessMap,t(v.sheenRoughnessMap,g.sheenRoughnessMapTransform))),v.clearcoat>0&&(g.clearcoat.value=v.clearcoat,g.clearcoatRoughness.value=v.clearcoatRoughness,v.clearcoatMap&&(g.clearcoatMap.value=v.clearcoatMap,t(v.clearcoatMap,g.clearcoatMapTransform)),v.clearcoatRoughnessMap&&(g.clearcoatRoughnessMap.value=v.clearcoatRoughnessMap,t(v.clearcoatRoughnessMap,g.clearcoatRoughnessMapTransform)),v.clearcoatNormalMap&&(g.clearcoatNormalMap.value=v.clearcoatNormalMap,t(v.clearcoatNormalMap,g.clearcoatNormalMapTransform),g.clearcoatNormalScale.value.copy(v.clearcoatNormalScale),v.side===qt&&g.clearcoatNormalScale.value.negate())),v.dispersion>0&&(g.dispersion.value=v.dispersion),v.iridescence>0&&(g.iridescence.value=v.iridescence,g.iridescenceIOR.value=v.iridescenceIOR,g.iridescenceThicknessMinimum.value=v.iridescenceThicknessRange[0],g.iridescenceThicknessMaximum.value=v.iridescenceThicknessRange[1],v.iridescenceMap&&(g.iridescenceMap.value=v.iridescenceMap,t(v.iridescenceMap,g.iridescenceMapTransform)),v.iridescenceThicknessMap&&(g.iridescenceThicknessMap.value=v.iridescenceThicknessMap,t(v.iridescenceThicknessMap,g.iridescenceThicknessMapTransform))),v.transmission>0&&(g.transmission.value=v.transmission,g.transmissionSamplerMap.value=x.texture,g.transmissionSamplerSize.value.set(x.width,x.height),v.transmissionMap&&(g.transmissionMap.value=v.transmissionMap,t(v.transmissionMap,g.transmissionMapTransform)),g.thickness.value=v.thickness,v.thicknessMap&&(g.thicknessMap.value=v.thicknessMap,t(v.thicknessMap,g.thicknessMapTransform)),g.attenuationDistance.value=v.attenuationDistance,g.attenuationColor.value.copy(v.attenuationColor)),v.anisotropy>0&&(g.anisotropyVector.value.set(v.anisotropy*Math.cos(v.anisotropyRotation),v.anisotropy*Math.sin(v.anisotropyRotation)),v.anisotropyMap&&(g.anisotropyMap.value=v.anisotropyMap,t(v.anisotropyMap,g.anisotropyMapTransform))),g.specularIntensity.value=v.specularIntensity,g.specularColor.value.copy(v.specularColor),v.specularColorMap&&(g.specularColorMap.value=v.specularColorMap,t(v.specularColorMap,g.specularColorMapTransform)),v.specularIntensityMap&&(g.specularIntensityMap.value=v.specularIntensityMap,t(v.specularIntensityMap,g.specularIntensityMapTransform))}function f(g,v){v.matcap&&(g.matcap.value=v.matcap)}function y(g,v){let x=e.get(v).light;g.referencePosition.value.setFromMatrixPosition(x.matrixWorld),g.nearDistance.value=x.shadow.camera.near,g.farDistance.value=x.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function W1(n,e,t,i){let s={},r={},o=[],a=n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS);function d(x,_){let b=_.program;i.uniformBlockBinding(x,b)}function c(x,_){let b=s[x.id];b===void 0&&(f(x),b=u(x),s[x.id]=b,x.addEventListener("dispose",g));let A=_.program;i.updateUBOMapping(x,A);let T=e.render.frame;r[x.id]!==T&&(p(x),r[x.id]=T)}function u(x){let _=m();x.__bindingPointIndex=_;let b=n.createBuffer(),A=x.__size,T=x.usage;return n.bindBuffer(n.UNIFORM_BUFFER,b),n.bufferData(n.UNIFORM_BUFFER,A,T),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,_,b),b}function m(){for(let x=0;x<a;x++)if(o.indexOf(x)===-1)return o.push(x),x;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function p(x){let _=s[x.id],b=x.uniforms,A=x.__cache;n.bindBuffer(n.UNIFORM_BUFFER,_);for(let T=0,E=b.length;T<E;T++){let w=Array.isArray(b[T])?b[T]:[b[T]];for(let M=0,S=w.length;M<S;M++){let k=w[M];if(h(k,T,M,A)===!0){let N=k.__offset,O=Array.isArray(k.value)?k.value:[k.value],$=0;for(let P=0;P<O.length;P++){let F=O[P],W=y(F);typeof F=="number"||typeof F=="boolean"?(k.__data[0]=F,n.bufferSubData(n.UNIFORM_BUFFER,N+$,k.__data)):F.isMatrix3?(k.__data[0]=F.elements[0],k.__data[1]=F.elements[1],k.__data[2]=F.elements[2],k.__data[3]=0,k.__data[4]=F.elements[3],k.__data[5]=F.elements[4],k.__data[6]=F.elements[5],k.__data[7]=0,k.__data[8]=F.elements[6],k.__data[9]=F.elements[7],k.__data[10]=F.elements[8],k.__data[11]=0):(F.toArray(k.__data,$),$+=W.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,N,k.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function h(x,_,b,A){let T=x.value,E=_+"_"+b;if(A[E]===void 0)return typeof T=="number"||typeof T=="boolean"?A[E]=T:A[E]=T.clone(),!0;{let w=A[E];if(typeof T=="number"||typeof T=="boolean"){if(w!==T)return A[E]=T,!0}else if(w.equals(T)===!1)return w.copy(T),!0}return!1}function f(x){let _=x.uniforms,b=0,A=16;for(let E=0,w=_.length;E<w;E++){let M=Array.isArray(_[E])?_[E]:[_[E]];for(let S=0,k=M.length;S<k;S++){let N=M[S],O=Array.isArray(N.value)?N.value:[N.value];for(let $=0,P=O.length;$<P;$++){let F=O[$],W=y(F),I=b%A;I!==0&&A-I<W.boundary&&(b+=A-I),N.__data=new Float32Array(W.storage/Float32Array.BYTES_PER_ELEMENT),N.__offset=b,b+=W.storage}}}let T=b%A;return T>0&&(b+=A-T),x.__size=b,x.__cache={},this}function y(x){let _={boundary:0,storage:0};return typeof x=="number"||typeof x=="boolean"?(_.boundary=4,_.storage=4):x.isVector2?(_.boundary=8,_.storage=8):x.isVector3||x.isColor?(_.boundary=16,_.storage=12):x.isVector4?(_.boundary=16,_.storage=16):x.isMatrix3?(_.boundary=48,_.storage=48):x.isMatrix4?(_.boundary=64,_.storage=64):x.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",x),_}function g(x){let _=x.target;_.removeEventListener("dispose",g);let b=o.indexOf(_.__bindingPointIndex);o.splice(b,1),n.deleteBuffer(s[_.id]),delete s[_.id],delete r[_.id]}function v(){for(let x in s)n.deleteBuffer(s[x]);o=[],s={},r={}}return{bind:d,update:c,dispose:v}}var Hl=class{constructor(e={}){let{canvas:t=Z_(),context:i=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:a=!1,premultipliedAlpha:d=!0,preserveDrawingBuffer:c=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:m=!1}=e;this.isWebGLRenderer=!0;let p;if(i!==null){if(typeof WebGLRenderingContext<"u"&&i instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");p=i.getContextAttributes().alpha}else p=o;let h=new Uint32Array(4),f=new Int32Array(4),y=null,g=null,v=[],x=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=Nn,this.toneMapping=Ni,this.toneMappingExposure=1;let _=this,b=!1,A=0,T=0,E=null,w=-1,M=null,S=new Mt,k=new Mt,N=null,O=new Le(0),$=0,P=t.width,F=t.height,W=1,I=null,J=null,j=new Mt(0,0,P,F),Z=new Mt(0,0,P,F),Y=!1,he=new Ro,q=!1,te=!1,le=new ut,re=new H,ye=new Mt,ge={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},Ue=!1;function ht(){return E===null?W:1}let U=i;function vt(R,z){return t.getContext(R,z)}try{let R={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:d,preserveDrawingBuffer:c,powerPreference:u,failIfMajorPerformanceCaveat:m};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${jh}`),t.addEventListener("webglcontextlost",Q,!1),t.addEventListener("webglcontextrestored",ee,!1),t.addEventListener("webglcontextcreationerror",de,!1),U===null){let z="webgl2";if(U=vt(z,R),U===null)throw vt(z)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}}catch(R){throw console.error("THREE.WebGLRenderer: "+R.message),R}let tt,st,Se,yt,De,$e,D,C,K,ie,se,ne,Ee,pe,ve,Fe,oe,me,We,ke,xe,Ne,He,ct;function B(){tt=new cM(U),tt.init(),Ne=new F1(U,tt),st=new iM(U,tt,e,Ne),Se=new U1(U),yt=new hM(U),De=new M1,$e=new $1(U,tt,Se,De,st,Ne,yt),D=new rM(_),C=new lM(_),K=new xw(U),He=new tM(U,K),ie=new dM(U,K,yt,He),se=new fM(U,ie,K,yt),We=new pM(U,st,$e),Fe=new sM(De),ne=new S1(_,D,C,tt,st,He,Fe),Ee=new q1(_,De),pe=new A1,ve=new P1(tt),me=new eM(_,D,C,Se,se,p,d),oe=new N1(_,se,st),ct=new W1(U,yt,st,Se),ke=new nM(U,tt,yt),xe=new uM(U,tt,yt),yt.programs=ne.programs,_.capabilities=st,_.extensions=tt,_.properties=De,_.renderLists=pe,_.shadowMap=oe,_.state=Se,_.info=yt}B();let ae=new Ph(_,U);this.xr=ae,this.getContext=function(){return U},this.getContextAttributes=function(){return U.getContextAttributes()},this.forceContextLoss=function(){let R=tt.get("WEBGL_lose_context");R&&R.loseContext()},this.forceContextRestore=function(){let R=tt.get("WEBGL_lose_context");R&&R.restoreContext()},this.getPixelRatio=function(){return W},this.setPixelRatio=function(R){R!==void 0&&(W=R,this.setSize(P,F,!1))},this.getSize=function(R){return R.set(P,F)},this.setSize=function(R,z,G=!0){if(ae.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}P=R,F=z,t.width=Math.floor(R*W),t.height=Math.floor(z*W),G===!0&&(t.style.width=R+"px",t.style.height=z+"px"),this.setViewport(0,0,R,z)},this.getDrawingBufferSize=function(R){return R.set(P*W,F*W).floor()},this.setDrawingBufferSize=function(R,z,G){P=R,F=z,W=G,t.width=Math.floor(R*G),t.height=Math.floor(z*G),this.setViewport(0,0,R,z)},this.getCurrentViewport=function(R){return R.copy(S)},this.getViewport=function(R){return R.copy(j)},this.setViewport=function(R,z,G,X){R.isVector4?j.set(R.x,R.y,R.z,R.w):j.set(R,z,G,X),Se.viewport(S.copy(j).multiplyScalar(W).round())},this.getScissor=function(R){return R.copy(Z)},this.setScissor=function(R,z,G,X){R.isVector4?Z.set(R.x,R.y,R.z,R.w):Z.set(R,z,G,X),Se.scissor(k.copy(Z).multiplyScalar(W).round())},this.getScissorTest=function(){return Y},this.setScissorTest=function(R){Se.setScissorTest(Y=R)},this.setOpaqueSort=function(R){I=R},this.setTransparentSort=function(R){J=R},this.getClearColor=function(R){return R.copy(me.getClearColor())},this.setClearColor=function(){me.setClearColor.apply(me,arguments)},this.getClearAlpha=function(){return me.getClearAlpha()},this.setClearAlpha=function(){me.setClearAlpha.apply(me,arguments)},this.clear=function(R=!0,z=!0,G=!0){let X=0;if(R){let V=!1;if(E!==null){let ce=E.texture.format;V=ce===np||ce===tp||ce===ep}if(V){let ce=E.texture.type,fe=ce===hi||ce===ks||ce===To||ce===kr||ce===Zh||ce===Qh,_e=me.getClearColor(),we=me.getClearAlpha(),Ce=_e.r,Re=_e.g,Ae=_e.b;fe?(h[0]=Ce,h[1]=Re,h[2]=Ae,h[3]=we,U.clearBufferuiv(U.COLOR,0,h)):(f[0]=Ce,f[1]=Re,f[2]=Ae,f[3]=we,U.clearBufferiv(U.COLOR,0,f))}else X|=U.COLOR_BUFFER_BIT}z&&(X|=U.DEPTH_BUFFER_BIT),G&&(X|=U.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),U.clear(X)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",Q,!1),t.removeEventListener("webglcontextrestored",ee,!1),t.removeEventListener("webglcontextcreationerror",de,!1),pe.dispose(),ve.dispose(),De.dispose(),D.dispose(),C.dispose(),se.dispose(),He.dispose(),ct.dispose(),ne.dispose(),ae.dispose(),ae.removeEventListener("sessionstart",En),ae.removeEventListener("sessionend",zp),Zi.stop()};function Q(R){R.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),b=!0}function ee(){console.log("THREE.WebGLRenderer: Context Restored."),b=!1;let R=yt.autoReset,z=oe.enabled,G=oe.autoUpdate,X=oe.needsUpdate,V=oe.type;B(),yt.autoReset=R,oe.enabled=z,oe.autoUpdate=G,oe.needsUpdate=X,oe.type=V}function de(R){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",R.statusMessage)}function Te(R){let z=R.target;z.removeEventListener("dispose",Te),Xe(z)}function Xe(R){xt(R),De.remove(R)}function xt(R){let z=De.get(R).programs;z!==void 0&&(z.forEach(function(G){ne.releaseProgram(G)}),R.isShaderMaterial&&ne.releaseShaderCache(R))}this.renderBufferDirect=function(R,z,G,X,V,ce){z===null&&(z=ge);let fe=V.isMesh&&V.matrixWorld.determinant()<0,_e=D0(R,z,G,X,V);Se.setMaterial(X,fe);let we=G.index,Ce=1;if(X.wireframe===!0){if(we=ie.getWireframeAttribute(G),we===void 0)return;Ce=2}let Re=G.drawRange,Ae=G.attributes.position,Je=Re.start*Ce,pt=(Re.start+Re.count)*Ce;ce!==null&&(Je=Math.max(Je,ce.start*Ce),pt=Math.min(pt,(ce.start+ce.count)*Ce)),we!==null?(Je=Math.max(Je,0),pt=Math.min(pt,we.count)):Ae!=null&&(Je=Math.max(Je,0),pt=Math.min(pt,Ae.count));let ft=pt-Je;if(ft<0||ft===1/0)return;He.setup(V,X,_e,G,we);let Wt,Ze=ke;if(we!==null&&(Wt=K.get(we),Ze=xe,Ze.setIndex(Wt)),V.isMesh)X.wireframe===!0?(Se.setLineWidth(X.wireframeLinewidth*ht()),Ze.setMode(U.LINES)):Ze.setMode(U.TRIANGLES);else if(V.isLine){let be=X.linewidth;be===void 0&&(be=1),Se.setLineWidth(be*ht()),V.isLineSegments?Ze.setMode(U.LINES):V.isLineLoop?Ze.setMode(U.LINE_LOOP):Ze.setMode(U.LINE_STRIP)}else V.isPoints?Ze.setMode(U.POINTS):V.isSprite&&Ze.setMode(U.TRIANGLES);if(V.isBatchedMesh)if(V._multiDrawInstances!==null)Ze.renderMultiDrawInstances(V._multiDrawStarts,V._multiDrawCounts,V._multiDrawCount,V._multiDrawInstances);else if(tt.get("WEBGL_multi_draw"))Ze.renderMultiDraw(V._multiDrawStarts,V._multiDrawCounts,V._multiDrawCount);else{let be=V._multiDrawStarts,Pt=V._multiDrawCounts,Qe=V._multiDrawCount,cn=we?K.get(we).bytesPerElement:1,Xs=De.get(X).currentProgram.getUniforms();for(let Gt=0;Gt<Qe;Gt++)Xs.setValue(U,"_gl_DrawID",Gt),Ze.render(be[Gt]/cn,Pt[Gt])}else if(V.isInstancedMesh)Ze.renderInstances(Je,ft,V.count);else if(G.isInstancedBufferGeometry){let be=G._maxInstanceCount!==void 0?G._maxInstanceCount:1/0,Pt=Math.min(G.instanceCount,be);Ze.renderInstances(Je,ft,Pt)}else Ze.render(Je,ft)};function Lt(R,z,G){R.transparent===!0&&R.side===gn&&R.forceSinglePass===!1?(R.side=qt,R.needsUpdate=!0,na(R,z,G),R.side=Oi,R.needsUpdate=!0,na(R,z,G),R.side=gn):na(R,z,G)}this.compile=function(R,z,G=null){G===null&&(G=R),g=ve.get(G),g.init(z),x.push(g),G.traverseVisible(function(V){V.isLight&&V.layers.test(z.layers)&&(g.pushLight(V),V.castShadow&&g.pushShadow(V))}),R!==G&&R.traverseVisible(function(V){V.isLight&&V.layers.test(z.layers)&&(g.pushLight(V),V.castShadow&&g.pushShadow(V))}),g.setupLights();let X=new Set;return R.traverse(function(V){let ce=V.material;if(ce)if(Array.isArray(ce))for(let fe=0;fe<ce.length;fe++){let _e=ce[fe];Lt(_e,G,V),X.add(_e)}else Lt(ce,G,V),X.add(ce)}),x.pop(),g=null,X},this.compileAsync=function(R,z,G=null){let X=this.compile(R,z,G);return new Promise(V=>{function ce(){if(X.forEach(function(fe){De.get(fe).currentProgram.isReady()&&X.delete(fe)}),X.size===0){V(R);return}setTimeout(ce,10)}tt.get("KHR_parallel_shader_compile")!==null?ce():setTimeout(ce,10)})};let je=null;function jn(R){je&&je(R)}function En(){Zi.stop()}function zp(){Zi.start()}let Zi=new hv;Zi.setAnimationLoop(jn),typeof self<"u"&&Zi.setContext(self),this.setAnimationLoop=function(R){je=R,ae.setAnimationLoop(R),R===null?Zi.stop():Zi.start()},ae.addEventListener("sessionstart",En),ae.addEventListener("sessionend",zp),this.render=function(R,z){if(z!==void 0&&z.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(b===!0)return;if(R.matrixWorldAutoUpdate===!0&&R.updateMatrixWorld(),z.parent===null&&z.matrixWorldAutoUpdate===!0&&z.updateMatrixWorld(),ae.enabled===!0&&ae.isPresenting===!0&&(ae.cameraAutoUpdate===!0&&ae.updateCamera(z),z=ae.getCamera()),R.isScene===!0&&R.onBeforeRender(_,R,z,E),g=ve.get(R,x.length),g.init(z),x.push(g),le.multiplyMatrices(z.projectionMatrix,z.matrixWorldInverse),he.setFromProjectionMatrix(le),te=this.localClippingEnabled,q=Fe.init(this.clippingPlanes,te),y=pe.get(R,v.length),y.init(),v.push(y),ae.enabled===!0&&ae.isPresenting===!0){let ce=_.xr.getDepthSensingMesh();ce!==null&&sd(ce,z,-1/0,_.sortObjects)}sd(R,z,0,_.sortObjects),y.finish(),_.sortObjects===!0&&y.sort(I,J),Ue=ae.enabled===!1||ae.isPresenting===!1||ae.hasDepthSensing()===!1,Ue&&me.addToRenderList(y,R),this.info.render.frame++,q===!0&&Fe.beginShadows();let G=g.state.shadowsArray;oe.render(G,R,z),q===!0&&Fe.endShadows(),this.info.autoReset===!0&&this.info.reset();let X=y.opaque,V=y.transmissive;if(g.setupLights(),z.isArrayCamera){let ce=z.cameras;if(V.length>0)for(let fe=0,_e=ce.length;fe<_e;fe++){let we=ce[fe];Vp(X,V,R,we)}Ue&&me.render(R);for(let fe=0,_e=ce.length;fe<_e;fe++){let we=ce[fe];Hp(y,R,we,we.viewport)}}else V.length>0&&Vp(X,V,R,z),Ue&&me.render(R),Hp(y,R,z);E!==null&&($e.updateMultisampleRenderTarget(E),$e.updateRenderTargetMipmap(E)),R.isScene===!0&&R.onAfterRender(_,R,z),He.resetDefaultState(),w=-1,M=null,x.pop(),x.length>0?(g=x[x.length-1],q===!0&&Fe.setGlobalState(_.clippingPlanes,g.state.camera)):g=null,v.pop(),v.length>0?y=v[v.length-1]:y=null};function sd(R,z,G,X){if(R.visible===!1)return;if(R.layers.test(z.layers)){if(R.isGroup)G=R.renderOrder;else if(R.isLOD)R.autoUpdate===!0&&R.update(z);else if(R.isLight)g.pushLight(R),R.castShadow&&g.pushShadow(R);else if(R.isSprite){if(!R.frustumCulled||he.intersectsSprite(R)){X&&ye.setFromMatrixPosition(R.matrixWorld).applyMatrix4(le);let fe=se.update(R),_e=R.material;_e.visible&&y.push(R,fe,_e,G,ye.z,null)}}else if((R.isMesh||R.isLine||R.isPoints)&&(!R.frustumCulled||he.intersectsObject(R))){let fe=se.update(R),_e=R.material;if(X&&(R.boundingSphere!==void 0?(R.boundingSphere===null&&R.computeBoundingSphere(),ye.copy(R.boundingSphere.center)):(fe.boundingSphere===null&&fe.computeBoundingSphere(),ye.copy(fe.boundingSphere.center)),ye.applyMatrix4(R.matrixWorld).applyMatrix4(le)),Array.isArray(_e)){let we=fe.groups;for(let Ce=0,Re=we.length;Ce<Re;Ce++){let Ae=we[Ce],Je=_e[Ae.materialIndex];Je&&Je.visible&&y.push(R,fe,Je,G,ye.z,Ae)}}else _e.visible&&y.push(R,fe,_e,G,ye.z,null)}}let ce=R.children;for(let fe=0,_e=ce.length;fe<_e;fe++)sd(ce[fe],z,G,X)}function Hp(R,z,G,X){let V=R.opaque,ce=R.transmissive,fe=R.transparent;g.setupLightsView(G),q===!0&&Fe.setGlobalState(_.clippingPlanes,G),X&&Se.viewport(S.copy(X)),V.length>0&&ta(V,z,G),ce.length>0&&ta(ce,z,G),fe.length>0&&ta(fe,z,G),Se.buffers.depth.setTest(!0),Se.buffers.depth.setMask(!0),Se.buffers.color.setMask(!0),Se.setPolygonOffset(!1)}function Vp(R,z,G,X){if((G.isScene===!0?G.overrideMaterial:null)!==null)return;g.state.transmissionRenderTarget[X.id]===void 0&&(g.state.transmissionRenderTarget[X.id]=new pi(1,1,{generateMipmaps:!0,type:tt.has("EXT_color_buffer_half_float")||tt.has("EXT_color_buffer_float")?Uo:hi,minFilter:Cs,samples:4,stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:nt.workingColorSpace}));let ce=g.state.transmissionRenderTarget[X.id],fe=X.viewport||S;ce.setSize(fe.z,fe.w);let _e=_.getRenderTarget();_.setRenderTarget(ce),_.getClearColor(O),$=_.getClearAlpha(),$<1&&_.setClearColor(16777215,.5),Ue?me.render(G):_.clear();let we=_.toneMapping;_.toneMapping=Ni;let Ce=X.viewport;if(X.viewport!==void 0&&(X.viewport=void 0),g.setupLightsView(X),q===!0&&Fe.setGlobalState(_.clippingPlanes,X),ta(R,G,X),$e.updateMultisampleRenderTarget(ce),$e.updateRenderTargetMipmap(ce),tt.has("WEBGL_multisampled_render_to_texture")===!1){let Re=!1;for(let Ae=0,Je=z.length;Ae<Je;Ae++){let pt=z[Ae],ft=pt.object,Wt=pt.geometry,Ze=pt.material,be=pt.group;if(Ze.side===gn&&ft.layers.test(X.layers)){let Pt=Ze.side;Ze.side=qt,Ze.needsUpdate=!0,qp(ft,G,X,Wt,Ze,be),Ze.side=Pt,Ze.needsUpdate=!0,Re=!0}}Re===!0&&($e.updateMultisampleRenderTarget(ce),$e.updateRenderTargetMipmap(ce))}_.setRenderTarget(_e),_.setClearColor(O,$),Ce!==void 0&&(X.viewport=Ce),_.toneMapping=we}function ta(R,z,G){let X=z.isScene===!0?z.overrideMaterial:null;for(let V=0,ce=R.length;V<ce;V++){let fe=R[V],_e=fe.object,we=fe.geometry,Ce=X===null?fe.material:X,Re=fe.group;_e.layers.test(G.layers)&&qp(_e,z,G,we,Ce,Re)}}function qp(R,z,G,X,V,ce){R.onBeforeRender(_,z,G,X,V,ce),R.modelViewMatrix.multiplyMatrices(G.matrixWorldInverse,R.matrixWorld),R.normalMatrix.getNormalMatrix(R.modelViewMatrix),V.transparent===!0&&V.side===gn&&V.forceSinglePass===!1?(V.side=qt,V.needsUpdate=!0,_.renderBufferDirect(G,z,X,V,R,ce),V.side=Oi,V.needsUpdate=!0,_.renderBufferDirect(G,z,X,V,R,ce),V.side=gn):_.renderBufferDirect(G,z,X,V,R,ce),R.onAfterRender(_,z,G,X,V,ce)}function na(R,z,G){z.isScene!==!0&&(z=ge);let X=De.get(R),V=g.state.lights,ce=g.state.shadowsArray,fe=V.state.version,_e=ne.getParameters(R,V.state,ce,z,G),we=ne.getProgramCacheKey(_e),Ce=X.programs;X.environment=R.isMeshStandardMaterial?z.environment:null,X.fog=z.fog,X.envMap=(R.isMeshStandardMaterial?C:D).get(R.envMap||X.environment),X.envMapRotation=X.environment!==null&&R.envMap===null?z.environmentRotation:R.envMapRotation,Ce===void 0&&(R.addEventListener("dispose",Te),Ce=new Map,X.programs=Ce);let Re=Ce.get(we);if(Re!==void 0){if(X.currentProgram===Re&&X.lightsStateVersion===fe)return Gp(R,_e),Re}else _e.uniforms=ne.getUniforms(R),R.onBeforeCompile(_e,_),Re=ne.acquireProgram(_e,we),Ce.set(we,Re),X.uniforms=_e.uniforms;let Ae=X.uniforms;return(!R.isShaderMaterial&&!R.isRawShaderMaterial||R.clipping===!0)&&(Ae.clippingPlanes=Fe.uniform),Gp(R,_e),X.needsLights=U0(R),X.lightsStateVersion=fe,X.needsLights&&(Ae.ambientLightColor.value=V.state.ambient,Ae.lightProbe.value=V.state.probe,Ae.directionalLights.value=V.state.directional,Ae.directionalLightShadows.value=V.state.directionalShadow,Ae.spotLights.value=V.state.spot,Ae.spotLightShadows.value=V.state.spotShadow,Ae.rectAreaLights.value=V.state.rectArea,Ae.ltc_1.value=V.state.rectAreaLTC1,Ae.ltc_2.value=V.state.rectAreaLTC2,Ae.pointLights.value=V.state.point,Ae.pointLightShadows.value=V.state.pointShadow,Ae.hemisphereLights.value=V.state.hemi,Ae.directionalShadowMap.value=V.state.directionalShadowMap,Ae.directionalShadowMatrix.value=V.state.directionalShadowMatrix,Ae.spotShadowMap.value=V.state.spotShadowMap,Ae.spotLightMatrix.value=V.state.spotLightMatrix,Ae.spotLightMap.value=V.state.spotLightMap,Ae.pointShadowMap.value=V.state.pointShadowMap,Ae.pointShadowMatrix.value=V.state.pointShadowMatrix),X.currentProgram=Re,X.uniformsList=null,Re}function Wp(R){if(R.uniformsList===null){let z=R.currentProgram.getUniforms();R.uniformsList=Tr.seqWithValue(z.seq,R.uniforms)}return R.uniformsList}function Gp(R,z){let G=De.get(R);G.outputColorSpace=z.outputColorSpace,G.batching=z.batching,G.batchingColor=z.batchingColor,G.instancing=z.instancing,G.instancingColor=z.instancingColor,G.instancingMorph=z.instancingMorph,G.skinning=z.skinning,G.morphTargets=z.morphTargets,G.morphNormals=z.morphNormals,G.morphColors=z.morphColors,G.morphTargetsCount=z.morphTargetsCount,G.numClippingPlanes=z.numClippingPlanes,G.numIntersection=z.numClipIntersection,G.vertexAlphas=z.vertexAlphas,G.vertexTangents=z.vertexTangents,G.toneMapping=z.toneMapping}function D0(R,z,G,X,V){z.isScene!==!0&&(z=ge),$e.resetTextureUnits();let ce=z.fog,fe=X.isMeshStandardMaterial?z.environment:null,_e=E===null?_.outputColorSpace:E.isXRRenderTarget===!0?E.texture.colorSpace:Bi,we=(X.isMeshStandardMaterial?C:D).get(X.envMap||fe),Ce=X.vertexColors===!0&&!!G.attributes.color&&G.attributes.color.itemSize===4,Re=!!G.attributes.tangent&&(!!X.normalMap||X.anisotropy>0),Ae=!!G.morphAttributes.position,Je=!!G.morphAttributes.normal,pt=!!G.morphAttributes.color,ft=Ni;X.toneMapped&&(E===null||E.isXRRenderTarget===!0)&&(ft=_.toneMapping);let Wt=G.morphAttributes.position||G.morphAttributes.normal||G.morphAttributes.color,Ze=Wt!==void 0?Wt.length:0,be=De.get(X),Pt=g.state.lights;if(q===!0&&(te===!0||R!==M)){let tn=R===M&&X.id===w;Fe.setState(X,R,tn)}let Qe=!1;X.version===be.__version?(be.needsLights&&be.lightsStateVersion!==Pt.state.version||be.outputColorSpace!==_e||V.isBatchedMesh&&be.batching===!1||!V.isBatchedMesh&&be.batching===!0||V.isBatchedMesh&&be.batchingColor===!0&&V.colorTexture===null||V.isBatchedMesh&&be.batchingColor===!1&&V.colorTexture!==null||V.isInstancedMesh&&be.instancing===!1||!V.isInstancedMesh&&be.instancing===!0||V.isSkinnedMesh&&be.skinning===!1||!V.isSkinnedMesh&&be.skinning===!0||V.isInstancedMesh&&be.instancingColor===!0&&V.instanceColor===null||V.isInstancedMesh&&be.instancingColor===!1&&V.instanceColor!==null||V.isInstancedMesh&&be.instancingMorph===!0&&V.morphTexture===null||V.isInstancedMesh&&be.instancingMorph===!1&&V.morphTexture!==null||be.envMap!==we||X.fog===!0&&be.fog!==ce||be.numClippingPlanes!==void 0&&(be.numClippingPlanes!==Fe.numPlanes||be.numIntersection!==Fe.numIntersection)||be.vertexAlphas!==Ce||be.vertexTangents!==Re||be.morphTargets!==Ae||be.morphNormals!==Je||be.morphColors!==pt||be.toneMapping!==ft||be.morphTargetsCount!==Ze)&&(Qe=!0):(Qe=!0,be.__version=X.version);let cn=be.currentProgram;Qe===!0&&(cn=na(X,z,V));let Xs=!1,Gt=!1,rd=!1,_t=cn.getUniforms(),vi=be.uniforms;if(Se.useProgram(cn.program)&&(Xs=!0,Gt=!0,rd=!0),X.id!==w&&(w=X.id,Gt=!0),Xs||M!==R){_t.setValue(U,"projectionMatrix",R.projectionMatrix),_t.setValue(U,"viewMatrix",R.matrixWorldInverse);let tn=_t.map.cameraPosition;tn!==void 0&&tn.setValue(U,re.setFromMatrixPosition(R.matrixWorld)),st.logarithmicDepthBuffer&&_t.setValue(U,"logDepthBufFC",2/(Math.log(R.far+1)/Math.LN2)),(X.isMeshPhongMaterial||X.isMeshToonMaterial||X.isMeshLambertMaterial||X.isMeshBasicMaterial||X.isMeshStandardMaterial||X.isShaderMaterial)&&_t.setValue(U,"isOrthographic",R.isOrthographicCamera===!0),M!==R&&(M=R,Gt=!0,rd=!0)}if(V.isSkinnedMesh){_t.setOptional(U,V,"bindMatrix"),_t.setOptional(U,V,"bindMatrixInverse");let tn=V.skeleton;tn&&(tn.boneTexture===null&&tn.computeBoneTexture(),_t.setValue(U,"boneTexture",tn.boneTexture,$e))}V.isBatchedMesh&&(_t.setOptional(U,V,"batchingTexture"),_t.setValue(U,"batchingTexture",V._matricesTexture,$e),_t.setOptional(U,V,"batchingIdTexture"),_t.setValue(U,"batchingIdTexture",V._indirectTexture,$e),_t.setOptional(U,V,"batchingColorTexture"),V._colorsTexture!==null&&_t.setValue(U,"batchingColorTexture",V._colorsTexture,$e));let od=G.morphAttributes;if((od.position!==void 0||od.normal!==void 0||od.color!==void 0)&&We.update(V,G,cn),(Gt||be.receiveShadow!==V.receiveShadow)&&(be.receiveShadow=V.receiveShadow,_t.setValue(U,"receiveShadow",V.receiveShadow)),X.isMeshGouraudMaterial&&X.envMap!==null&&(vi.envMap.value=we,vi.flipEnvMap.value=we.isCubeTexture&&we.isRenderTargetTexture===!1?-1:1),X.isMeshStandardMaterial&&X.envMap===null&&z.environment!==null&&(vi.envMapIntensity.value=z.environmentIntensity),Gt&&(_t.setValue(U,"toneMappingExposure",_.toneMappingExposure),be.needsLights&&N0(vi,rd),ce&&X.fog===!0&&Ee.refreshFogUniforms(vi,ce),Ee.refreshMaterialUniforms(vi,X,W,F,g.state.transmissionRenderTarget[R.id]),Tr.upload(U,Wp(be),vi,$e)),X.isShaderMaterial&&X.uniformsNeedUpdate===!0&&(Tr.upload(U,Wp(be),vi,$e),X.uniformsNeedUpdate=!1),X.isSpriteMaterial&&_t.setValue(U,"center",V.center),_t.setValue(U,"modelViewMatrix",V.modelViewMatrix),_t.setValue(U,"normalMatrix",V.normalMatrix),_t.setValue(U,"modelMatrix",V.matrixWorld),X.isShaderMaterial||X.isRawShaderMaterial){let tn=X.uniformsGroups;for(let ad=0,O0=tn.length;ad<O0;ad++){let Xp=tn[ad];ct.update(Xp,cn),ct.bind(Xp,cn)}}return cn}function N0(R,z){R.ambientLightColor.needsUpdate=z,R.lightProbe.needsUpdate=z,R.directionalLights.needsUpdate=z,R.directionalLightShadows.needsUpdate=z,R.pointLights.needsUpdate=z,R.pointLightShadows.needsUpdate=z,R.spotLights.needsUpdate=z,R.spotLightShadows.needsUpdate=z,R.rectAreaLights.needsUpdate=z,R.hemisphereLights.needsUpdate=z}function U0(R){return R.isMeshLambertMaterial||R.isMeshToonMaterial||R.isMeshPhongMaterial||R.isMeshStandardMaterial||R.isShadowMaterial||R.isShaderMaterial&&R.lights===!0}this.getActiveCubeFace=function(){return A},this.getActiveMipmapLevel=function(){return T},this.getRenderTarget=function(){return E},this.setRenderTargetTextures=function(R,z,G){De.get(R.texture).__webglTexture=z,De.get(R.depthTexture).__webglTexture=G;let X=De.get(R);X.__hasExternalTextures=!0,X.__autoAllocateDepthBuffer=G===void 0,X.__autoAllocateDepthBuffer||tt.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),X.__useRenderToTexture=!1)},this.setRenderTargetFramebuffer=function(R,z){let G=De.get(R);G.__webglFramebuffer=z,G.__useDefaultFramebuffer=z===void 0},this.setRenderTarget=function(R,z=0,G=0){E=R,A=z,T=G;let X=!0,V=null,ce=!1,fe=!1;if(R){let we=De.get(R);we.__useDefaultFramebuffer!==void 0?(Se.bindFramebuffer(U.FRAMEBUFFER,null),X=!1):we.__webglFramebuffer===void 0?$e.setupRenderTarget(R):we.__hasExternalTextures&&$e.rebindTextures(R,De.get(R.texture).__webglTexture,De.get(R.depthTexture).__webglTexture);let Ce=R.texture;(Ce.isData3DTexture||Ce.isDataArrayTexture||Ce.isCompressedArrayTexture)&&(fe=!0);let Re=De.get(R).__webglFramebuffer;R.isWebGLCubeRenderTarget?(Array.isArray(Re[z])?V=Re[z][G]:V=Re[z],ce=!0):R.samples>0&&$e.useMultisampledRTT(R)===!1?V=De.get(R).__webglMultisampledFramebuffer:Array.isArray(Re)?V=Re[G]:V=Re,S.copy(R.viewport),k.copy(R.scissor),N=R.scissorTest}else S.copy(j).multiplyScalar(W).floor(),k.copy(Z).multiplyScalar(W).floor(),N=Y;if(Se.bindFramebuffer(U.FRAMEBUFFER,V)&&X&&Se.drawBuffers(R,V),Se.viewport(S),Se.scissor(k),Se.setScissorTest(N),ce){let we=De.get(R.texture);U.framebufferTexture2D(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,U.TEXTURE_CUBE_MAP_POSITIVE_X+z,we.__webglTexture,G)}else if(fe){let we=De.get(R.texture),Ce=z||0;U.framebufferTextureLayer(U.FRAMEBUFFER,U.COLOR_ATTACHMENT0,we.__webglTexture,G||0,Ce)}w=-1},this.readRenderTargetPixels=function(R,z,G,X,V,ce,fe){if(!(R&&R.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let _e=De.get(R).__webglFramebuffer;if(R.isWebGLCubeRenderTarget&&fe!==void 0&&(_e=_e[fe]),_e){Se.bindFramebuffer(U.FRAMEBUFFER,_e);try{let we=R.texture,Ce=we.format,Re=we.type;if(!st.textureFormatReadable(Ce)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!st.textureTypeReadable(Re)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}z>=0&&z<=R.width-X&&G>=0&&G<=R.height-V&&U.readPixels(z,G,X,V,Ne.convert(Ce),Ne.convert(Re),ce)}finally{let we=E!==null?De.get(E).__webglFramebuffer:null;Se.bindFramebuffer(U.FRAMEBUFFER,we)}}},this.readRenderTargetPixelsAsync=async function(R,z,G,X,V,ce,fe){if(!(R&&R.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let _e=De.get(R).__webglFramebuffer;if(R.isWebGLCubeRenderTarget&&fe!==void 0&&(_e=_e[fe]),_e){Se.bindFramebuffer(U.FRAMEBUFFER,_e);try{let we=R.texture,Ce=we.format,Re=we.type;if(!st.textureFormatReadable(Ce))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!st.textureTypeReadable(Re))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");if(z>=0&&z<=R.width-X&&G>=0&&G<=R.height-V){let Ae=U.createBuffer();U.bindBuffer(U.PIXEL_PACK_BUFFER,Ae),U.bufferData(U.PIXEL_PACK_BUFFER,ce.byteLength,U.STREAM_READ),U.readPixels(z,G,X,V,Ne.convert(Ce),Ne.convert(Re),0),U.flush();let Je=U.fenceSync(U.SYNC_GPU_COMMANDS_COMPLETE,0);await Q_(U,Je,4);try{U.bindBuffer(U.PIXEL_PACK_BUFFER,Ae),U.getBufferSubData(U.PIXEL_PACK_BUFFER,0,ce)}finally{U.deleteBuffer(Ae),U.deleteSync(Je)}return ce}}finally{let we=E!==null?De.get(E).__webglFramebuffer:null;Se.bindFramebuffer(U.FRAMEBUFFER,we)}}},this.copyFramebufferToTexture=function(R,z=null,G=0){R.isTexture!==!0&&(console.warn("WebGLRenderer: copyFramebufferToTexture function signature has changed."),z=arguments[0]||null,R=arguments[1]);let X=Math.pow(2,-G),V=Math.floor(R.image.width*X),ce=Math.floor(R.image.height*X),fe=z!==null?z.x:0,_e=z!==null?z.y:0;$e.setTexture2D(R,0),U.copyTexSubImage2D(U.TEXTURE_2D,G,0,0,fe,_e,V,ce),Se.unbindTexture()},this.copyTextureToTexture=function(R,z,G=null,X=null,V=0){R.isTexture!==!0&&(console.warn("WebGLRenderer: copyTextureToTexture function signature has changed."),X=arguments[0]||null,R=arguments[1],z=arguments[2],V=arguments[3]||0,G=null);let ce,fe,_e,we,Ce,Re;G!==null?(ce=G.max.x-G.min.x,fe=G.max.y-G.min.y,_e=G.min.x,we=G.min.y):(ce=R.image.width,fe=R.image.height,_e=0,we=0),X!==null?(Ce=X.x,Re=X.y):(Ce=0,Re=0);let Ae=Ne.convert(z.format),Je=Ne.convert(z.type);$e.setTexture2D(z,0),U.pixelStorei(U.UNPACK_FLIP_Y_WEBGL,z.flipY),U.pixelStorei(U.UNPACK_PREMULTIPLY_ALPHA_WEBGL,z.premultiplyAlpha),U.pixelStorei(U.UNPACK_ALIGNMENT,z.unpackAlignment);let pt=U.getParameter(U.UNPACK_ROW_LENGTH),ft=U.getParameter(U.UNPACK_IMAGE_HEIGHT),Wt=U.getParameter(U.UNPACK_SKIP_PIXELS),Ze=U.getParameter(U.UNPACK_SKIP_ROWS),be=U.getParameter(U.UNPACK_SKIP_IMAGES),Pt=R.isCompressedTexture?R.mipmaps[V]:R.image;U.pixelStorei(U.UNPACK_ROW_LENGTH,Pt.width),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,Pt.height),U.pixelStorei(U.UNPACK_SKIP_PIXELS,_e),U.pixelStorei(U.UNPACK_SKIP_ROWS,we),R.isDataTexture?U.texSubImage2D(U.TEXTURE_2D,V,Ce,Re,ce,fe,Ae,Je,Pt.data):R.isCompressedTexture?U.compressedTexSubImage2D(U.TEXTURE_2D,V,Ce,Re,Pt.width,Pt.height,Ae,Pt.data):U.texSubImage2D(U.TEXTURE_2D,V,Ce,Re,ce,fe,Ae,Je,Pt),U.pixelStorei(U.UNPACK_ROW_LENGTH,pt),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,ft),U.pixelStorei(U.UNPACK_SKIP_PIXELS,Wt),U.pixelStorei(U.UNPACK_SKIP_ROWS,Ze),U.pixelStorei(U.UNPACK_SKIP_IMAGES,be),V===0&&z.generateMipmaps&&U.generateMipmap(U.TEXTURE_2D),Se.unbindTexture()},this.copyTextureToTexture3D=function(R,z,G=null,X=null,V=0){R.isTexture!==!0&&(console.warn("WebGLRenderer: copyTextureToTexture3D function signature has changed."),G=arguments[0]||null,X=arguments[1]||null,R=arguments[2],z=arguments[3],V=arguments[4]||0);let ce,fe,_e,we,Ce,Re,Ae,Je,pt,ft=R.isCompressedTexture?R.mipmaps[V]:R.image;G!==null?(ce=G.max.x-G.min.x,fe=G.max.y-G.min.y,_e=G.max.z-G.min.z,we=G.min.x,Ce=G.min.y,Re=G.min.z):(ce=ft.width,fe=ft.height,_e=ft.depth,we=0,Ce=0,Re=0),X!==null?(Ae=X.x,Je=X.y,pt=X.z):(Ae=0,Je=0,pt=0);let Wt=Ne.convert(z.format),Ze=Ne.convert(z.type),be;if(z.isData3DTexture)$e.setTexture3D(z,0),be=U.TEXTURE_3D;else if(z.isDataArrayTexture||z.isCompressedArrayTexture)$e.setTexture2DArray(z,0),be=U.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}U.pixelStorei(U.UNPACK_FLIP_Y_WEBGL,z.flipY),U.pixelStorei(U.UNPACK_PREMULTIPLY_ALPHA_WEBGL,z.premultiplyAlpha),U.pixelStorei(U.UNPACK_ALIGNMENT,z.unpackAlignment);let Pt=U.getParameter(U.UNPACK_ROW_LENGTH),Qe=U.getParameter(U.UNPACK_IMAGE_HEIGHT),cn=U.getParameter(U.UNPACK_SKIP_PIXELS),Xs=U.getParameter(U.UNPACK_SKIP_ROWS),Gt=U.getParameter(U.UNPACK_SKIP_IMAGES);U.pixelStorei(U.UNPACK_ROW_LENGTH,ft.width),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,ft.height),U.pixelStorei(U.UNPACK_SKIP_PIXELS,we),U.pixelStorei(U.UNPACK_SKIP_ROWS,Ce),U.pixelStorei(U.UNPACK_SKIP_IMAGES,Re),R.isDataTexture||R.isData3DTexture?U.texSubImage3D(be,V,Ae,Je,pt,ce,fe,_e,Wt,Ze,ft.data):z.isCompressedArrayTexture?U.compressedTexSubImage3D(be,V,Ae,Je,pt,ce,fe,_e,Wt,ft.data):U.texSubImage3D(be,V,Ae,Je,pt,ce,fe,_e,Wt,Ze,ft),U.pixelStorei(U.UNPACK_ROW_LENGTH,Pt),U.pixelStorei(U.UNPACK_IMAGE_HEIGHT,Qe),U.pixelStorei(U.UNPACK_SKIP_PIXELS,cn),U.pixelStorei(U.UNPACK_SKIP_ROWS,Xs),U.pixelStorei(U.UNPACK_SKIP_IMAGES,Gt),V===0&&z.generateMipmaps&&U.generateMipmap(be),Se.unbindTexture()},this.initRenderTarget=function(R){De.get(R).__webglFramebuffer===void 0&&$e.setupRenderTarget(R)},this.initTexture=function(R){R.isCubeTexture?$e.setTextureCube(R,0):R.isData3DTexture?$e.setTexture3D(R,0):R.isDataArrayTexture||R.isCompressedArrayTexture?$e.setTexture2DArray(R,0):$e.setTexture2D(R,0),Se.unbindTexture()},this.resetState=function(){A=0,T=0,E=null,Se.reset(),He.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return ui}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=e===ip?"display-p3":"srgb",t.unpackColorSpace=nt.workingColorSpace===sc?"display-p3":"srgb"}};var ko=class n{constructor(e,t=1,i=1e3){this.isFog=!0,this.name="",this.color=new Le(e),this.near=t,this.far=i}clone(){return new n(this.color,this.near,this.far)}toJSON(){return{type:"Fog",name:this.name,color:this.color.getHex(),near:this.near,far:this.far}}},Lo=class extends Rt{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new $n,this.environmentIntensity=1,this.environmentRotation=new $n,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t.object.backgroundRotation=this.backgroundRotation.toArray(),this.environmentIntensity!==1&&(t.object.environmentIntensity=this.environmentIntensity),t.object.environmentRotation=this.environmentRotation.toArray(),t}},Ih=class{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=mh,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=Ui()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}get updateRange(){return sp("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,r=this.stride;s<r;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Ui()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Ui()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},Bt=new H,Vl=class n{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)Bt.fromBufferAttribute(this,t),Bt.applyMatrix4(e),this.setXYZ(t,Bt.x,Bt.y,Bt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Bt.fromBufferAttribute(this,t),Bt.applyNormalMatrix(e),this.setXYZ(t,Bt.x,Bt.y,Bt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Bt.fromBufferAttribute(this,t),Bt.transformDirection(e),this.setXYZ(t,Bt.x,Bt.y,Bt.z);return this}getComponent(e,t){let i=this.array[e*this.data.stride+this.offset+t];return this.normalized&&(i=On(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=rt(i,this.array)),this.data.array[e*this.data.stride+this.offset+t]=i,this}setX(e,t){return this.normalized&&(t=rt(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=rt(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=rt(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=rt(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=On(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=On(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=On(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=On(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=rt(t,this.array),i=rt(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=rt(t,this.array),i=rt(i,this.array),s=rt(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,r){return e=e*this.data.stride+this.offset,this.normalized&&(t=rt(t,this.array),i=rt(i,this.array),s=rt(s,this.array),r=rt(r,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=r,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return new Zt(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new n(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let t=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)t.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},Po=class extends Fn{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new Le(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},yr,wo=new H,xr=new H,_r=new H,wr=new Pe,bo=new Pe,vv=new ut,dl=new H,So=new H,ul=new H,Og=new Pe,Iu=new Pe,$g=new Pe,ql=class extends Rt{constructor(e=new Po){if(super(),this.isSprite=!0,this.type="Sprite",yr===void 0){yr=new kt;let t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new Ih(t,5);yr.setIndex([0,1,2,0,2,3]),yr.setAttribute("position",new Vl(i,3,0,!1)),yr.setAttribute("uv",new Vl(i,2,3,!1))}this.geometry=yr,this.material=e,this.center=new Pe(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),xr.setFromMatrixScale(this.matrixWorld),vv.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),_r.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&xr.multiplyScalar(-_r.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;hl(dl.set(-.5,-.5,0),_r,o,xr,s,r),hl(So.set(.5,-.5,0),_r,o,xr,s,r),hl(ul.set(.5,.5,0),_r,o,xr,s,r),Og.set(0,0),Iu.set(1,0),$g.set(1,1);let a=e.ray.intersectTriangle(dl,So,ul,!1,wo);if(a===null&&(hl(So.set(-.5,.5,0),_r,o,xr,s,r),Iu.set(0,1),a=e.ray.intersectTriangle(dl,ul,So,!1,wo),a===null))return;let d=e.ray.origin.distanceTo(wo);d<e.near||d>e.far||t.push({distance:d,point:wo.clone(),uv:Rs.getInterpolation(wo,dl,So,ul,Og,Iu,$g,new Pe),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}};function hl(n,e,t,i,s,r){wr.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(bo.x=r*wr.x-s*wr.y,bo.y=s*wr.x+r*wr.y):bo.copy(wr),n.copy(e),n.x+=bo.x,n.y+=bo.y,n.applyMatrix4(vv)}var Wl=class extends Fn{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new Le(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},Gl=new H,Xl=new H,Fg=new ut,Mo=new Co,pl=new Ps,Du=new H,Bg=new H,Dh=class extends Rt{constructor(e=new kt,t=new Wl){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let s=1,r=t.count;s<r;s++)Gl.fromBufferAttribute(t,s-1),Xl.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=Gl.distanceTo(Xl);e.setAttribute("lineDistance",new et(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),pl.copy(i.boundingSphere),pl.applyMatrix4(s),pl.radius+=r,e.ray.intersectsSphere(pl)===!1)return;Fg.copy(s).invert(),Mo.copy(e.ray).applyMatrix4(Fg);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),d=a*a,c=this.isLineSegments?2:1,u=i.index,p=i.attributes.position;if(u!==null){let h=Math.max(0,o.start),f=Math.min(u.count,o.start+o.count);for(let y=h,g=f-1;y<g;y+=c){let v=u.getX(y),x=u.getX(y+1),_=fl(this,e,Mo,d,v,x);_&&t.push(_)}if(this.isLineLoop){let y=u.getX(f-1),g=u.getX(h),v=fl(this,e,Mo,d,y,g);v&&t.push(v)}}else{let h=Math.max(0,o.start),f=Math.min(p.count,o.start+o.count);for(let y=h,g=f-1;y<g;y+=c){let v=fl(this,e,Mo,d,y,y+1);v&&t.push(v)}if(this.isLineLoop){let y=fl(this,e,Mo,d,f-1,h);y&&t.push(y)}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function fl(n,e,t,i,s,r){let o=n.geometry.attributes.position;if(Gl.fromBufferAttribute(o,s),Xl.fromBufferAttribute(o,r),t.distanceSqToSegment(Gl,Xl,Du,Bg)>i)return;Du.applyMatrix4(n.matrixWorld);let d=e.ray.origin.distanceTo(Du);if(!(d<e.near||d>e.far))return{distance:d,point:Bg.clone().applyMatrix4(n.matrixWorld),index:s,face:null,faceIndex:null,object:n}}var zg=new H,Hg=new H,Nh=class extends Dh{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[];for(let s=0,r=t.count;s<r;s+=2)zg.fromBufferAttribute(t,s),Hg.fromBufferAttribute(t,s+1),i[s]=s===0?0:i[s-1],i[s+1]=i[s]+zg.distanceTo(Hg);e.setAttribute("lineDistance",new et(i,1))}else console.warn("THREE.LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}};var Io=class extends Fn{constructor(e){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new Le(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},Vg=new ut,Uh=new Co,ml=new Ps,gl=new H,Yl=class extends Rt{constructor(e=new kt,t=new Io){super(),this.isPoints=!0,this.type="Points",this.geometry=e,this.material=t,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}raycast(e,t){let i=this.geometry,s=this.matrixWorld,r=e.params.Points.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),ml.copy(i.boundingSphere),ml.applyMatrix4(s),ml.radius+=r,e.ray.intersectsSphere(ml)===!1)return;Vg.copy(s).invert(),Uh.copy(e.ray).applyMatrix4(Vg);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),d=a*a,c=i.index,m=i.attributes.position;if(c!==null){let p=Math.max(0,o.start),h=Math.min(c.count,o.start+o.count);for(let f=p,y=h;f<y;f++){let g=c.getX(f);gl.fromBufferAttribute(m,g),qg(gl,g,d,s,e,t,this)}}else{let p=Math.max(0,o.start),h=Math.min(m.count,o.start+o.count);for(let f=p,y=h;f<y;f++)gl.fromBufferAttribute(m,f),qg(gl,f,d,s,e,t,this)}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function qg(n,e,t,i,s,r,o){let a=Uh.distanceSqToPoint(n);if(a<t){let d=new H;Uh.closestPointToPoint(n,d),d.applyMatrix4(i);let c=s.ray.origin.distanceTo(d);if(c<s.near||c>s.far)return;r.push({distance:c,distanceToRay:Math.sqrt(a),point:d,index:e,face:null,object:o})}}var Kl=class extends Qt{constructor(e,t,i,s,r,o,a,d,c){super(e,t,i,s,r,o,a,d,c),this.isCanvasTexture=!0,this.needsUpdate=!0}};var jl=class n extends kt{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);let r=[],o=[],a=[],d=[],c=new H,u=new Pe;o.push(0,0,0),a.push(0,0,1),d.push(.5,.5);for(let m=0,p=3;m<=t;m++,p+=3){let h=i+m/t*s;c.x=e*Math.cos(h),c.y=e*Math.sin(h),o.push(c.x,c.y,c.z),a.push(0,0,1),u.x=(o[p]/e+1)/2,u.y=(o[p+1]/e+1)/2,d.push(u.x,u.y)}for(let m=1;m<=t;m++)r.push(m,m+1,0);this.setIndex(r),this.setAttribute("position",new et(o,3)),this.setAttribute("normal",new et(a,3)),this.setAttribute("uv",new et(d,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},Do=class n extends kt{constructor(e=1,t=1,i=1,s=32,r=1,o=!1,a=0,d=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:d};let c=this;s=Math.floor(s),r=Math.floor(r);let u=[],m=[],p=[],h=[],f=0,y=[],g=i/2,v=0;x(),o===!1&&(e>0&&_(!0),t>0&&_(!1)),this.setIndex(u),this.setAttribute("position",new et(m,3)),this.setAttribute("normal",new et(p,3)),this.setAttribute("uv",new et(h,2));function x(){let b=new H,A=new H,T=0,E=(t-e)/i;for(let w=0;w<=r;w++){let M=[],S=w/r,k=S*(t-e)+e;for(let N=0;N<=s;N++){let O=N/s,$=O*d+a,P=Math.sin($),F=Math.cos($);A.x=k*P,A.y=-S*i+g,A.z=k*F,m.push(A.x,A.y,A.z),b.set(P,E,F).normalize(),p.push(b.x,b.y,b.z),h.push(O,1-S),M.push(f++)}y.push(M)}for(let w=0;w<s;w++)for(let M=0;M<r;M++){let S=y[M][w],k=y[M+1][w],N=y[M+1][w+1],O=y[M][w+1];u.push(S,k,O),u.push(k,N,O),T+=6}c.addGroup(v,T,0),v+=T}function _(b){let A=f,T=new Pe,E=new H,w=0,M=b===!0?e:t,S=b===!0?1:-1;for(let N=1;N<=s;N++)m.push(0,g*S,0),p.push(0,S,0),h.push(.5,.5),f++;let k=f;for(let N=0;N<=s;N++){let $=N/s*d+a,P=Math.cos($),F=Math.sin($);E.x=M*F,E.y=g*S,E.z=M*P,m.push(E.x,E.y,E.z),p.push(0,S,0),T.x=P*.5+.5,T.y=F*.5*S+.5,h.push(T.x,T.y),f++}for(let N=0;N<s;N++){let O=A+N,$=k+N;b===!0?u.push($,$+1,O):u.push($+1,$,O),w+=3}c.addGroup(v,w,b===!0?1:2),v+=w}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}};var Oh=class n extends kt{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};let r=[],o=[];a(s),c(i),u(),this.setAttribute("position",new et(r,3)),this.setAttribute("normal",new et(r.slice(),3)),this.setAttribute("uv",new et(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(x){let _=new H,b=new H,A=new H;for(let T=0;T<t.length;T+=3)h(t[T+0],_),h(t[T+1],b),h(t[T+2],A),d(_,b,A,x)}function d(x,_,b,A){let T=A+1,E=[];for(let w=0;w<=T;w++){E[w]=[];let M=x.clone().lerp(b,w/T),S=_.clone().lerp(b,w/T),k=T-w;for(let N=0;N<=k;N++)N===0&&w===T?E[w][N]=M:E[w][N]=M.clone().lerp(S,N/k)}for(let w=0;w<T;w++)for(let M=0;M<2*(T-w)-1;M++){let S=Math.floor(M/2);M%2===0?(p(E[w][S+1]),p(E[w+1][S]),p(E[w][S])):(p(E[w][S+1]),p(E[w+1][S+1]),p(E[w+1][S]))}}function c(x){let _=new H;for(let b=0;b<r.length;b+=3)_.x=r[b+0],_.y=r[b+1],_.z=r[b+2],_.normalize().multiplyScalar(x),r[b+0]=_.x,r[b+1]=_.y,r[b+2]=_.z}function u(){let x=new H;for(let _=0;_<r.length;_+=3){x.x=r[_+0],x.y=r[_+1],x.z=r[_+2];let b=g(x)/2/Math.PI+.5,A=v(x)/Math.PI+.5;o.push(b,1-A)}f(),m()}function m(){for(let x=0;x<o.length;x+=6){let _=o[x+0],b=o[x+2],A=o[x+4],T=Math.max(_,b,A),E=Math.min(_,b,A);T>.9&&E<.1&&(_<.2&&(o[x+0]+=1),b<.2&&(o[x+2]+=1),A<.2&&(o[x+4]+=1))}}function p(x){r.push(x.x,x.y,x.z)}function h(x,_){let b=x*3;_.x=e[b+0],_.y=e[b+1],_.z=e[b+2]}function f(){let x=new H,_=new H,b=new H,A=new H,T=new Pe,E=new Pe,w=new Pe;for(let M=0,S=0;M<r.length;M+=9,S+=6){x.set(r[M+0],r[M+1],r[M+2]),_.set(r[M+3],r[M+4],r[M+5]),b.set(r[M+6],r[M+7],r[M+8]),T.set(o[S+0],o[S+1]),E.set(o[S+2],o[S+3]),w.set(o[S+4],o[S+5]),A.copy(x).add(_).add(b).divideScalar(3);let k=g(A);y(T,S+0,x,k),y(E,S+2,_,k),y(w,S+4,b,k)}}function y(x,_,b,A){A<0&&x.x===1&&(o[_]=x.x-1),b.x===0&&b.z===0&&(o[_]=A/2/Math.PI+.5)}function g(x){return Math.atan2(x.z,-x.x)}function v(x){return Math.atan2(-x.y,Math.sqrt(x.x*x.x+x.z*x.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.details)}};var No=class n extends Oh{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}};var zn=class n extends kt{constructor(e=1,t=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let d=Math.min(o+a,Math.PI),c=0,u=[],m=new H,p=new H,h=[],f=[],y=[],g=[];for(let v=0;v<=i;v++){let x=[],_=v/i,b=0;v===0&&o===0?b=.5/t:v===i&&d===Math.PI&&(b=-.5/t);for(let A=0;A<=t;A++){let T=A/t;m.x=-e*Math.cos(s+T*r)*Math.sin(o+_*a),m.y=e*Math.cos(o+_*a),m.z=e*Math.sin(s+T*r)*Math.sin(o+_*a),f.push(m.x,m.y,m.z),p.copy(m).normalize(),y.push(p.x,p.y,p.z),g.push(T+b,1-_),x.push(c++)}u.push(x)}for(let v=0;v<i;v++)for(let x=0;x<t;x++){let _=u[v][x+1],b=u[v][x],A=u[v+1][x],T=u[v+1][x+1];(v!==0||o>0)&&h.push(_,b,T),(v!==i-1||d<Math.PI)&&h.push(b,A,T)}this.setIndex(h),this.setAttribute("position",new et(f,3)),this.setAttribute("normal",new et(y,3)),this.setAttribute("uv",new et(g,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var Ds=class n extends kt{constructor(e=1,t=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],d=[],c=[],u=new H,m=new H,p=new H;for(let h=0;h<=i;h++)for(let f=0;f<=s;f++){let y=f/s*r,g=h/i*Math.PI*2;m.x=(e+t*Math.cos(g))*Math.cos(y),m.y=(e+t*Math.cos(g))*Math.sin(y),m.z=t*Math.sin(g),a.push(m.x,m.y,m.z),u.x=e*Math.cos(y),u.y=e*Math.sin(y),p.subVectors(m,u).normalize(),d.push(p.x,p.y,p.z),c.push(f/s),c.push(h/i)}for(let h=1;h<=i;h++)for(let f=1;f<=s;f++){let y=(s+1)*h+f-1,g=(s+1)*(h-1)+f-1,v=(s+1)*(h-1)+f,x=(s+1)*h+f;o.push(y,g,x),o.push(g,v,x)}this.setIndex(o),this.setAttribute("position",new et(a,3)),this.setAttribute("normal",new et(d,3)),this.setAttribute("uv",new et(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}};var St=class extends Fn{constructor(e){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new Le(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new Le(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=av,this.normalScale=new Pe(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new $n,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}};function vl(n,e,t){return!n||!t&&n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function G1(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var Ir=class{constructor(e,t,i,s){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,s=t[i],r=t[i-1];n:{e:{let o;t:{i:if(!(e<s)){for(let a=i+2;;){if(s===void 0){if(e<r)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=t[++i],e<s)break e}o=t.length;break t}if(!(e>=r)){let a=t[1];e<a&&(i=2,r=a);for(let d=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===d)break;if(s=r,r=t[--i-1],e>=r)break e}o=i,i=0;break t}break n}for(;i<o;){let a=i+o>>>1;e<t[a]?o=a:i=a+1}if(s=t[i],r=t[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,e,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=e*s;for(let o=0;o!==s;++o)t[o]=i[r+o];return t}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},$h=class extends Ir{constructor(e,t,i,s){super(e,t,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:qm,endingEnd:qm}}intervalChanged_(e,t,i){let s=this.parameterPositions,r=e-2,o=e+1,a=s[r],d=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case Wm:r=e,a=2*t-i;break;case Gm:r=s.length-2,a=t+s[r]-s[r+1];break;default:r=e,a=i}if(d===void 0)switch(this.getSettings_().endingEnd){case Wm:o=e,d=2*i-t;break;case Gm:o=1,d=i+s[1]-s[0];break;default:o=e-1,d=t}let c=(i-t)*.5,u=this.valueSize;this._weightPrev=c/(t-a),this._weightNext=c/(d-i),this._offsetPrev=r*u,this._offsetNext=o*u}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,d=e*a,c=d-a,u=this._offsetPrev,m=this._offsetNext,p=this._weightPrev,h=this._weightNext,f=(i-t)/(s-t),y=f*f,g=y*f,v=-p*g+2*p*y-p*f,x=(1+p)*g+(-1.5-2*p)*y+(-.5+p)*f+1,_=(-1-h)*g+(1.5+h)*y+.5*f,b=h*g-h*y;for(let A=0;A!==a;++A)r[A]=v*o[u+A]+x*o[c+A]+_*o[d+A]+b*o[m+A];return r}},Fh=class extends Ir{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,d=e*a,c=d-a,u=(i-t)/(s-t),m=1-u;for(let p=0;p!==a;++p)r[p]=o[c+p]*m+o[d+p]*u;return r}},Bh=class extends Ir{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e){return this.copySampleValue_(e-1)}},xn=class{constructor(e,t,i,s){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=vl(t,this.TimeBufferType),this.values=vl(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:vl(e.times,Array),values:vl(e.values,Array)};let s=e.getInterpolation();s!==e.DefaultInterpolation&&(i.interpolation=s)}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new Bh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new Fh(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new $h(this.times,this.values,this.getValueSize(),e)}setInterpolation(e){let t;switch(e){case Ml:t=this.InterpolantFactoryMethodDiscrete;break;case fh:t=this.InterpolantFactoryMethodLinear;break;case ou:t=this.InterpolantFactoryMethodSmooth;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Ml;case this.InterpolantFactoryMethodLinear:return fh;case this.InterpolantFactoryMethodSmooth:return ou}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]+=e}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,s=t.length;i!==s;++i)t[i]*=e}return this}trim(e,t){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<e;)++r;for(;o!==-1&&i[o]>t;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let a=0;a!==r;a++){let d=i[a];if(typeof d=="number"&&isNaN(d)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,d),e=!1;break}if(o!==null&&o>d){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,d,o),e=!1;break}o=d}if(s!==void 0&&G1(s))for(let a=0,d=s.length;a!==d;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===ou,r=e.length-1,o=1;for(let a=1;a<r;++a){let d=!1,c=e[a],u=e[a+1];if(c!==u&&(a!==1||c!==e[0]))if(s)d=!0;else{let m=a*i,p=m-i,h=m+i;for(let f=0;f!==i;++f){let y=t[m+f];if(y!==t[p+f]||y!==t[h+f]){d=!0;break}}}if(d){if(a!==o){e[o]=e[a];let m=a*i,p=o*i;for(let h=0;h!==i;++h)t[p+h]=t[m+h]}++o}}if(r>0){e[o]=e[r];for(let a=r*i,d=o*i,c=0;c!==i;++c)t[d+c]=t[a+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,s=new i(this.name,e,t);return s.createInterpolant=this.createInterpolant,s}};xn.prototype.TimeBufferType=Float32Array;xn.prototype.ValueBufferType=Float32Array;xn.prototype.DefaultInterpolation=fh;var Ns=class extends xn{constructor(e,t,i){super(e,t,i)}};Ns.prototype.ValueTypeName="bool";Ns.prototype.ValueBufferType=Array;Ns.prototype.DefaultInterpolation=Ml;Ns.prototype.InterpolantFactoryMethodLinear=void 0;Ns.prototype.InterpolantFactoryMethodSmooth=void 0;var zh=class extends xn{};zh.prototype.ValueTypeName="color";var Hh=class extends xn{};Hh.prototype.ValueTypeName="number";var Vh=class extends Ir{constructor(e,t,i,s){super(e,t,i,s)}interpolate_(e,t,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,d=(i-t)/(s-t),c=e*a;for(let u=c+a;c!==u;c+=4)Fi.slerpFlat(r,0,o,c-a,o,c,d);return r}},Jl=class extends xn{InterpolantFactoryMethodLinear(e){return new Vh(this.times,this.values,this.getValueSize(),e)}};Jl.prototype.ValueTypeName="quaternion";Jl.prototype.InterpolantFactoryMethodSmooth=void 0;var Us=class extends xn{constructor(e,t,i){super(e,t,i)}};Us.prototype.ValueTypeName="string";Us.prototype.ValueBufferType=Array;Us.prototype.DefaultInterpolation=Ml;Us.prototype.InterpolantFactoryMethodLinear=void 0;Us.prototype.InterpolantFactoryMethodSmooth=void 0;var qh=class extends xn{};qh.prototype.ValueTypeName="vector";var Wh=class{constructor(e,t,i){let s=this,r=!1,o=0,a=0,d,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this.itemStart=function(u){a++,r===!1&&s.onStart!==void 0&&s.onStart(u,o,a),r=!0},this.itemEnd=function(u){o++,s.onProgress!==void 0&&s.onProgress(u,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(u){s.onError!==void 0&&s.onError(u)},this.resolveURL=function(u){return d?d(u):u},this.setURLModifier=function(u){return d=u,this},this.addHandler=function(u,m){return c.push(u,m),this},this.removeHandler=function(u){let m=c.indexOf(u);return m!==-1&&c.splice(m,2),this},this.getHandler=function(u){for(let m=0,p=c.length;m<p;m+=2){let h=c[m],f=c[m+1];if(h.global&&(h.lastIndex=0),h.test(u))return f}return null}}},X1=new Wh,Gh=class{constructor(e){this.manager=e!==void 0?e:X1,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(e,t){let i=this;return new Promise(function(s,r){i.load(e,s,t,r)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}};Gh.DEFAULT_MATERIAL_NAME="__DEFAULT";var Zl=class extends Rt{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new Le(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){let t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),this.target!==void 0&&(t.object.target=this.target.uuid),t}},Ql=class extends Zl{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Rt.DEFAULT_UP),this.updateMatrix(),this.groundColor=new Le(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}},Nu=new ut,Wg=new H,Gg=new H,Xh=class{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new Pe(512,512),this.map=null,this.mapPass=null,this.matrix=new ut,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Ro,this._frameExtents=new Pe(1,1),this._viewportCount=1,this._viewports=[new Mt(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){let t=this.camera,i=this.matrix;Wg.setFromMatrixPosition(e.matrixWorld),t.position.copy(Wg),Gg.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Gg),t.updateMatrixWorld(),Nu.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(Nu),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(Nu)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let e={};return this.intensity!==1&&(e.intensity=this.intensity),this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}};var Yh=class extends Xh{constructor(){super(new Fl(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},ec=class extends Zl{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Rt.DEFAULT_UP),this.updateMatrix(),this.target=new Rt,this.shadow=new Yh}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}};var tc=class{constructor(e=!0){this.autoStart=e,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=Xg(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let e=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let t=Xg();e=(t-this.oldTime)/1e3,this.oldTime=t,this.elapsedTime+=e}return e}};function Xg(){return(typeof performance>"u"?Date:performance).now()}var op="\\[\\]\\.:\\/",Y1=new RegExp("["+op+"]","g"),ap="[^"+op+"]",K1="[^"+op.replace("\\.","")+"]",j1=/((?:WC+[\/:])*)/.source.replace("WC",ap),J1=/(WCOD+)?/.source.replace("WCOD",K1),Z1=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",ap),Q1=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",ap),eE=new RegExp("^"+j1+J1+Z1+Q1+"$"),tE=["material","materials","bones","map"],Kh=class{constructor(e,t,i){let s=i||at.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,s)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},at=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(Y1,"")}static parseTrackName(e){let t=eE.exec(e);if(t===null)throw new Error("PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);tE.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===t||a.uuid===t)return a;let d=i(a.children);if(d)return d}return null},s=i(e.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)e[t++]=i[s]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,s=t.propertyName,r=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let u=0;u<e.length;u++)if(e[u].name===c){c=u;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[s];if(o===void 0){let c=t.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",e);return}let a=this.Versioning.None;this.targetObject=e,e.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:e.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let d=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!e.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[r]!==void 0&&(r=e.morphTargetDictionary[r])}d=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(d=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(d=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[d],this.setValue=this.SetterByBindingTypeAndVersioning[d][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};at.Composite=Kh;at.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};at.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};at.prototype.GetterByBindingType=[at.prototype._getValue_direct,at.prototype._getValue_array,at.prototype._getValue_arrayElement,at.prototype._getValue_toArray];at.prototype.SetterByBindingTypeAndVersioning=[[at.prototype._setValue_direct,at.prototype._setValue_direct_setNeedsUpdate,at.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[at.prototype._setValue_array,at.prototype._setValue_array_setNeedsUpdate,at.prototype._setValue_array_setMatrixWorldNeedsUpdate],[at.prototype._setValue_arrayElement,at.prototype._setValue_arrayElement_setNeedsUpdate,at.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[at.prototype._setValue_fromArray,at.prototype._setValue_fromArray_setNeedsUpdate,at.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var iC=new Float32Array(1);var nc=class extends Nh{constructor(e=10,t=10,i=4473924,s=8947848){i=new Le(i),s=new Le(s);let r=t/2,o=e/t,a=e/2,d=[],c=[];for(let p=0,h=0,f=-a;p<=t;p++,f+=o){d.push(-a,0,f,a,0,f),d.push(f,0,-a,f,0,a);let y=p===r?i:s;y.toArray(c,h),h+=3,y.toArray(c,h),h+=3,y.toArray(c,h),h+=3,y.toArray(c,h),h+=3}let u=new kt;u.setAttribute("position",new et(d,3)),u.setAttribute("color",new et(c,3));let m=new Wl({vertexColors:!0,toneMapped:!1});super(u,m),this.type="GridHelper"}dispose(){this.geometry.dispose(),this.material.dispose()}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:jh}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=jh);var lp={community:5999871,education:3134660,commerce:16765531,entertainment:16747099,science:10181631,gallery:16739229,meeting:7066879};function xv(n){return lp[n]||5999871}function _v(n,e=857382,t=60){let i=new it(new jl(t,48),new St({color:e,roughness:1}));i.rotation.x=-Math.PI/2,n.add(i);let s=new nc(t*2,40,2572398,1450815);s.position.y=.01,n.add(s)}function wv(n){let e=new kt,t=[];for(let s=0;s<400;s++)t.push((Math.random()-.5)*300,25+Math.random()*120,(Math.random()-.5)*300);e.setAttribute("position",new et(t,3));let i=new Io({color:11191551,size:.35,transparent:!0});return n.add(new Yl(e,i)),i}function bv(n){n.add(new Ql(9417727,1708080,1.15));let e=new ec(16777215,.7);e.position.set(5,10,4),n.add(e)}function mt(n,e,t,i,s,r,o,a,d=0){let c=new it(new Is(e,t,i),new St({color:a,emissive:a,emissiveIntensity:d}));return c.position.set(s,r,o),n.add(c),c}function _n(n,e,t,i,s,r,o,a,d=20){let c=new it(new Do(e,t,i,d),new St({color:a}));return c.position.set(s,r,o),n.add(c),c}function Sv(n,e){n.background=new Le(659230),n.fog=new ko(659230,25,80),bv(n),wv(n);let t=xv(e.kind);_v(n,791330,34);let i=[],s=new it(new Do(33,33,4,48,1,!0),new St({color:t,emissive:t,emissiveIntensity:.25,transparent:!0,opacity:.28,side:gn}));s.position.y=2,n.add(s);let r=e.kind;if(r==="community"){_n(n,4,4.6,.5,0,.25,0,1713986);let o=new it(new No(1.2),new St({color:t,emissive:t,emissiveIntensity:.8,wireframe:!0}));o.position.y=3,n.add(o),i.push(a=>{o.rotation.y+=a*.6});for(let a=0;a<8;a++){let d=a/8*Math.PI*2;_n(n,.35,.45,3.2,Math.cos(d)*10,1.6,Math.sin(d)*10,2241628),mt(n,.7,.7,.7,Math.cos(d)*10,3.6,Math.sin(d)*10,t,.7)}}else if(r==="education"){mt(n,8,.4,5,0,.2,-8,1713986),mt(n,7,3,.25,0,2.4,-10.2,923696),mt(n,6.4,2.4,.1,0,2.4,-10.05,t,.5);for(let o=0;o<3;o++)for(let a=-2;a<=2;a++)mt(n,1.1,.5,.8,a*2.1,.25,-2+o*2.2,2241628);for(let o=-2;o<=2;o++)_n(n,.18,.18,4.5,o*4,2.25,8,2241628)}else if(r==="commerce"){for(let a=0;a<6;a++){let d=a/6*Math.PI*2,c=Math.cos(d)*9,u=Math.sin(d)*9;mt(n,3,2.2,2,c,1.1,u,1713986),mt(n,3.4,.25,2.4,c,2.4,u,t,.5).lookAt(0,2.4,0),mt(n,2.2,.9,.4,c*.82,.45,u*.82,2241628)}let o=new it(new zn(1.4,24,18),new St({color:t,emissive:t,emissiveIntensity:.55}));o.position.y=4,n.add(o),i.push(a=>{o.rotation.y+=a,o.position.y=4+Math.sin(Date.now()/700)*.25}),_n(n,2,2.4,.4,0,.2,0,1713986)}else if(r==="entertainment"){mt(n,10,.5,6,0,.25,-9,1713986),mt(n,10.5,4.5,.3,0,2.5,-12,923696);let o=mt(n,9.4,3.6,.15,0,2.5,-11.8,t,.9);i.push(a=>{o.material.emissiveIntensity=.6+Math.sin(Date.now()/300)*.3});for(let a=0;a<4;a++){let d=new it(new zn(.35,14,10),new St({color:[16747099,5999871,3134660,16765531][a],emissiveIntensity:.9,emissive:[16747099,5999871,3134660,16765531][a]}));n.add(d),i.push(c=>{let u=Date.now()/900+a*1.7;d.position.set(Math.cos(u)*7,4.5+Math.sin(u*1.4)*1.2,Math.sin(u)*7)})}}else if(r==="science"){_n(n,3,3.4,.5,0,.25,0,1713986);let o=new it(new Ds(2.2,.12,10,40),new St({color:t,emissive:t,emissiveIntensity:.8}));o.position.y=3,n.add(o);let a=o.clone();a.rotation.x=Math.PI/2.4,n.add(a);let d=new it(new zn(.8,18,14),new St({color:16777215,emissive:t,emissiveIntensity:1}));d.position.y=3,n.add(d),i.push(c=>{o.rotation.z+=c,a.rotation.z-=c*.7});for(let c=0;c<5;c++){let u=c/5*Math.PI*2;mt(n,1.6,1,.9,Math.cos(u)*8,.5,Math.sin(u)*8,2241628),_n(n,.22,.22,1.4,Math.cos(u)*8,1.7,Math.sin(u)*8,t)}}else{_n(n,2.4,2.8,.5,0,.25,0,1713986);for(let o=0;o<6;o++){let a=o/6*Math.PI*2,d=Math.cos(a)*11,c=Math.sin(a)*11;mt(n,2.6,1.8,.15,d,2,c,t,.35).lookAt(0,2,0),mt(n,3,2.2,.1,d,2,c,923696).lookAt(0,2,0)}}for(let o of e.layout||[])nE(n,o,t);return{update(o){for(let a of i)a(o)}}}function nE(n,e,t){let i=e.color||t||5999871;switch(e.type){case"stage":mt(n,4,.4,3,e.x,.2,e.z,1713986),mt(n,4.4,.15,3.4,e.x,.47,e.z,i,.4);break;case"seats":for(let s=-1;s<=1;s++)mt(n,.9,.45,.7,e.x+s*1.3,.23,e.z,2241628);break;case"stall":mt(n,2.4,1.8,1.6,e.x,.9,e.z,1713986),mt(n,2.8,.2,2,e.x,2,e.z,i,.5);break;case"screen":mt(n,3,2,.12,e.x,1.6,e.z,i,.7);break;case"pillar":_n(n,.25,.3,3.4,e.x,1.7,e.z,2241628),mt(n,.6,.6,.6,e.x,3.7,e.z,i,.7);break;case"plant":_n(n,.3,.4,.5,e.x,.25,e.z,2898526);{let s=new it(new zn(.55,10,8),new St({color:3120750}));s.position.set(e.x,.95,e.z),n.add(s)}break;case"light":_n(n,.08,.08,2.6,e.x,1.3,e.z,2898526);{let s=new it(new zn(.28,10,8),new St({color:i,emissive:i,emissiveIntensity:1}));s.position.set(e.x,2.8,e.z),n.add(s)}break;default:mt(n,1,1,1,e.x,.5,e.z,i,.3)}}function iE(n,e="#aac4ff"){let t=document.createElement("canvas");t.width=512,t.height=128;let i=t.getContext("2d");i.font="bold 56px system-ui, sans-serif",i.textAlign="center",i.textBaseline="middle",i.shadowColor="rgba(0,0,0,.8)",i.shadowBlur=12,i.fillStyle=e,i.fillText(n.slice(0,24),256,64);let s=new Kl(t),r=new ql(new Po({map:s,transparent:!0,depthWrite:!1}));return r.scale.set(4,1,1),r}function Mv(n,e){n.background=new Le(461590),n.fog=new ko(461590,20,90),bv(n);let t=wv(n);_v(n);let i=new it(new zn(2.2,20,20),new St({color:16765531,emissive:16765531,emissiveIntensity:1})),s=new it(new zn(1.6,20,20),new St({color:14674175,emissive:9414877,emissiveIntensity:.7}));n.add(i),n.add(s);let r=new Le(2574982),o=new Le(461590),a=0;function d(p){a+=p*.02;let h=a%(Math.PI*2);i.position.set(Math.cos(h)*70,Math.sin(h)*45,-40),s.position.set(Math.cos(h+Math.PI)*70,Math.sin(h+Math.PI)*45,-40);let f=Math.max(0,Math.sin(h));n.background.copy(o).lerp(r,f*.85),n.fog&&n.fog.color.copy(n.background),t.opacity=1-f*.9}d(0);let c=[],u=Math.max(7,e.length*2.2);e.forEach((p,h)=>{let f=h/e.length*Math.PI*2,y=Math.cos(f)*u,g=Math.sin(f)*u,v=xv(p.kind),x=new it(new Ds(1.4,.18,12,40),new St({color:v,emissive:v,emissiveIntensity:.7}));x.position.set(y,1.9,g),x.lookAt(0,1.9,0),n.add(x);let _=_n(n,1.1,1.3,.25,y,.12,g,1713986,24),b=iE(Tt(p));b.position.set(y,4.1,g),n.add(b),c.push({mesh:x,world:p})});let m=new it(new No(1),new St({color:5999871,emissive:5999871,emissiveIntensity:.9,wireframe:!0}));return m.position.y=3.2,n.add(m),{portals:c,beacon:m,update:d}}function Ev(n,e={},t){let i=e.world?"3d":"map",s=null,r=e.world||null,o=()=>{let d=Si();n.innerHTML=`
    <div class="world-app">
      <div class="wa-tabs">
        <button class="wa-tab ${i==="map"?"cur":""}" data-m="map">\u{1F5FA} ${l("2D Map")}</button>
        <button class="wa-tab ${i==="3d"?"cur":""}" data-m="3d">\u{1F30D} ${l("3D World")}</button>
      </div>
      <div class="wa-body" id="wa-body"></div>
      <p class="muted small pad">${l("Worlds render on this device. The shared directory is live in Browser; multiplayer presence comes later.")}</p>
    </div>`,n.querySelectorAll(".wa-tab").forEach(u=>u.onclick=()=>{i=u.dataset.m,r=null,s&&(s(),s=null),o()});let c=n.querySelector("#wa-body");i==="map"?a(c,d):s=sE(c,d,r),r=null},a=(d,c)=>{d.innerHTML=`<div class="wmap">
      ${c.map(u=>`
        <button class="wmap-card" data-address="${u.address}">
          <span class="wc-kind">${Kt(u.kind)}</span><b>${Tt(u)}</b>
          <span class="wc-addr">${u.address}</span>
          ${u.demo?`<span class="badge demo">${l("DEMO")}</span>`:`<span class="badge local">${l("LOCAL")}</span>`}
        </button>`).join("")}
    </div>`,d.querySelectorAll("[data-address]").forEach(u=>u.onclick=()=>{window.__omni.openAddress(u.dataset.address)})};return o(),d=>{d&&d.world&&(i="3d",r=d.world),s&&(s(),s=null),o()}}function sE(n,e,t){n.innerHTML=`
    <div class="w3d-wrap">
      <canvas class="w3d"></canvas>
      <div class="w3d-hud">
        <span class="badge demo" id="w3d-badge">${l("HUB")}</span>
        <span id="w3d-msg"></span>
      </div>
      <canvas class="w3d-minimap" width="132" height="132"></canvas>
      <div class="w3d-controls">
        <button data-dir="f">\u25B2</button>
        <div><button data-dir="l">\u25C0</button><button data-dir="b">\u25BC</button><button data-dir="r">\u25B6</button></div>
      </div>
      <p class="w3d-help muted small">${l("Drag to look around. Use the arrows or WASD to walk. Step into a portal to travel.")}</p>
    </div>`;let i=n.querySelector("canvas"),s=n.querySelector(".w3d-minimap"),r=s.getContext("2d"),o=n.querySelector("#w3d-badge"),a=n.querySelector("#w3d-msg"),d=new Hl({canvas:i,antialias:!0}),c=new Ht(70,1,.1,200);c.position.set(0,1.7,8);let u=null,m=[],p=null,h=null,f=null,y=null;function g(){u&&(u.traverse(Y=>{Y.geometry&&Y.geometry.dispose(),Y.material&&(Array.isArray(Y.material)?Y.material:[Y.material]).forEach(he=>he.dispose())}),u=null)}function v(){g(),u=new Lo,y=null;let Y=Mv(u,e);m=Y.portals,p=Y.beacon,f=Y.update||null,h=null,c.position.set(0,1.7,8),o.textContent=l("HUB")}function x(Y){g(),u=new Lo,y=Y,f=null,h=Sv(u,Y).update;let q=new it(new Ds(1.1,.15,12,36),new St({color:16777215,emissive:9417727,emissiveIntensity:.8}));q.position.set(0,1.7,12),u.add(q),m=[{mesh:q,world:null,back:!0}],p=null,c.position.set(0,1.7,17),o.textContent=Tt(Y),ba(Y.id)}if(t){let Y=e.find(he=>he.id===t);Y?x(Y):v()}else v();let _=0,b=0,A={f:!1,b:!1,l:!1,r:!1},T=(Y,he)=>{A[Y]=he};n.querySelectorAll("[data-dir]").forEach(Y=>{let he=Y.dataset.dir;Y.addEventListener("pointerdown",()=>T(he,!0)),Y.addEventListener("pointerup",()=>T(he,!1)),Y.addEventListener("pointerleave",()=>T(he,!1))});let E=Y=>M(Y,!0),w=Y=>M(Y,!1);function M(Y,he){let q={KeyW:"f",ArrowUp:"f",KeyS:"b",ArrowDown:"b",KeyA:"l",ArrowLeft:"l",KeyD:"r",ArrowRight:"r"}[Y.code];q&&(A[q]=he,Y.preventDefault())}window.addEventListener("keydown",E),window.addEventListener("keyup",w);let S=!1,k=0,N=0;i.addEventListener("pointerdown",Y=>{S=!0,k=Y.clientX,N=Y.clientY}),window.addEventListener("pointerup",()=>S=!1),i.addEventListener("pointermove",Y=>{S&&(_-=(Y.clientX-k)*.004,b=Math.max(-1.2,Math.min(1.2,b-(Y.clientY-N)*.004)),k=Y.clientX,N=Y.clientY)});let O=0,$=!0,P=new tc;function F(){let Y=n.clientWidth||600,he=Math.max(320,n.clientHeight-40)||420;d.setSize(Y,he,!1),c.aspect=Y/he,c.updateProjectionMatrix()}F(),window.addEventListener("resize",F);let W=0,I=null;function J(){let Y=s.width,he=y?30:55,q=(Y/2-8)/he,te=ge=>Y/2+ge*q,le=ge=>Y/2+ge*q;if(r.clearRect(0,0,Y,Y),r.fillStyle="rgba(8,14,30,.72)",r.beginPath(),r.arc(Y/2,Y/2,Y/2-1,0,Math.PI*2),r.fill(),r.strokeStyle="rgba(120,150,220,.35)",r.beginPath(),r.arc(Y/2,Y/2,Y/2-4,0,Math.PI*2),r.stroke(),y&&Array.isArray(y.layout)){r.fillStyle="rgba(160,190,255,.75)";for(let ge of y.layout)r.fillRect(te(ge.x)-2,le(ge.z)-2,4,4)}for(let ge of m)r.fillStyle=ge.back?"#ffffff":"#7fd4ff",r.beginPath(),r.arc(te(ge.mesh.position.x),le(ge.mesh.position.z),3.5,0,Math.PI*2),r.fill();let re=te(c.position.x),ye=le(c.position.z);r.save(),r.translate(re,ye),r.rotate(-_),r.fillStyle="#ffd25b",r.beginPath(),r.moveTo(0,-6),r.lineTo(4,5),r.lineTo(-4,5),r.closePath(),r.fill(),r.restore()}function j(){if(!$)return;O=requestAnimationFrame(j);let Y=Math.min(.05,P.getDelta());W=Math.max(0,W-Y);let he=6*Y,q=Math.sin(_),te=Math.cos(_);A.f&&(c.position.x-=q*he,c.position.z-=te*he),A.b&&(c.position.x+=q*he,c.position.z+=te*he),A.l&&(c.position.x-=te*he,c.position.z+=q*he),A.r&&(c.position.x+=te*he,c.position.z-=q*he);let le=y?30:55,re=Math.hypot(c.position.x,c.position.z);re>le&&(c.position.x*=le/re,c.position.z*=le/re),c.position.y=1.7,c.rotation.set(0,0,0),c.rotateY(_),c.rotateX(b),p&&(p.rotation.y+=Y*.6);for(let ge of m)ge.mesh.rotation.z+=Y*.4;h&&h(Y),f&&f(Y),J();let ye=null;for(let ge of m)if(c.position.distanceTo(ge.mesh.position)<2.2){ye=ge;break}if(ye!==I)if(I=ye,ye){let ge=ye.back?"":ye.world.desc||(ye.world.descKey?l(ye.world.descKey):"");a.innerHTML=`<button class="cta small" id="w3d-enter">${ye.back?l("Return to hub"):l("Enter")+" "+Tt(ye.world)}</button>`+(ge?`<p class="w3d-portal-desc muted small">${ge}</p>`:""),a.querySelector("#w3d-enter").onclick=()=>Z(ye)}else a.textContent="";d.render(u,c)}function Z(Y){W>0||(W=1,I=null,a.textContent="",Y.back?v():x(Y.world))}return j(),()=>{$=!1,cancelAnimationFrame(O),window.removeEventListener("keydown",E),window.removeEventListener("keyup",w),window.removeEventListener("resize",F),g(),d.dispose()}}Oe();qe();var oc=["spark","arena","lab","library","campus","gallery","workshop","site","web","app"],Av=n=>oc.includes(n)?Me(n):n||Me("spark");function Tv(n,e,t){let i=()=>{let o=L.get("identity",null),a=Yt(),d=a&&o&&a.handle===o.handle;if(o)n.innerHTML=`
      <div class="pad">
        <div class="id-card">
          <div class="id-avatar">${o.avatar||(o.name||"?").slice(0,1).toUpperCase()}</div>
          <h2>${o.name}</h2>
          <p class="mono">cortex://user/${o.handle}</p>
          ${d?`<p class="badge net">${l("NETWORK IDENTITY - listed in the CORTEX directory")}</p>`:`<p class="badge local">${l("LOCAL IDENTITY - this device")}</p>`}
        </div>
        <p class="muted">${d?l("Your identity and published spaces are listed in the early Network directory. The key that controls them stays on this device; full sign-in across devices comes later."):l("This identity lives only in this browser. A shared account with single sign-on across CORTEX services comes with the Identity server milestone.")}</p>
        <p class="muted small">${l("Avatar")}</p>
        <div class="row id-avatars">${oc.map(c=>`<button class="id-av ${o.avatar===c?"cur":""}" data-av="${c}">${Av(c)}</button>`).join("")}</div>
        <div class="row">
          <button class="ghost" id="id-copy">${l("Copy address")}</button>
          <button class="danger" id="id-del">${l("Delete local identity")}</button>
        </div>
      </div>`,n.querySelectorAll("[data-av]").forEach(c=>c.onclick=()=>{let u=L.get("identity",null);u&&(u.avatar=c.dataset.av,L.set("identity",u),i())}),n.querySelector("#id-copy").onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(`cortex://user/${o.handle}`),n.querySelector("#id-copy").textContent=l("Copied")},n.querySelector("#id-del").onclick=()=>{L.remove("identity"),i()};else{n.innerHTML=`
      <div class="pad">
        <h2>${l("Create your CORTEX identity")}</h2>
        <p class="muted">${l("One identity for every world and service. In this build it is saved on this device only.")}</p>
        <label>${l("Display name")}<input id="id-name" maxlength="40" placeholder="DATUM Explorer"></label>
        <label>${l("Handle (your cortex:// address)")}<input id="id-handle" maxlength="24" placeholder="explorer"></label>
        <p class="muted small">${l("Avatar")}</p>
        <div class="row id-avatars">${oc.map((u,m)=>`<button class="id-av ${m===0?"cur":""}" data-av="${u}">${Av(u)}</button>`).join("")}</div>
        <button class="cta" id="id-save">${l("Create identity")}</button>
        <p class="badge local">${l("LOCAL \u2014 no server account yet")}</p>
      </div>`;let c=oc[0];n.querySelectorAll("[data-av]").forEach(u=>u.onclick=()=>{c=u.dataset.av,n.querySelectorAll("[data-av]").forEach(m=>m.classList.toggle("cur",m===u))}),n.querySelector("#id-save").onclick=()=>{let u=n.querySelector("#id-name").value.trim(),m=n.querySelector("#id-handle").value.trim().toLowerCase().replace(/[^a-z0-9_-]/g,"");if(!u||!m){n.querySelector("#id-save").textContent=l("Name and handle are required");return}if(!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(m)){n.querySelector("#id-save").textContent=l("Handle needs 3 to 24 letters or numbers");return}L.set("identity",{name:u,handle:m,avatar:c,created:Date.now()}),Pd(u,m).then(p=>{p.ok&&(L.get("worlds",[]).forEach(h=>Tn(h)),i())}),i()}}};i();let s=L.get("identity",null),r=Yt();return s&&/^[a-z0-9][a-z0-9_-]{2,23}$/.test(s.handle||"")&&(!r||r.handle!==s.handle)&&Pd(s.name,s.handle).then(o=>{o.ok&&(L.get("worlds",[]).forEach(a=>Tn(a)),i())}),i}Oe();qe();var Cv=[{id:"community",icon:"\u{1F3DB}",nameKey:"Community space",descKey:"A gathering place with rooms and announcements."},{id:"commerce",icon:"\u{1F6CD}",nameKey:"Storefront",descKey:"A shop front for products. Trading is not enabled in this build."},{id:"education",icon:"\u{1F393}",nameKey:"Classroom",descKey:"A teaching space with a stage and seats."},{id:"gallery",icon:"\u{1F5BC}",nameKey:"Gallery",descKey:"A showroom for images and creations."},{id:"meeting",icon:"\u{1F4AC}",nameKey:"Meeting room",descKey:"A private room for your team."}],Rv=[{id:"stage",icon:"\u{1F3A4}",nameKey:"Stage"},{id:"seats",icon:"\u{1FA91}",nameKey:"Seats"},{id:"stall",icon:"\u{1F6CD}",nameKey:"Stall"},{id:"screen",icon:"\u{1F5A5}",nameKey:"Screen"},{id:"pillar",icon:"\u{1F3DB}",nameKey:"Pillar"},{id:"plant",icon:"\u{1F33F}",nameKey:"Plant"},{id:"light",icon:"\u{1F4A1}",nameKey:"Light"}],Hn=12,ac=30;function kv(n,e={},t){t.setBadge(l("QUICK BUILDER"));let i=()=>{if(e.edit)return r(e.edit);let o=L.get("worlds",[]);n.innerHTML=`
    <div class="pad">
      <h2>${l("Create a space")}</h2>
      <p class="muted">${l("Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.")}</p>
      <div class="tpl-grid">
        ${Cv.map(a=>`<button class="tpl" data-tp="${a.id}">
          <span class="tpl-icon">${a.icon}</span><b>${l(a.nameKey)}</b><p>${l(a.descKey)}</p>
        </button>`).join("")}
      </div>
      <h3>${l("Your spaces")}</h3>
      ${o.length?`<div class="mine">${o.map(a=>`
        <div class="mine-row" data-addr="${a.address}">
          <span>${Kt(a.kind)}</span><b>${a.name}</b>
          <span class="mono small">${a.address}</span>
          <span class="badge local" data-role="netstate">${l("LOCAL")}</span>
          ${Yt()?`<button class="ghost small" data-pub="${a.id}">${l("Publish")}</button>`:""}
          <button class="ghost small" data-edit="${a.id}">${l("Edit")}</button>
          <button class="ghost small" data-open="${a.address}">${l("Open")}</button>
          <button class="danger small" data-del="${a.id}">${l("Delete")}</button>
        </div>`).join("")}</div>`:`<p class="muted">${l("Nothing created yet.")}</p>`}
      <p class="muted small">${l("Visual Studio is an early top-down editor; Developer Studio (SDK/API) is a planned milestone.")}</p>
    </div>`,n.querySelectorAll("[data-tp]").forEach(a=>a.onclick=()=>s(a.dataset.tp)),n.querySelectorAll("[data-open]").forEach(a=>a.onclick=()=>window.__omni.openAddress(a.dataset.open)),n.querySelectorAll("[data-edit]").forEach(a=>a.onclick=()=>r(a.dataset.edit)),n.querySelectorAll("[data-del]").forEach(a=>a.onclick=()=>{if(!confirm(l("Delete this space and its layout?")))return;let d=o.find(c=>c.id===a.dataset.del);d&&Yt()&&so(d.address),jf(a.dataset.del),i()}),n.querySelectorAll("[data-pub]").forEach(a=>a.onclick=async()=>{let d=o.find(h=>h.id===a.dataset.pub);if(!d)return;let c=n.querySelector(`[data-addr="${d.address}"]`),u=c&&c.querySelector('[data-role="netstate"]'),m=u&&u.dataset.pub==="1";a.disabled=!0;let p=m?await so(d.address):await Tn(d);if(a.disabled=!1,p.ok){i();return}u&&(u.textContent=m?l("NETWORK"):l("LOCAL"))}),Yt()&&o.length&&Js().then(a=>{if(!a)return;let d=Yt();for(let c of o){let u=n.querySelector(`[data-addr="${c.address}"]`);if(!u)continue;let m=u.querySelector('[data-role="netstate"]'),p=a.find(h=>h.address===c.address);if(p){m.className="badge net",m.dataset.pub="1",m.textContent=l("NETWORK")+" \xB7 "+(p.visits||0)+" "+l("visits");let h=u.querySelector("[data-pub]");h&&(h.textContent=l("Unpublish"))}else m.className="badge local",m.dataset.pub="",m.textContent=l("LOCAL")}})},s=o=>{let a=Cv.find(d=>d.id===o);n.innerHTML=`
    <div class="pad">
      <h2>${a.icon} ${l(a.nameKey)}</h2>
      <label>${l("Name your space")}<input id="cw-name" maxlength="40"></label>
      <div class="row">
        <button class="cta" id="cw-create">${l("Create")}</button>
        <button class="ghost" id="cw-back">${l("Back")}</button>
      </div>
    </div>`,n.querySelector("#cw-back").onclick=()=>{e.edit=null,i()},n.querySelector("#cw-create").onclick=()=>{let d=n.querySelector("#cw-name").value.trim();if(!d){n.querySelector("#cw-create").textContent=l("A name is required");return}let c=wa({name:d,template:o});n.innerHTML=`<div class="pad">
        <h2>\u2705 ${l("Space created")}</h2>
        <p class="mono">${c.address}</p>
        <p class="badge local" id="cw-badge">${Yt()?l("Publishing to the Network..."):l("LOCAL \u2014 saved on this device")}</p>
        <div class="row">
          <button class="cta" id="cw-edit">${l("Build it in Visual Studio")}</button>
          <button class="ghost" id="cw-more">${l("Create another")}</button>
        </div>
      </div>`,Yt()&&Tn(c).then(u=>{let m=n.querySelector("#cw-badge");m&&(u.ok?(m.className="badge net",m.textContent=l("NETWORK - listed in the shared directory")):m.textContent=l("Saved on this device; network publish will retry on the next edit."))}),n.querySelector("#cw-edit").onclick=()=>r(c.id),n.querySelector("#cw-more").onclick=()=>{e.edit=null,i()}}},r=o=>{let a=Id(o);if(!a)return e.edit=null,i();let d=[...a.layout||[]],c="stage",u=!1,m="#"+(lp[a.kind]||5999871).toString(16).padStart(6,"0");t.setBadge(l("VISUAL STUDIO")),n.innerHTML=`
    <div class="pad vs">
      <h2>\u{1F6E0} ${a.name}</h2>
      <label>${l("Name")}<input id="vs-name" maxlength="40" value="${a.name.replace(/"/g,"&quot;")}"></label>
      <label>${l("Description")}<input id="vs-desc" maxlength="120" value="${(a.desc||"").replace(/"/g,"&quot;")}" placeholder="${l("What is this space about?")}"></label>
      <div class="vs-tools">
        ${Rv.map(b=>`<button class="vs-tool" data-tool="${b.id}" title="${l(b.nameKey)}">${b.icon}</button>`).join("")}
        <button class="vs-tool" data-erase="1" title="${l("Erase")}">\u{1F9FD}</button>
        <input type="color" id="vs-color" value="${m}" title="${l("Accent color")}">
      </div>
      <canvas id="vs-canvas" class="vs-canvas" width="480" height="480"></canvas>
      <div class="row">
        <button class="cta small" id="vs-save">${l("Save layout")}</button>
        <button class="ghost small" id="vs-clear">${l("Clear all")}</button>
        <button class="ghost small" id="vs-view">\u{1F30D} ${l("View in 3D")}</button>
        <button class="ghost small" id="vs-back">${l("Back")}</button>
      </div>
      <p class="muted small" id="vs-count"></p>
    </div>`;let p=n.querySelector("#vs-canvas"),h=p.getContext("2d"),f=p.width/Hn,y=b=>(b+.5)/Hn*ac-ac/2,g=b=>Math.floor((b+ac/2)/ac*Hn);function v(){h.fillStyle="#0b1226",h.fillRect(0,0,p.width,p.height),h.strokeStyle="rgba(120,150,220,.18)";for(let b=0;b<=Hn;b++)h.beginPath(),h.moveTo(b*f,0),h.lineTo(b*f,p.height),h.stroke(),h.beginPath(),h.moveTo(0,b*f),h.lineTo(p.width,b*f),h.stroke();for(let b of d){let A=g(b.x),T=g(b.z);h.fillStyle=b.color||m,h.globalAlpha=.85,h.fillRect(A*f+3,T*f+3,f-6,f-6),h.globalAlpha=1,h.font=`${f*.55}px serif`,h.textAlign="center",h.textBaseline="middle";let E=Rv.find(w=>w.id===b.type);h.fillText(E?E.icon:"\u25A6",A*f+f/2,T*f+f/2+1)}n.querySelector("#vs-count").textContent=d.length+" "+l("objects placed")}v(),n.querySelectorAll("[data-tool]").forEach(b=>b.onclick=()=>{c=b.dataset.tool,u=!1,n.querySelectorAll(".vs-tool").forEach(A=>A.classList.remove("cur")),b.classList.add("cur")}),n.querySelector("[data-erase]").onclick=b=>{u=!0,n.querySelectorAll(".vs-tool").forEach(A=>A.classList.remove("cur")),b.target.classList.add("cur")},n.querySelector(`[data-tool="${c}"]`).classList.add("cur"),n.querySelector("#vs-color").oninput=b=>{m=b.target.value};let x=-1;p.addEventListener("pointerdown",b=>{let A=p.getBoundingClientRect(),T=Math.floor((b.clientX-A.left)/A.width*Hn),E=Math.floor((b.clientY-A.top)/A.height*Hn),w=y(T),M=y(E),S=d.findIndex(O=>g(O.x)===T&&g(O.z)===E);u?S>=0&&d.splice(S,1):S>=0?x=S:(d.push({type:c,x:w,z:M,color:m}),x=d.length-1),v();let k=O=>{if(x<0)return;let $=Math.floor((O.clientX-A.left)/A.width*Hn),P=Math.floor((O.clientY-A.top)/A.height*Hn);$<0||P<0||$>=Hn||P>=Hn||(d[x].x=y($),d[x].z=y(P),v())},N=()=>{x=-1,window.removeEventListener("pointermove",k),window.removeEventListener("pointerup",N)};window.addEventListener("pointermove",k),window.addEventListener("pointerup",N)}),n.querySelector("#vs-save").onclick=()=>{let b=n.querySelector("#vs-name").value.trim()||a.name,A=n.querySelector("#vs-desc").value.trim();Dd(a.id,{layout:d,name:b,desc:A}),_(b,A),n.querySelector("#vs-save").textContent=l("Saved")},n.querySelector("#vs-clear").onclick=()=>{d=[],v()},n.querySelector("#vs-view").onclick=()=>{let b=n.querySelector("#vs-name").value.trim()||a.name,A=n.querySelector("#vs-desc").value.trim();Dd(a.id,{layout:d,name:b,desc:A}),window.__omni.wm.openApp("world",{params:{world:a.id}})};let _=(b,A)=>{if(!Yt())return;let T=n.querySelector("#vs-count");Tn({...a,name:b,desc:A}).then(E=>{T&&(T.textContent+=E.ok?" \xB7 "+l("Synced to the network"):" \xB7 "+l("Saved on this device"))})};n.querySelector("#vs-back").onclick=()=>{e.edit=null,t.setBadge(l("QUICK BUILDER")),i()}};return i(),o=>{e={...e,...o||{}},i()}}Oe();qe();var Lv=[{id:"tpl-stage",mark:"stage",nameKey:"Event Stage",price:"Free",kind:"entertainment"},{id:"tpl-office",mark:"office",nameKey:"Office Hub",price:"Free",kind:"community"},{id:"tpl-lab",mark:"lab",nameKey:"Science Lab",price:"Free",kind:"science"},{id:"tpl-gallery",mark:"gallery",nameKey:"Gallery",price:"Free",kind:"commerce"},{id:"tpl-library",mark:"library",nameKey:"Library",price:"Free",kind:"education"},{id:"tpl-workshop",mark:"workshop",nameKey:"Workshop",price:"Free",kind:"science"},{id:"tpl-arena",mark:"arena",nameKey:"Game Arena",price:"Creator Pro",kind:"entertainment",locked:!0},{id:"tpl-campus",mark:"campus",nameKey:"Full Campus",price:"Business",kind:"education",locked:!0}],rE=[{id:"free",nameKey:"Free",descKey:"Account, exploration, basic creation, community."},{id:"pro",nameKey:"Creator Pro",descKey:"Advanced tools, larger spaces, statistics."},{id:"biz",nameKey:"Business",descKey:"Team management, brand identity, advanced tools."},{id:"ent",nameKey:"Enterprise",descKey:"Extended administration, integrations, institutional support."}];function Pv(n){let e=()=>{n.innerHTML=`
    <div class="pad">
      <div class="banner demo-banner">\u{1F6A7} ${l("Design preview \u2014 payments are not enabled and nothing is charged.")}</div>
      <h2>${l("Templates")}</h2>
      <div class="tpl-grid">
        ${Lv.map(t=>`<div class="tpl">
          <span class="tpl-icon">${Me(t.mark)}</span><b>${l(t.nameKey)}</b>
          <p><span class="badge ${t.locked?"plan":"free"}">${t.locked?l("Plan")+": "+t.price:l("Free")}</span></p>
          <button class="${t.locked?"ghost":"cta"} small" data-it="${t.id}" ${t.locked?"disabled":""}>
            ${t.locked?l("Not available yet"):l("Use in Creator")}
          </button>
        </div>`).join("")}
      </div>
      <h2>${l("Freemium plans")}</h2>
      <p class="muted small">${l("The free tier will always include basic access. Paid plans buy extra tools and resources, never basic access.")}</p>
      <div class="plans">
        ${rE.map((t,i)=>`<div class="plan-card ${i===0?"cur":""}">
          <h3>${l(t.nameKey)}</h3><p>${l(t.descKey)}</p>
          ${i===0?`<span class="badge free">${l("Active in this build")}</span>`:`<span class="badge plan">${l("Not enabled")}</span>`}
        </div>`).join("")}
      </div>
    </div>`,n.querySelectorAll("[data-it]:not([disabled])").forEach(t=>t.onclick=()=>{let i=Lv.find(r=>r.id===t.dataset.it),s=wa({name:l(i.nameKey),nameKey:i.nameKey,template:i.kind});window.__omni.openAddress(s.address)})};return e(),e}Oe();qe();Oe();var Dv=()=>window.OmniNative||null,zi=(n,...e)=>{try{let t=Dv();return t&&typeof t[n]=="function"?t[n](...e):void 0}catch{return}},lc=n=>{let e=Dv();return!!(e&&typeof e[n]=="function")};function cc(){let n=[],e=typeof Notification<"u";n.push({id:"notif",label:l("Notifications"),why:l("Show alerts from CORTEX on this device."),state:()=>e?Notification.permission==="granted"?"on":Notification.permission==="denied"?"denied":"off":"na",ask:async()=>{if(e)try{await Notification.requestPermission()}catch{}},settings:()=>lc("openAppSettings")?zi("openAppSettings"):!1,hint:l("Blocked. Open the site or app settings and allow notifications, then tap Retry.")}),It()&&lc("listNotifications")&&n.push({id:"nacc",label:l("Notification access"),why:l("Read your phone notifications in the CORTEX notification panel."),state:()=>zi("hasNotificationAccess")?"on":"off",ask:()=>zi("requestNotificationAccess"),settings:()=>zi("requestNotificationAccess"),hint:l("Turn on CORTEX in the Notification access screen, then come back.")}),It()&&lo()?n.push({id:"files",label:l("All files access"),why:l("Browse phone storage in Files."),state:()=>Ta()?"on":"off",ask:()=>co(),settings:()=>co(),hint:l("Allow access to manage all files for CORTEX, then come back.")}):n.push({id:"files",label:l("Files and photos"),why:l("The browser file picker asks each time you pick a file or photo. No permanent permission is needed."),state:()=>"always",ask:()=>{},settings:()=>!1,hint:""}),It()&&n.push({id:"home",label:l("Default home app"),why:l("Use CORTEX as your phone home screen."),state:()=>Ea()?"on":"off",ask:()=>ao(),settings:()=>ao(),hint:l("Choose CORTEX in the Home app screen, then come back.")});let t={},i=o=>{try{navigator.permissions&&!t[o]&&(t[o]="off",navigator.permissions.query({name:o}).then(a=>{let d=()=>{t[o]=a.state==="granted"?"on":a.state==="denied"?"denied":"off"};d(),a.onchange=d}).catch(()=>{t[o]="unk"}))}catch{}return t[o]||"off"},s=o=>{let a=zi("permState",o);return a==="on"||a==="denied"||a==="off"?a:"na"},r=(o,a,d,c,u,m)=>{let p=It();n.push({id:o,label:a,why:d,state:()=>p?lc("permState")?s(u):"na":c?i(c)==="unk"?"off":i(c):"na",ask:async()=>{if(p)zi("requestPerm",u);else if(m)try{await m()}catch{}},settings:()=>p?lc("openPermSettings")?zi("openPermSettings",u):zi("openAppSettings"):!1,hint:l("Blocked. Open the site or app settings, allow it, then tap Retry.")})};return r("cam",l("Camera"),l("Take photos and scan with the camera."),"camera","camera",async()=>{(await navigator.mediaDevices.getUserMedia({video:!0})).getTracks().forEach(a=>a.stop())}),r("mic",l("Microphone"),l("Record audio and voice."),"microphone","microphone",async()=>{(await navigator.mediaDevices.getUserMedia({audio:!0})).getTracks().forEach(a=>a.stop())}),r("loc",l("Location"),l("Use your location for maps and weather."),"geolocation","location",()=>new Promise(o=>navigator.geolocation.getCurrentPosition(o,o))),It()&&(r("contacts",l("Contacts"),l("Pick people from your contacts."),null,"contacts"),r("overlay",l("Display over other apps"),l("Show floating panels above other apps."),null,"overlay"),r("battery",l("Battery optimization"),l("Keep CORTEX running in the background."),null,"battery"),r("usage",l("Usage access"),l("Show app usage and screen time."),null,"usage")),n}var Iv=()=>({on:[l("ON"),"ok"],off:[l("OFF"),"off"],denied:[l("BLOCKED"),"off"],na:[l("NOT SUPPORTED"),"na"],always:[l("NO PERMISSION NEEDED"),"ok"]});function Nv(n){let e=!1,t=!1,i=0,s=0,r="",o=()=>cc().map(p=>p.id+":"+p.state()).join("|"),a=()=>{if(!n.isConnected)return;let p=o();p!==r&&(r=p,n.innerHTML=cc().map(h=>{let f=h.state(),[y,g]=Iv()[f]||Iv().off,v=f==="on"||f==="always"||f==="na"?"":`<button class="cta small" data-pg="${h.id}">${f==="denied"?l("Retry"):l("Allow")}</button> ${f==="denied"?`<button class="ghost small" data-ps="${h.id}">${l("Open settings")}</button>`:""}`;return`<div class="perm-row"><div class="perm-t"><b>${h.label}</b><span class="perm-b ${g}">${y}</span></div><p class="muted small">${h.why}</p>${f==="denied"?`<p class="small perm-hint">${h.hint}</p>`:""}${v}</div>`}).join(""),n.querySelectorAll("[data-pg]").forEach(h=>h.onclick=async()=>{let f=cc().find(y=>y.id===h.dataset.pg);f&&(await f.ask(),setTimeout(d,400),setTimeout(d,2500))}),n.querySelectorAll("[data-ps]").forEach(h=>h.onclick=()=>{let f=cc().find(y=>y.id===h.dataset.ps);f&&f.settings(),setTimeout(d,1500)}))},d=()=>{if(e){t=!0;return}clearTimeout(i),i=setTimeout(()=>{e||a()},150)},c=()=>{e=!0,clearTimeout(i),clearTimeout(s),s=setTimeout(()=>{e=!1,t&&(t=!1,d())},4e3)},u=()=>{e=!1,clearTimeout(s),t&&(t=!1,d())};n.addEventListener("pointerdown",c,!0),n.addEventListener("mousedown",c,!0),window.addEventListener("pointerup",u,!0),window.addEventListener("pointercancel",u,!0),window.addEventListener("mouseup",u,!0),a();let m=()=>{n.isConnected?d():(document.removeEventListener("visibilitychange",m),window.removeEventListener("focus",m))};return document.addEventListener("visibilitychange",m),window.addEventListener("focus",m),a}Oe();qe();js();var oE=()=>{try{return matchMedia("(display-mode: standalone)").matches||!!window.OmniNative}catch{return!1}};function cp(){let n=L.get("lockScreen",null);return n===null?oE():!!n}function dp(n){if(document.getElementById("lockscreen")||!n&&(!cp()||location.hash.length>2||document.body.dataset.ui==="desktop"||document.body.classList.contains("tv")||sessionStorage.getItem("omni.unlocked")))return;let e=(()=>{try{return[Jn()]}catch{return[]}})(),t=document.createElement("div");t.id="lockscreen",t.innerHTML=`<div class="lk-top"><span class="lk-bat"></span></div><div class="lk-mid"><div class="lk-time"></div><div class="lk-date"></div><div class="lk-n"></div></div><div class="lk-hint"><span class="lk-bar"></span><p>${l("Swipe up to unlock")}</p><button class="lk-btn" type="button">${l("Unlock")}</button></div>`;let i=null,s=()=>{let u=new Date;t.querySelector(".lk-time").textContent=u.toLocaleTimeString(e,{hour:"2-digit",minute:"2-digit",hour12:!1}),t.querySelector(".lk-date").textContent=u.toLocaleDateString(e,{weekday:"long",day:"numeric",month:"long"});let m=rs().filter(p=>!p.read).length;t.querySelector(".lk-n").textContent=m?`\u{1F514} ${m}`:"",t.querySelector(".lk-bat").textContent=i?Math.round(i.level*100)+"%"+(i.charging?" \u26A1":""):""};try{navigator.getBattery&&navigator.getBattery().then(u=>{i=u,s()}).catch(()=>{})}catch{}s();let r=setInterval(s,5e3),o=null,a=0,d=()=>{clearInterval(r),sessionStorage.setItem("omni.unlocked","1"),t.style.transition="transform .3s ease, opacity .3s",t.style.transform="translateY(-100%)",t.style.opacity="0",setTimeout(()=>t.remove(),320)};t.addEventListener("pointerdown",u=>{o=u.clientY,a=0}),t.addEventListener("pointermove",u=>{o!=null&&(a=Math.min(0,u.clientY-o),t.style.transition="none",t.style.transform=`translateY(${a}px)`)});let c=()=>{o!=null&&(o=null,a<-90?d():(t.style.transition="transform .25s",t.style.transform=""))};t.addEventListener("pointerup",c),t.addEventListener("pointercancel",c),t.querySelector(".lk-btn").onclick=d,t.addEventListener("keydown",u=>{(u.key==="Enter"||u.key===" ")&&d()}),document.body.appendChild(t),t.querySelector(".lk-btn").focus({preventScroll:!0})}window.__omniLock=()=>{sessionStorage.removeItem("omni.unlocked"),dp(!0)};var Wn=null;function cE(n){return ka(n.id,90,160)}function dE(n){return`<div class="ph-ed"><div class="ph-prev" id="ph-prev"></div><div class="ph-ctl">
    <div class="row">${[["cover","Fill"],["contain","Fit"]].map(([e,t])=>`<button class="chip ${n.fit===e?"cur":""}" data-fit="${e}">${l(t)}</button>`).join("")}</div>
    <label class="muted small">${l("Zoom")}<input type="range" id="ph-zoom" min="100" max="300" value="${n.zoom}"></label>
    <label class="muted small">${l("Left / right")}<input type="range" id="ph-x" min="0" max="100" value="${n.x}"></label>
    <label class="muted small">${l("Up / down")}<input type="range" id="ph-y" min="0" max="100" value="${n.y}"></label>
    <button class="cta small" id="ph-home">${l("Use as home wallpaper")}</button>
    <p class="muted small">${l("Use on page")}</p>
    <div class="row">${[0,1,2,3,4,5].map(e=>`<button class="chip ${(L.get("pageWallMap",{})||{})[e]==="my:"+n.id?"cur":""}" data-pp="${e}">${e+1}</button>`).join("")}</div>
    <button class="ghost small" id="ph-del">${l("Delete this photo")}</button></div></div>`}var zv=["#10b981","#f5c542","#2fd4c4","#5b8cff","#9b5bff","#ff8a5b"],uE=[["emerald","Emerald Gold","#10b981,#f5c542"],["glass","Aurora Glass","#274a86,#14c8b4"],["neon","Midnight Neon","#8a2bff,#ff2e93"],["frost","Light Frost","#cfe0ff,#bff5ea"],["sunset","Sunset","#ff7a45,#c2185b"],["forest","Forest","#1f8a5b,#0b3d2e"],["ocean","Ocean","#0a6cff,#00d4ff"],["amoled","AMOLED Black","#000000,#1a1a1a"],["sakura","Sakura","#ff8fb8,#b86bff"],["crimson","Crimson Arena","#ff2d55,#5a0a1c"],["gold","Royal Gold","#ffcf4d,#6a4a00"],["mint","Mint Fresh","#2fe0b4,#0b8fd6"],["lavender","Lavender","#b9a2ff,#6a4bd8"],["graphite","Graphite","#5a6275,#1b1f2a"],["cyber","Cyber Yellow","#fff200,#1a1a00"],["desert","Desert Sand","#e0a85a,#6a3a0a"],["arctic","Arctic Blue","#bfe6ff,#3a86c8"]];function Hv(n){let e=()=>{let t=L.get("accent",zv[0]),i=L.get("wallpaper","aurora"),s=L.get("uiMode","auto"),r=L.get("theme","emerald"),o=L.get("startApp","home"),a=["home",...Object.keys(window.__omni.APPS).filter(w=>w!=="home"&&w!=="about")],d=L.get("favApps",["browser","world","files","creator","market","identity"]);n.innerHTML=`
    <div class="pad">
      <h2>${l("Settings")}</h2>
      <h3>${l("Language")}</h3>
      <button class="ghost" id="st-lang"><b class="lang-glyph">A<small>\u6587</small></b> ${l("Change language")}</button>
      <h3>${l("Home screen")}</h3>
      <p class="muted small">${l("Choose the style of the home screen and which app opens first.")}</p>
      <div class="row">${uE.map(([w,M,S])=>`<button class="chip ${w===r?"cur":""}" data-theme="${w}"><i class="chip-dot" style="background:linear-gradient(135deg,${S.split(",")[0]},${S.split(",")[1]})"></i>${l(M)}</button>`).join("")}</div>
      <label class="muted small" style="display:block;margin-top:10px">${l("Open at start")}
        <select id="st-start" class="start-sel">${a.map(w=>`<option value="${w}" ${w===o?"selected":""}>${w==="home"?l("Home screen"):l(window.__omni.APPS[w].nameKey)}</option>`).join("")}</select></label>
      <h3>${l("Interface")}</h3>
      <p class="muted small">${l("Desktop mode has movable windows, a Start menu and keyboard shortcuts. Phone mode has full-screen apps and an app switcher. CORTEX is a web OS in your browser, not a native operating system.")}</p>
      <div class="row">${[["auto","Auto"],["desktop","Desktop"],["phone","Phone"],["tv","TV"]].map(([w,M])=>`<button class="chip ${w===s?"cur":""}" data-ui="${w}">${l(M)}</button>`).join("")}</div>
      <p class="muted small">${l("Desktop style")}</p>
      <div class="row">${[["classic","Classic"],["orbit","Orbit"],["lanes","Lanes"],["deck","Deck"],["mosaic","Mosaic"],["carousel","Carousel"],["panels","Panels"]].map(([w,M])=>`<button class="chip ${w===L.get("deskMode","classic")?"cur":""}" data-dk="${w}">${l(M)}</button>`).join("")}</div>
      <p class="muted small">${l("Orbit: floating cards on an endless canvas. Lanes: windows in horizontal lanes. Deck: a hand of cards. Applies in desktop mode.")}</p>
      <p class="muted small">${l("Shortcuts: Ctrl+K Start and search, Alt+W close window, Alt+Q next window, double-click a title bar to maximize.")}</p>
      ${It()?`<button class="ghost" id="st-homeapp">${l("Set CORTEX as the default home app")}</button>
        <p class="muted small">${Ea()?l("CORTEX is running as a launcher shell."):l("Opens Android settings so you can choose CORTEX as the home app.")}</p>`:""}
      <h3>${l("Apps layout")}</h3>
      <p class="muted small">${l("Choose how your phone apps are arranged on the home screen.")}</p>
      <div class="row">${[["all","All apps on home"],["picked","Only my picked apps"],["drawer","Drawer only"]].map(([w,M])=>`<button class="chip ${w===L.get("appsLayout","all")?"cur":""}" data-al="${w}">${l(M)}</button>`).join("")}</div>
      <p class="muted small">${l("Dock position")}</p>
      <div class="row">${[["bottom","Bottom"],["top","Top"]].map(([w,M])=>`<button class="chip ${w===L.get("dockPos","bottom")?"cur":""}" data-dp="${w}">${l(M)}</button>`).join("")}</div>
      <h3>${l("Home scroll")}</h3>
      <p class="muted small">${l("Scroll your apps up and down, or swipe sideways between pages.")}</p>
      <div class="row">${[["vertical","Vertical"],["pages","Horizontal pages"]].map(([w,M])=>`<button class="chip ${w===L.get("homeScroll","vertical")?"cur":""}" data-hsc="${w}">${l(M)}</button>`).join("")}</div>
      <p class="muted small">${l("Page effect")}</p>
      <div class="row">${Mm.map(([w,M])=>`<button class="chip ${w===L.get("pageEffect","slide")?"cur":""}" data-pe="${w}">${l(M)}</button>`).join("")}</div>
      <p class="muted small">${l("Icon size")}</p>
      <div class="row">${[["s","Small"],["m","Medium"],["l","Large"]].map(([w,M])=>`<button class="chip ${w===L.get("pgSize","m")?"cur":""}" data-pgz="${w}">${l(M)}</button>`).join("")}</div>
      <p class="muted small">${l("Columns")}</p>
      <div class="row">${[3,4,5,6].map(w=>`<button class="chip ${w===L.get("pgCols",4)?"cur":""}" data-pgc="${w}">${w}</button>`).join("")}</div>
      <p class="muted small">${l("Rows per page")}</p>
      <div class="row">${["auto",4,5,6,7,8].map(w=>`<button class="chip ${String(w)===String(L.get("pgRows","auto"))?"cur":""}" data-pgr="${w}">${w==="auto"?l("Auto (fill screen)"):w}</button>`).join("")}</div>
      <p class="muted small">${l("Changing backgrounds")}</p>
      <div class="row">${[["same","Off"],["perpage","Different on each page"],["custom","My choice per page"],["auto","Slideshow"]].map(([w,M])=>`<button class="chip ${w===L.get("pageWall","same")?"cur":""}" data-pw="${w}">${l(M)}</button>`).join("")}</div>
      <div class="row">${[8,15,30,60].map(w=>`<button class="chip ${w===L.get("pageWallSec",15)?"cur":""}" data-ps="${w}">${w} ${l("sec")}</button>`).join("")}</div>
      <h3>${l("My photos as wallpaper")}</h3>
      <p class="muted small">${l("Pick photos from your phone gallery. They stay on this device. Tap a photo to adjust it and choose where to use it.")}</p>
      <div class="row">${ls().map(w=>`<span class="mw"><button class="wall-th ${Wn===w.id?"cur":""}" data-ph="${w.id}"></button></span>`).join("")}${ms({id:"st-mywall",label:l("Add photos"),accept:"image/*",multiple:!0,icon:"plus"})}${window.OmniNative&&(window.OmniNative.pickImage||window.OmniNative.getSystemWallpaper)?`<button class="chip" id="ph-native">${l("Pick from gallery")}</button>`:""}</div>
      <div class="at-chips" id="ph-chips"></div>
      <div class="row"><input id="ph-url" class="ph-url" dir="ltr" placeholder="https://... ${l("image link")}"><button class="ghost small" id="ph-url-go">${l("Use link")}</button></div><p class="muted small" id="ph-msg"></p>
      ${Wn&&uo(Wn)?dE(uo(Wn)):""}
      <div class="row"><button class="ghost small" id="ph-reset">${l("Reset to default wallpaper")}</button>${ls().length?`<button class="ghost small" id="ph-clear">${l("Delete all my photos")}</button>`:""}</div>
      <h3>${l("Pinned sites")}</h3>
      <p class="muted small">${l("Pinned sites appear as icons on your home screen. CORTEX cannot read the pins or bookmarks inside Chrome, Firefox or other browsers. Export your bookmarks from that browser and import the file here, paste links, or add a site by address.")}</p>
      <div class="row"><input id="ps-url" placeholder="${l("Site address, for example youm7.com")}" autocomplete="off"><button class="cta small" id="ps-add">${l("Pin")}</button></div>
      <div class="row">${ms({id:"ps-file",label:l("Import bookmarks file"),accept:".html,.htm,.txt,text/html,text/plain"})}</div>
      <div class="at-chips" id="ps-chips"></div>
      <textarea id="ps-paste" rows="3" placeholder="${l("Or paste links here, one per line")}"></textarea>
      <div class="row"><button class="ghost small" id="ps-imp">${l("Import pasted links")}</button> <span class="muted small" id="ps-msg"></span></div>
      <div class="ps-list">${kn().map((w,M)=>`<div class="ps-it"><b></b><span class="mono small"></span><u data-pr="${M}">\u2715</u></div>`).join("")}</div>
      <h3>${l("Volume panel")}</h3>
      <p class="muted small">${l("The look of the panel that appears when you change the volume. It follows the home screen style.")}</p>
      <div class="row">${[["pill","Pill"],["side","Side bar"],["ring","Ring"]].map(([w,M])=>`<button class="chip ${w===L.get("volstyle","pill")?"cur":""}" data-vs="${w}">${l(M)}</button>`).join("")}<button class="ghost small" id="st-volprev">${l("Preview")}</button></div>
      <h3>${l("Accent color")}</h3>
      <div class="row">${zv.map(w=>`<button class="swatch ${w===t?"cur":""}" style="--sw:${w}" data-c="${w}"></button>`).join("")}</div>
      <h3>${l("Wallpaper")}</h3>
      <div class="row"><button class="chip ${i==="aurora"||!Rn(i)?"cur":""}" data-w="aurora">${l("Theme default")}</button></div>
      ${[...new Set(cs.map(w=>w[2]))].map(w=>`<div class="wall-cat">${l(w)}</div><div class="wall-grid">${cs.filter(M=>M[2]===w).map(([M,S])=>`<button class="wall-th ${M===i?"cur":""}" data-w="${M}"><span>${l(S)}</span></button>`).join("")}</div>`).join("")}
      <h3>${l("Icon shape")}</h3>
      <div class="row">${[["auto","Theme default"],["circle","Circle"],["squircle","Squircle"],["square","Square"],["leaf","Leaf"],["hex","Hexagon"]].map(([w,M])=>`<button class="chip ${w===L.get("iconShape","auto")?"cur":""}" data-is="${w}">${l(M)}</button>`).join("")}</div>
      <h3>${l("TV hero panel")}</h3>
      <div class="row">${[["gradient","Gradient"],["pitch","Match night pitch"],["arena","Arena (red and white)"],["victory","Victory rays"],["nebula","Nebula"],["city-night","City night"],["mount-dusk","Mountains dusk"]].map(([w,M])=>`<button class="chip ${w===L.get("heroStyle","gradient")?"cur":""}" data-hs="${w}">${l(M)}</button>`).join("")}</div>
      <h3>${l("App")}</h3>
      <p class="muted small">${l("CORTEX works offline: the apps you opened and your language stay available without a connection.")}</p>
      <button class="ghost" id="st-install" ${Vv()?"":"disabled"}>${l("Install as an app")}</button>
      <p class="muted small" id="st-install-note">${hE()}</p>
      <h3>${l("Permissions")}</h3>
      <div id="st-perms"></div>
      <h3>${l("Favorite apps")}</h3>
      <div class="fav-edit">
        ${Object.entries(window.__omni.APPS).map(([w,M])=>`
          <label class="fav-row"><input type="checkbox" data-fav="${w}" ${d.includes(w)?"checked":""}> ${Ke(w,"mini")} ${l(M.nameKey)}</label>
        `).join("")}
      </div>
      ${Qn().length?`<h3>${l("Hidden apps")}</h3>
      <p class="muted small">${l("These apps were removed from the home screen. They are still in the app list and in search.")}</p>
      <div class="row">${Qn().map(w=>window.__omni.APPS[w]?`<button class="chip" data-showapp="${w}">${l(window.__omni.APPS[w].nameKey)} \xB7 ${l("Restore")}</button>`:"").join("")}</div>`:""}
      <h3>${l("Lock screen")}</h3>
      <p class="muted small">${l("Show the lock screen when the app starts.")}</p>
      <label class="fav-row"><input type="checkbox" id="st-lock" ${cp()?"checked":""}> ${l("Lock screen")}</label>
      <button class="ghost small" id="st-lock-now">${l("Lock now")}</button>
      <h3>${l("Account")}</h3>
      <p class="muted small">${l("Sign in to your DATUM account.")}</p>
      <button class="cta small" id="st-signin">${l("Sign in")}</button>
      <h3>${l("Data")}</h3>
      <p class="muted small">${l("All CORTEX data in this build is stored in this browser only.")}</p>
      <button class="danger" id="st-reset">${l("Erase all local CORTEX data")}</button>
    </div>`,Nv(n.querySelector("#st-perms"));{let w=n.querySelector("#st-lock");w&&(w.onchange=()=>L.set("lockScreen",w.checked));let M=n.querySelector("#st-lock-now");M&&(M.onclick=()=>window.__omniLock&&window.__omniLock())}{let w=n.querySelector("#st-signin");w&&(w.onclick=()=>{try{window.AethonAuth.open()}catch{}})}n.querySelector("#st-lang").onclick=()=>{document.getElementById("lang-modal").hidden=!1},n.querySelectorAll("[data-theme]").forEach(w=>w.onclick=()=>{L.set("theme",w.dataset.theme),L.set("accent",""),document.dispatchEvent(new CustomEvent("omni:theme")),e()}),n.querySelectorAll("[data-al]").forEach(w=>w.onclick=()=>{L.set("appsLayout",w.dataset.al),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),e()}),n.querySelectorAll("[data-dp]").forEach(w=>w.onclick=()=>{L.set("dockPos",w.dataset.dp),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),e()}),n.querySelectorAll("[data-vs]").forEach(w=>w.onclick=()=>{L.set("volstyle",w.dataset.vs),e(),Promise.resolve().then(()=>(dc(),vp)).then(M=>M.showVolume(.6))}),n.querySelector("#st-volprev").onclick=()=>Promise.resolve().then(()=>(dc(),vp)).then(w=>w.showVolume(.6)),n.querySelectorAll("[data-dk]").forEach(w=>w.onclick=()=>{L.set("deskMode",w.dataset.dk),document.dispatchEvent(new CustomEvent("omni:ui"))}),n.querySelectorAll("[data-ui]").forEach(w=>w.onclick=()=>{L.set("uiMode",w.dataset.ui),document.dispatchEvent(new CustomEvent("omni:ui"))});let c=n.querySelector("#st-homeapp");c&&(c.onclick=()=>ao()),n.querySelector("#st-start").onchange=w=>L.set("startApp",w.target.value),n.querySelectorAll(".swatch").forEach(w=>w.onclick=()=>{L.set("accent",w.dataset.c),document.dispatchEvent(new CustomEvent("omni:accent")),e()}),n.querySelectorAll(".wall-th").forEach(w=>{w.style.background=Rn(w.dataset.w)});let u=(w,M,S)=>{L.set(w,M),document.dispatchEvent(new CustomEvent(S?"omni:ui":"omni:wallpaper",{detail:{keep:!0}})),e()};n.querySelectorAll("[data-hsc]").forEach(w=>w.onclick=()=>u("homeScroll",w.dataset.hsc,!0)),n.querySelectorAll("[data-pe]").forEach(w=>w.onclick=()=>u("pageEffect",w.dataset.pe,!0)),n.querySelectorAll("[data-pgz]").forEach(w=>w.onclick=()=>u("pgSize",w.dataset.pgz,!0)),n.querySelectorAll("[data-pgc]").forEach(w=>w.onclick=()=>u("pgCols",+w.dataset.pgc,!0)),n.querySelectorAll("[data-pgr]").forEach(w=>w.onclick=()=>u("pgRows",w.dataset.pgr==="auto"?"auto":+w.dataset.pgr,!0)),n.querySelectorAll("[data-pw]").forEach(w=>w.onclick=()=>u("pageWall",w.dataset.pw,!0)),n.querySelectorAll("[data-ps]").forEach(w=>w.onclick=()=>u("pageWallSec",+w.dataset.ps,!0)),n.querySelectorAll(".wall-th[data-ph]").forEach(w=>{let M=uo(w.dataset.ph);M&&(w.style.background=`url("${M.url}") center/cover`),w.onclick=()=>{Wn=Wn===+w.dataset.ph?null:+w.dataset.ph,e()}});let m=uo(Wn),p=()=>document.dispatchEvent(new CustomEvent("omni:wallpaper")),h=n.querySelector("#ph-prev"),f=()=>{h&&m&&(h.style.background=cE(m))};f(),n.querySelectorAll("[data-fit]").forEach(w=>w.onclick=async()=>{await Od(m.id,{fit:w.dataset.fit}),p(),e()}),["zoom","x","y"].forEach(w=>{let M=n.querySelector("#ph-"+w);M&&(M.oninput=()=>{m[w]=+M.value,f(),L.get("wallpaper","")==="my:"+m.id&&p()},M.onchange=()=>Od(m.id,{[w]:+M.value}))});let y=n.querySelector("#ph-home");y&&(y.onclick=()=>{L.set("wallpaper","my:"+m.id),p(),e()}),n.querySelectorAll("[data-pp]").forEach(w=>w.onclick=()=>{let M=L.get("pageWallMap",{})||{},S=w.dataset.pp;M[S]==="my:"+m.id?delete M[S]:M[S]="my:"+m.id,L.set("pageWallMap",M),L.get("pageWall","same")!=="custom"&&L.set("pageWall","custom"),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),e()});let g=n.querySelector("#ph-del");g&&(g.onclick=async()=>{await $d(m.id),Wn=null,p(),e()}),n.querySelector("#ph-reset").onclick=()=>{L.set("wallpaper","aurora"),L.set("pageWall","same"),L.set("pageWallMap",{}),p(),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),e()};let v=n.querySelector("#ph-clear");v&&(v.onclick=async()=>{await um(),Wn=null,p(),e()});let x=n.querySelector("#st-mywall"),_=w=>{let M=n.querySelector("#ph-msg");M&&(M.textContent=w)},b=async w=>{let M=null,S=0;for(let k of w)try{M=await dm(k)}catch{S++}M&&(Wn=M.id,L.set("wallpaper","my:"+M.id),p()),e(),gs(n.querySelector("#ph-chips"),w),S&&!M&&setTimeout(()=>_(l("Could not read that image.")),0)};x&&(x.onchange=()=>b([...x.files]));let A=n.querySelector("#ph-url-go");A&&(A.onclick=async()=>{let w=n.querySelector("#ph-url").value.trim();if(!/^https:\/\//i.test(w)){_(l("Use a full https link to an image."));return}try{let M=await fetch(w);if(!M.ok)throw 0;let S=await M.blob();if(!/^image\//.test(S.type))throw 0;await b([new File([S],"link.jpg",{type:S.type})])}catch{_(l("That link could not be loaded as an image. Download the picture and use Add photos instead."))}});let T=n.querySelector("#ph-native");T&&(T.onclick=()=>{window.__omniImage=(w,M)=>{try{let S=atob(w),k=new Uint8Array(S.length);for(let N=0;N<S.length;N++)k[N]=S.charCodeAt(N);b([new File([k],"photo.jpg",{type:M||"image/jpeg"})])}catch{_(l("Could not read that image."))}};try{window.OmniNative.pickImage?window.OmniNative.pickImage():window.__omniImage(window.OmniNative.getSystemWallpaper(),"image/jpeg")}catch{_(l("Could not read that image."))}});let E=w=>{let M=n.querySelector("#ps-msg");M&&(M.textContent=w+" "+l("sites pinned"))};n.querySelectorAll(".ps-it").forEach((w,M)=>{let S=kn()[M];w.querySelector("b").textContent=S.name,w.querySelector("span").textContent=S.url}),n.querySelectorAll("[data-pr]").forEach(w=>w.onclick=()=>{us(kn()[+w.dataset.pr].url),e()}),n.querySelector("#ps-add").onclick=()=>{ds(n.querySelector("#ps-url").value)?e():E(0)},n.querySelector("#ps-imp").onclick=()=>{let w=Xd(n.querySelector("#ps-paste").value);e(),setTimeout(()=>E(w),0)},n.querySelector("#ps-file").onchange=w=>{let M=w.target.files[0];if(!M)return;let S=new FileReader;S.onload=()=>{let k=Xd(String(S.result));e(),gs(n.querySelector("#ps-chips"),[M]),setTimeout(()=>E(k),0)},S.readAsText(M)},n.querySelectorAll("[data-is]").forEach(w=>w.onclick=()=>{L.set("iconShape",w.dataset.is),document.dispatchEvent(new CustomEvent("omni:wallpaper")),e()}),n.querySelectorAll("[data-hs]").forEach(w=>w.onclick=()=>{L.set("heroStyle",w.dataset.hs),e()}),n.querySelectorAll(".wallpick, [data-w]").forEach(w=>w.onclick=()=>{L.set("wallpaper",w.dataset.w),document.dispatchEvent(new CustomEvent("omni:wallpaper")),e()}),n.querySelectorAll("[data-showapp]").forEach(w=>w.onclick=()=>{mo(w.dataset.showapp),e()}),n.querySelectorAll("[data-fav]").forEach(w=>w.onchange=()=>{let M=[...n.querySelectorAll("[data-fav]:checked")].map(S=>S.dataset.fav);L.set("favApps",M.length?M:["browser"])}),n.querySelector("#st-install").onclick=async()=>{let w=window.__omni.installPrompt;w&&(w.prompt(),await w.userChoice.catch(()=>null),window.__omni.installPrompt=null,e())},n.querySelector("#st-reset").onclick=()=>{confirm(l("Erase every local world, file, identity and setting?"))&&(Object.keys(localStorage).filter(w=>w.startsWith("omni.")).forEach(w=>localStorage.removeItem(w)),location.reload())}};return e(),e}function Vv(){return!!window.__omni.installPrompt}function hE(){return L.get("pwaInstalled",!1)?l("Installed on this device."):Vv()?l("Your browser can install CORTEX to the home screen."):l("Install is offered by the browser when it is ready; on most phones: browser menu, then Add to Home screen.")}Oe();qe();var pE="omni-tv";function Wv(){return new Promise((n,e)=>{let t=indexedDB.open(pE,1);t.onupgradeneeded=()=>t.result.createObjectStore("kv"),t.onsuccess=()=>n(t.result),t.onerror=()=>e(t.error)})}async function fE(n){try{let e=await Wv();return await new Promise(t=>{let i=e.transaction("kv").objectStore("kv").get(n);i.onsuccess=()=>t(i.result),i.onerror=()=>t(null)})}catch{return null}}async function qv(n,e){try{let t=await Wv();await new Promise(i=>{let s=t.transaction("kv","readwrite");s.objectStore("kv").put(e,n),s.oncomplete=i,s.onerror=i})}catch{}}function mE(n){n=String(n||"").replace(/^\uFEFF/,"");let e=[],t=n.trim();if(t[0]==="["||t[0]==="{")try{let r=JSON.parse(t);return Array.isArray(r)||(r=r.channels||r.items||[]),r.forEach(o=>{let a=o.url||o.stream||o.link;a&&e.push({n:String(o.name||o.title||a),u:String(a),g:String(o.group||o.category||""),l:String(o.logo||o.icon||"")})}),e}catch{}let i=null,s="";for(let r of n.split(/\r?\n/)){let o=r.trim();if(o)if(o.startsWith("#EXTINF")){let a=o.includes(",")?o.slice(o.lastIndexOf(",")+1).trim():"",d=c=>{let u=o.match(new RegExp(c+'="([^"]*)"',"i"));return u?u[1]:""};i={n:a||d("tvg-name")||"",g:d("group-title")||s,l:d("tvg-logo")}}else if(o.startsWith("#EXTGRP:"))s=o.slice(8).trim(),i&&(i.g=i.g||s);else{if(o[0]==="#")continue;if(/^[a-z][a-z0-9+.-]*:\/\//i.test(o))e.push({n:i&&i.n||o.split("/").pop().slice(0,40)||o,u:o,g:i&&i.g||"",l:i&&i.l||""}),i=null;else if(o.includes(",")&&/https?:\/\//i.test(o)){let a=o.indexOf(","),d=o.slice(0,a),c=o.slice(a+1),[u,m]=/^https?:/i.test(d)?[c,d]:[d,c];e.push({n:u.trim(),u:m.trim(),g:"",l:""})}}}return e}var yp=null;function gE(){return window.Hls?Promise.resolve(window.Hls):(yp||(yp=new Promise((n,e)=>{let t=document.createElement("script");t.src="/hls.min.js",t.onload=()=>n(window.Hls),t.onerror=e,document.head.appendChild(t)})),yp)}function Gv(n){let e=[],t="all",i="",s=150,r=null,o=()=>new Set(L.get("tvfav",[])),a=x=>{let _=o();_.has(x)?_.delete(x):_.add(x),L.set("tvfav",[..._])},d=()=>{let x=new Map;return e.forEach(_=>x.set(_.g||l("Other"),(x.get(_.g||l("Other"))||0)+1)),[...x.entries()]},c=()=>{let x=o(),_=i.trim().toLowerCase();return e.filter(b=>(t==="all"||(t==="fav"?x.has(b.u):(b.g||l("Other"))===t))&&(!_||b.n.toLowerCase().includes(_)))};async function u(x,_){let b=mE(x);if(!b.length){m(l("No channels found in this file."));return}e=b,await qv("channels",b),await qv("name",_||""),L.set("tvname",_||""),t="all",s=150,p()}function m(x){let _=n.querySelector(".tv-msg");_&&(_.textContent=x)}function p(){let x=o(),_=c(),b=d();n.innerHTML=`<div class="iptv">
      <div class="ip-top"><b>${l("TV")}</b><span class="muted small tv-name">${L.get("tvname","")||""}</span></div>
      <div class="ip-top ip-tools"><input class="ip-q" placeholder="${l("Search channels")}" autocomplete="off"></div>
      <div class="ip-top ip-acts">${ms({id:"ip-file",label:l("Import"),accept:".m3u,.m3u8,.txt,.json,audio/x-mpegurl,application/vnd.apple.mpegurl",title:l("Import playlist")})}<button class="ghost small" id="ip-url">${l("From link")}</button><button class="ghost small" id="ip-paste">${l("Paste text")}</button></div>
      <div class="at-chips" id="ip-chips"></div>
      <div class="tv-msg muted small"></div>
      ${e.length?`<div class="ip-body">
        <div class="ip-cats"><button class="ip-cat ${t==="all"?"cur":""}" data-cat="all">${l("All channels")} <i>${e.length}</i></button>
          <button class="ip-cat ${t==="fav"?"cur":""}" data-cat="fav">\u2605 ${l("Favorites")} <i>${x.size}</i></button>
          ${b.map(([A,T])=>`<button class="ip-cat ${t===A?"cur":""}" data-g="${encodeURIComponent(A)}"><span class="ip-gn"></span> <i>${T}</i></button>`).join("")}</div>
        <div class="ip-list">${_.slice(0,s).map((A,T)=>`<button class="ip-ch" data-i="${T}"><span class="ip-no">${e.indexOf(A)+1}</span><img class="ip-logo" alt="" loading="lazy"><b class="ip-n"></b>${x.has(A.u)?'<span class="ip-star">\u2605</span>':""}</button>`).join("")||`<p class="muted pad">${l("No channels here.")}</p>`}
          ${_.length>s?`<button class="ghost ip-more">${l("Show more")} (${_.length-s})</button>`:""}</div></div>`:`<div class="ip-empty"><h2>${l("Add your channels")}</h2>
          <p class="muted">${l("TV plays your own playlist (M3U, M3U8 or JSON). CORTEX does not provide any channels. Import a file, paste a link, or paste the playlist text.")}</p>
          <div class="tv-example"><b class="small">${l("Playlist format example")}</b>
            <pre class="mono small">#EXTM3U
#EXTINF:-1,Channel name
https://example.com/stream.m3u8</pre></div>
          <div class="ip-bundled"></div></div>`}
    </div>`,n.querySelector(".ip-q").value=i,n.querySelector(".ip-q").oninput=A=>{i=A.target.value,s=150,h()},n.querySelector("#ip-file").onchange=A=>{let T=A.target.files[0];if(!T)return;let E=new FileReader;E.onload=async()=>{await u(E.result,T.name),gs(n.querySelector("#ip-chips"),[T])},E.readAsText(T)},n.querySelector("#ip-url").onclick=async()=>{let A=prompt(l("Playlist link (https://...)"));if(A)try{let T=await fetch(A);if(!T.ok)throw 0;u(await T.text(),A)}catch{m(l("Could not load this link (blocked or offline). Import the file instead."))}},n.querySelector("#ip-paste").onclick=()=>{let A=prompt(l("Paste the playlist text"));A&&u(A,l("Pasted playlist"))},f(_,b),e.length||y()}function h(){p();let x=n.querySelector(".ip-q");x.focus(),x.setSelectionRange(x.value.length,x.value.length)}function f(x,_){n.querySelectorAll("[data-cat]").forEach(A=>A.onclick=()=>{t=A.dataset.cat,s=150,p()}),n.querySelectorAll("[data-g]").forEach(A=>{let T=decodeURIComponent(A.dataset.g);A.querySelector(".ip-gn").textContent=T,A.onclick=()=>{t=T,s=150,p()}}),n.querySelectorAll(".ip-ch").forEach(A=>{let T=x[+A.dataset.i];A.querySelector(".ip-n").textContent=T.n;let E=A.querySelector("img");T.l&&/^https?:/i.test(T.l)?(E.src=T.l,E.onerror=()=>E.remove()):E.remove(),A.onclick=()=>g(x,+A.dataset.i)});let b=n.querySelector(".ip-more");b&&(b.onclick=()=>{s+=300,p()})}async function y(){try{let x=await fetch("/playlists/index.json",{cache:"no-store"});if(!x.ok)return;let _=await x.json(),b=n.querySelector(".ip-bundled");if(!b||!Array.isArray(_)||!_.length)return;b.innerHTML=`<h3>${l("Included with this install")}</h3>`+_.map((A,T)=>`<button class="cta" data-b="${T}"></button>`).join(" "),b.querySelectorAll("[data-b]").forEach(A=>{let T=_[+A.dataset.b];A.textContent=T.name||T.file,A.onclick=async()=>{let E=await fetch("/playlists/"+T.file);u(await E.text(),T.name||T.file)}})}catch{}}function g(x,_){v();let b=document.createElement("div");b.className="ip-player",b.innerHTML=`<video playsinline autoplay></video><div class="ip-hud"><div class="ip-info"><b class="ip-pn"></b><span class="ip-pg muted"></span><span class="ip-st muted"></span></div>
      <div class="ip-ctl"><button class="ghost" data-a="prev">\u25B2 ${l("Prev")}</button><button class="ghost" data-a="next">\u25BC ${l("Next")}</button><button class="ghost" data-a="fav">\u2605</button><button class="ghost" data-a="full">\u26F6</button><button class="ghost" data-a="x">\u2715</button></div></div><div class="ip-num" hidden></div>`,n.appendChild(b);let A=b.querySelector("video"),T=b.querySelector(".ip-hud"),E=b.querySelector(".ip-num"),w=null,M="",S=null,k=null,N=_,O=()=>{T.classList.add("on"),clearTimeout(w),w=setTimeout(()=>T.classList.remove("on"),3500)},$=W=>{b.querySelector(".ip-st").textContent=W||""},P=async W=>{N=(W+x.length)%x.length;let I=x[N];b.querySelector(".ip-pn").textContent=e.indexOf(I)+1+"  "+I.n,b.querySelector(".ip-pg").textContent=I.g||"",L.set("tvlast",I.u),$(l("Loading...")),O(),k&&(k.destroy(),k=null);let J=/\.m3u8(\?|$)/i.test(I.u);try{if(J&&!A.canPlayType("application/vnd.apple.mpegurl")){let j=await gE();j&&j.isSupported()?(k=new j({lowLatencyMode:!0}),k.on(j.Events.ERROR,(Z,Y)=>{Y.fatal&&$(l("Stream failed. Press next."))}),k.loadSource(I.u),k.attachMedia(A)):A.src=I.u}else A.src=I.u;await A.play()}catch{$(l("Cannot play this stream."))}};A.onplaying=()=>$(""),A.onwaiting=()=>$(l("Buffering...")),A.onerror=()=>$(l("Stream failed. Press next.")),b.onclick=W=>{let I=W.target.closest("[data-a]");if(!I){T.classList.contains("on")?T.classList.remove("on"):O();return}let J=I.dataset.a;O(),J==="next"?P(N+1):J==="prev"?P(N-1):J==="x"?v():J==="fav"?a(x[N].u):J==="full"&&(b.requestFullscreen?b.requestFullscreen():A.webkitEnterFullscreen&&A.webkitEnterFullscreen())};let F=W=>{if(!b.isConnected)return document.removeEventListener("keydown",F,!0);let I=W.key,J=!0;if(I==="ArrowUp"||I==="ChannelUp"||I==="PageUp")P(N+1);else if(I==="ArrowDown"||I==="ChannelDown"||I==="PageDown")P(N-1);else if(I==="Enter"||I===" ")T.classList.contains("on")?document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.a?document.activeElement.click():T.classList.remove("on"):O();else if(I==="ArrowLeft"||I==="ArrowRight"){O();let j=[...b.querySelectorAll("[data-a]")],Z=j.indexOf(document.activeElement),Y=Z<0?0:(Z+(I==="ArrowRight"?1:-1)+j.length)%j.length;j[Y].focus()}else I==="Escape"||I==="Backspace"||I==="BrowserBack"||I==="GoBack"?v():I==="f"||I==="F"?(a(x[N].u),O()):/^\d$/.test(I)?(M+=I,E.hidden=!1,E.textContent=M,clearTimeout(S),S=setTimeout(()=>{let j=+M-1;M="",E.hidden=!0;let Z=x.findIndex(Y=>e.indexOf(Y)===j);Z>=0&&P(Z)},1400)):J=!1;J&&(W.preventDefault(),W.stopImmediatePropagation())};document.addEventListener("keydown",F,!0),r={el:b,v:A,close(){document.removeEventListener("keydown",F,!0),k&&k.destroy();try{A.pause(),A.removeAttribute("src"),A.load()}catch{}b.remove(),document.fullscreenElement&&document.exitFullscreen().catch(()=>{})}},P(_)}function v(){r&&(r.close(),r=null,p())}return(async()=>{let x=await fE("channels");Array.isArray(x)&&x.length&&(e=x),p()})(),p}Oe();qe();Oe();qe();function vE(n){let e=()=>{let t=L.get("calcHist",[]);n.innerHTML=`
    <div class="pad calc">
      <div class="calc-hist" id="calc-hist">${t.length?t.slice(0,3).map(f=>`<button class="calc-h" data-h="${f.r}"><span>${f.e}</span> = <b>${f.r}</b></button>`).join(""):""}</div>
      <div class="calc-display" id="calc-out" dir="ltr">0</div>
      <div class="calc-pre muted small" id="calc-pre" dir="ltr">&nbsp;</div>
      <div class="calc-grid">
        ${["C","(",")","\xF7","7","8","9","\xD7","4","5","6","\u2212","1","2","3","+","\xB1","0",".","\u232B","%"].map(f=>`<button class="calc-key${"\xF7\xD7\u2212+".includes(f)?" op":""}" data-k="${f}">${f}</button>`).join("")}
        <button class="calc-key eq" data-k="=">=</button>
      </div>
      <div class="row calc-tools"><button class="ghost small" id="calc-copy">${l("Copy result")}</button><button class="ghost small" id="calc-clear-h">${l("Clear history")}</button></div>
    </div>`;let i=n.querySelector("#calc-out"),s=n.querySelector("#calc-pre"),r="",o="",a=f=>f.replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-").replace(/(\d+\.?\d*)%/g,"($1/100)"),d=f=>{let y=f.match(/(\d+\.?\d*)|[+\-*/()]/g);if(!y)throw 0;let g=0,v=()=>y[g],x=()=>{let T=_();for(;v()==="*"||v()==="/";){let E=y[g++],w=_();T=E==="*"?T*w:T/w}return T},_=()=>{if(v()==="("){g++;let E=b();return v()===")"&&g++,E}if(v()==="-")return g++,-_();let T=y[g++];if(T===void 0||isNaN(+T))throw 0;return+T},b=()=>{let T=x();for(;v()==="+"||v()==="-";){let E=y[g++],w=x();T=E==="+"?T+w:T-w}return T},A=b();if(g!==y.length||!isFinite(A))throw 0;return Math.round(A*1e10)/1e10},c=()=>{i.textContent=r||"0";let f="\xA0";if(r&&/[+\-*/×÷−%]/.test(r.slice(1)))try{f="= "+d(a(r))}catch{}s.textContent=f},u=f=>{if(f==="C")r="";else if(f==="\u232B")r=r.slice(0,-1);else if(f==="\xB1")r=r.startsWith("\u2212")?r.slice(1):r&&"\u2212"+r;else if(f==="="){if(!r)return;try{let y=String(d(a(r))),g=L.get("calcHist",[]);g.unshift({e:r,r:y}),L.set("calcHist",g.slice(0,20)),o=y,r=y,m();return}catch{r="",i.textContent=l("Error"),s.textContent="\xA0";return}}else r+=f;c()},m=()=>{let f=L.get("calcHist",[]);n.querySelector("#calc-hist").innerHTML=f.slice(0,3).map(y=>`<button class="calc-h" data-h="${y.r}"><span>${y.e}</span> = <b>${y.r}</b></button>`).join(""),p(),c()},p=()=>n.querySelectorAll(".calc-h").forEach(f=>f.onclick=()=>{r=f.dataset.h,c()});n.querySelectorAll(".calc-key").forEach(f=>f.onclick=()=>u(f.dataset.k)),p(),n.querySelector("#calc-copy").onclick=()=>{try{navigator.clipboard.writeText(r||o||"0")}catch{}},n.querySelector("#calc-clear-h").onclick=()=>{L.set("calcHist",[]),m()};let h=f=>{if(!n.isConnected)return document.removeEventListener("keydown",h);if(f.target&&/INPUT|TEXTAREA/.test(f.target.tagName))return;let g={"*":"\xD7","/":"\xF7","-":"\u2212",Enter:"=",Backspace:"\u232B",Escape:"C"}[f.key]||f.key;(/^[0-9+().%]$/.test(g)||["\xD7","\xF7","\u2212","=","\u232B","C"].includes(g))&&(f.preventDefault(),u(g))};document.addEventListener("keydown",h),c()};return e(),e}var hc=n=>String(n).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");function yE(n,e={}){let t=e.q||"",i=-1,s=e.noteId||null,r=o=>{o&&o.q!=null&&(t=o.q),o&&o.noteId&&(s=o.noteId);let a=Ba().map(f=>({...f,text:String(f.text).replace(/&lt;/g,"<").replace(/&amp;/g,"&")})),d=a.map((f,y)=>y).filter(f=>!t||a[f].text.toLowerCase().includes(t.toLowerCase())).sort((f,y)=>(a[y].pin?1:0)-(a[f].pin?1:0));n.innerHTML=`
    <div class="pad notes">
      <div class="row"><input id="note-new" maxlength="500" placeholder="${l("Write a note...")}"><button class="cta small" id="note-add">${l("Add")}</button></div>
      ${t?`<div class="row"><span class="muted small">${l("Filtered to your search")}</span><button class="ghost small" id="note-clr">${l("Show all")}</button></div>`:""}
      ${a.length>3?`<input id="note-q" class="note-q" value="${hc(t)}" placeholder="${l("Search notes")}">`:""}
      <div class="note-list">
        ${d.map(f=>{let y=a[f];return i===f?`<div class="note-item"><textarea id="note-ed" maxlength="500" rows="3">${hc(y.text)}</textarea><div class="row"><button class="cta small" data-save="${f}">${l("Save")}</button><button class="ghost small" data-cancel="1">${l("Cancel")}</button></div></div>`:`<div class="note-item${y.pin?" pinned":""}${s&&y.id===s?" hl":""}"><p>${y.pin?Me("pin")+" ":""}${hc(y.text)}</p><span class="np-time">${new Date(y.time).toLocaleDateString(Jn())}</span>
            <div class="row"><button class="ghost small" data-pin="${f}">${y.pin?l("Unpin"):l("Pin")}</button><button class="ghost small" data-edit="${f}">${l("Edit")}</button><button class="ghost small" data-copy="${f}">${l("Copy")}</button><button class="ghost small" data-del="${f}">${l("Delete")}</button></div></div>`}).join("")||`<p class="muted">${t?l("No matching notes."):l("No notes yet.")}</p>`}
      </div>
      <p class="muted small">${l("Notes are saved on this device only.")}</p>
    </div>`;let c=f=>{L.set("notes",f.slice(0,200)),r()},u=()=>{let f=n.querySelector("#note-new").value.trim();f&&c([{text:f,time:Date.now()},...a])},m=n.querySelector(".note-item.hl");m&&m.scrollIntoView&&m.scrollIntoView({block:"center"});let p=n.querySelector("#note-clr");p&&(p.onclick=()=>{t="",r()}),n.querySelector("#note-add").onclick=u,n.querySelector("#note-new").onkeydown=f=>{f.key==="Enter"&&u()};let h=n.querySelector("#note-q");h&&(h.oninput=()=>{t=h.value;let f=h.selectionStart;r();let y=n.querySelector("#note-q");y.focus(),y.setSelectionRange(f,f)}),n.querySelectorAll("[data-del]").forEach(f=>f.onclick=()=>{let y=a.slice();y.splice(+f.dataset.del,1),c(y)}),n.querySelectorAll("[data-pin]").forEach(f=>f.onclick=()=>{let y=a.slice();y[+f.dataset.pin]={...y[+f.dataset.pin],pin:!y[+f.dataset.pin].pin},c(y)}),n.querySelectorAll("[data-edit]").forEach(f=>f.onclick=()=>{i=+f.dataset.edit,r();let y=n.querySelector("#note-ed");y&&y.focus()}),n.querySelectorAll("[data-copy]").forEach(f=>f.onclick=()=>{try{navigator.clipboard.writeText(a[+f.dataset.copy].text),f.textContent=l("Copied")}catch{}}),n.querySelectorAll("[data-save]").forEach(f=>f.onclick=()=>{let y=n.querySelector("#note-ed").value.trim(),g=a.slice();y&&(g[+f.dataset.save]={...g[+f.dataset.save],text:y}),i=-1,c(g)}),n.querySelectorAll("[data-cancel]").forEach(f=>f.onclick=()=>{i=-1,r()})};return r(),r}var uc=[{nameKey:"Cairo",tz:"Africa/Cairo"},{nameKey:"London",tz:"Europe/London"},{nameKey:"New York",tz:"America/New_York"},{nameKey:"Dubai",tz:"Asia/Dubai"},{nameKey:"Tokyo",tz:"Asia/Tokyo"},{nameKey:"Riyadh",tz:"Asia/Riyadh"},{nameKey:"Istanbul",tz:"Europe/Istanbul"},{nameKey:"Paris",tz:"Europe/Paris"},{nameKey:"Berlin",tz:"Europe/Berlin"},{nameKey:"Moscow",tz:"Europe/Moscow"},{nameKey:"Mumbai",tz:"Asia/Kolkata"},{nameKey:"Singapore",tz:"Asia/Singapore"},{nameKey:"Beijing",tz:"Asia/Shanghai"},{nameKey:"Sydney",tz:"Australia/Sydney"},{nameKey:"Los Angeles",tz:"America/Los_Angeles"},{nameKey:"Sao Paulo",tz:"America/Sao_Paulo"},{nameKey:"Lagos",tz:"Africa/Lagos"},{nameKey:"Johannesburg",tz:"Africa/Johannesburg"}];function xE(n){let e=0,t=!1,i=()=>{let s=L.get("clockCities",[0,1,2,3,4]).filter(a=>uc[a]),r=L.get("clock24",!1);n.innerHTML=`
    <div class="pad">
      <div class="row"><button class="ghost small" id="ck-fmt">${r?l("24-hour"):l("12-hour")}</button><button class="cta small" id="ck-add">${t?l("Done"):l("Add city")}</button></div>
      <div class="clock-list">
        ${s.map(a=>{let d=uc[a];return`<div class="clock-row"><div><b>${l(d.nameKey)}</b><div class="muted small ck-sub" data-s="${a}"></div></div><span class="clock-time" data-i="${a}" dir="ltr">--:--</span>${t?`<button class="ghost small" data-rm="${a}">\u2715</button>`:""}</div>`}).join("")||`<p class="muted">${l("No cities. Tap Add city.")}</p>`}
      </div>
      ${t?`<div class="ck-pick">${uc.map((a,d)=>s.includes(d)?"":`<button class="ghost small" data-add="${d}">+ ${l(a.nameKey)}</button>`).join("")}</div>`:""}
    </div>`;let o=()=>{let a=new Date,d=-a.getTimezoneOffset();n.querySelectorAll(".clock-time").forEach(c=>{let u=uc[+c.dataset.i];try{let m=Jn();c.textContent=a.toLocaleTimeString(m,{hour:"2-digit",minute:"2-digit",hour12:!r,timeZone:u.tz});let p=n.querySelector(`.ck-sub[data-s="${c.dataset.i}"]`),f=new Intl.DateTimeFormat("en-US",{timeZone:u.tz,timeZoneName:"longOffset"}).formatToParts(a).find(x=>x.type==="timeZoneName").value.match(/([+-])(\d+)(?::(\d+))?/),y=f?(f[1]==="-"?-1:1)*(+f[2]*60+(+f[3]||0)):0,g=Math.round((y-d)/60*10)/10,v=a.toLocaleDateString(m,{weekday:"short",timeZone:u.tz});p.textContent=`${v} \xB7 ${g===0?l("Same as you"):(g>0?"+":"")+g+"h"}`}catch{c.textContent="--:--"}})};o(),clearInterval(e),e=setInterval(()=>{if(!n.isConnected)return clearInterval(e);o()},1e4),n.querySelector("#ck-fmt").onclick=()=>{L.set("clock24",!r),i()},n.querySelector("#ck-add").onclick=()=>{t=!t,i()},n.querySelectorAll("[data-rm]").forEach(a=>a.onclick=()=>{L.set("clockCities",s.filter(d=>d!==+a.dataset.rm)),i()}),n.querySelectorAll("[data-add]").forEach(a=>a.onclick=()=>{L.set("clockCities",[...s,+a.dataset.add]),i()})};return i(),i}function _E(n){let e="sw",t={run:!1,base:0,start:0,laps:[]},i={run:!1,end:0,left:3e5},s=0,r=(a,d)=>{let c=Math.max(0,a)/1e3,u=Math.floor(c/60),m=c-u*60;return(Math.floor(u/60)>0?Math.floor(u/60)+":":"")+String(u%60).padStart(2,"0")+":"+(d?m.toFixed(2).padStart(5,"0"):String(Math.floor(m)).padStart(2,"0"))},o=()=>{n.innerHTML=`<div class="pad tm">
      <div class="row"><button class="${e==="sw"?"cta":"ghost"} small" data-m="sw">${l("Stopwatch")}</button><button class="${e==="cd"?"cta":"ghost"} small" data-m="cd">${l("Countdown")}</button></div>
      <div class="tm-big" id="tm-big" dir="ltr">0:00</div>
      ${e==="cd"?`<div class="row tm-presets">${[1,5,10,25].map(h=>`<button class="ghost small" data-p="${h}">${h} ${l("min")}</button>`).join("")}</div>`:""}
      <div class="row"><button class="cta" id="tm-go">${l("Start")}</button><button class="ghost" id="tm-rs">${e==="sw"?l("Lap"):l("Reset")}</button>${e==="sw"?`<button class="ghost" id="tm-clr">${l("Reset")}</button>`:""}</div>
      <div class="tm-laps" dir="ltr">${e==="sw"?t.laps.map((h,f)=>`<div class="tm-lap"><span>#${t.laps.length-f}</span><b>${r(h,!0)}</b></div>`).join(""):""}</div>
    </div>`;let a=n.querySelector("#tm-big"),d=n.querySelector("#tm-go"),c=()=>e==="sw"?t.base+(t.run?performance.now()-t.start:0):i.run?i.end-performance.now():i.left,u=()=>{if(!n.isConnected)return;let h=c();if(e==="cd"&&i.run&&h<=0){i.run=!1,i.left=0;try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch{}a.textContent=l("Time is up"),d.textContent=l("Start");return}a.textContent=r(h,e==="sw"),s=t.run||i.run?requestAnimationFrame(u):0},m=()=>{d.textContent=(e==="sw"?t.run:i.run)?l("Pause"):l("Start")};m(),a.textContent=r(c(),e==="sw"),(t.run||i.run)&&u(),n.querySelectorAll("[data-m]").forEach(h=>h.onclick=()=>{cancelAnimationFrame(s),e=h.dataset.m,o()}),n.querySelectorAll("[data-p]").forEach(h=>h.onclick=()=>{i={run:!1,end:0,left:+h.dataset.p*6e4},o()}),d.onclick=()=>{e==="sw"?t.run?(t.base+=performance.now()-t.start,t.run=!1):(t.start=performance.now(),t.run=!0):i.run?(i.left=i.end-performance.now(),i.run=!1):i.left>0&&(i.end=performance.now()+i.left,i.run=!0),cancelAnimationFrame(s),m(),u()},n.querySelector("#tm-rs").onclick=()=>{e==="sw"?t.run&&(t.laps.unshift(c()-t.laps.reduce((h,f)=>h+f,0)),o()):(i={run:!1,end:0,left:3e5},o())};let p=n.querySelector("#tm-clr");p&&(p.onclick=()=>{t={run:!1,base:0,start:0,laps:[]},o()})};return o(),o}var Xv={length:{m:1,km:1e3,cm:.01,mm:.001,mi:1609.344,ft:.3048,in:.0254,yd:.9144},mass:{kg:1,g:.001,mg:1e-6,lb:.45359237,oz:.028349523125},volume:{L:1,mL:.001,gal:3.785411784,cup:.2365882365},speed:{"m/s":1,"km/h":1/3.6,mph:.44704,kn:.514444},data:{B:1,KB:1024,MB:1048576,GB:1073741824,TB:1099511627776}};function wE(n){let e="length",t="m",i="km",s="1",r=()=>{if(e==="temp"){let u=parseFloat(s);if(isNaN(u))return"";let m=t==="C"?u:t==="F"?(u-32)*5/9:u-273.15,p=i==="C"?m:i==="F"?m*9/5+32:m+273.15;return String(Math.round(p*1e6)/1e6)}let d=parseFloat(s);if(isNaN(d))return"";let c=Xv[e];return String(Math.round(d*c[t]/c[i]*1e8)/1e8)},o=()=>e==="temp"?["C","F","K"]:Object.keys(Xv[e]),a=()=>{let d=o();n.innerHTML=`<div class="pad cv">
      <div class="cv-cats">${[["length",l("Length")],["mass",l("Mass")],["volume",l("Volume")],["speed",l("Speed")],["data",l("Data")],["temp",l("Temperature")]].map(([u,m])=>`<button class="${e===u?"cta":"ghost"} small" data-c="${u}">${m}</button>`).join("")}</div>
      <div class="cv-row"><input id="cv-v" type="number" inputmode="decimal" value="${s}" dir="ltr"><select id="cv-f">${d.map(u=>`<option${u===t?" selected":""}>${u}</option>`).join("")}</select></div>
      <div class="row"><button class="ghost small" id="cv-sw">\u21C5 ${l("Swap")}</button></div>
      <div class="cv-row"><output id="cv-o" class="cv-out" dir="ltr">${r()}</output><select id="cv-t">${d.map(u=>`<option${u===i?" selected":""}>${u}</option>`).join("")}</select></div>
    </div>`;let c=()=>{n.querySelector("#cv-o").textContent=r()};n.querySelector("#cv-v").oninput=u=>{s=u.target.value,c()},n.querySelector("#cv-f").onchange=u=>{t=u.target.value,c()},n.querySelector("#cv-t").onchange=u=>{i=u.target.value,c()},n.querySelector("#cv-sw").onclick=()=>{[t,i]=[i,t],a()},n.querySelectorAll("[data-c]").forEach(u=>u.onclick=()=>{e=u.dataset.c;let m=o();t=m[0],i=m[1],a()})};return a(),a}function bE(n,e={}){let t="all",i=e.q||"",s=r=>{r&&r.q!=null&&(i=r.q);let o=L.get("todos",[]),a=o.map((p,h)=>({...p,i:h})).filter(p=>t==="all"||(t==="done"?p.done:!p.done)).filter(p=>!i||String(p.text).toLowerCase().includes(i.toLowerCase())),d=o.filter(p=>!p.done).length;n.innerHTML=`<div class="pad todo">
      <div class="row"><input id="td-new" maxlength="120" placeholder="${l("Add a task...")}"><button class="cta small" id="td-add">${l("Add")}</button></div>
      <div class="row td-f">${[["all",l("All")],["open",l("Open")],["done",l("Done")]].map(([p,h])=>`<button class="${t===p?"cta":"ghost"} small" data-f="${p}">${h}</button>`).join("")}<span class="muted small td-left">${d} ${l("open")}</span></div>
      ${i?`<div class="row"><span class="muted small">${l("Filtered to your search")}</span><button class="ghost small" id="td-qclr">${l("Show all")}</button></div>`:""}
      <div class="note-list">${a.map(p=>`<div class="note-item td-item${p.done?" done":""}"><label><input type="checkbox" data-t="${p.i}"${p.done?" checked":""}> <span>${hc(p.text)}</span></label><button class="ghost small" data-d="${p.i}">\u2715</button></div>`).join("")||`<p class="muted">${l("Nothing here.")}</p>`}</div>
      ${o.some(p=>p.done)?`<button class="ghost small" id="td-clr">${l("Clear done")}</button>`:""}
      <p class="muted small">${l("Tasks are saved on this device only.")}</p></div>`;let c=()=>{let p=n.querySelector("#td-new").value.trim();p&&(L.set("todos",[{text:p,done:!1,time:Date.now()},...o].slice(0,300)),s())},u=n.querySelector("#td-qclr");u&&(u.onclick=()=>{i="",s()}),n.querySelector("#td-add").onclick=c,n.querySelector("#td-new").onkeydown=p=>{p.key==="Enter"&&c()},n.querySelectorAll("[data-f]").forEach(p=>p.onclick=()=>{t=p.dataset.f,s()}),n.querySelectorAll("[data-t]").forEach(p=>p.onchange=()=>{let h=o.slice();h[+p.dataset.t]={...h[+p.dataset.t],done:p.checked},L.set("todos",h),s()}),n.querySelectorAll("[data-d]").forEach(p=>p.onclick=()=>{let h=o.slice();h.splice(+p.dataset.d,1),L.set("todos",h),s()});let m=n.querySelector("#td-clr");m&&(m.onclick=()=>{L.set("todos",o.filter(p=>!p.done)),s()})};return s(),s}var pc={calc:{icon:"\u{1F9EE}",nameKey:"Calculator",descKey:"A safe on-device calculator.",render:vE},notes:{icon:"\u{1F4DD}",nameKey:"Notes",descKey:"Quick notes saved on this device.",render:yE},timer:{icon:"\u23F1",nameKey:"Timer",descKey:"Stopwatch with laps and a countdown timer.",render:_E},convert:{icon:"\u21C4",nameKey:"Converter",descKey:"Convert length, mass, volume, speed, data and temperature.",render:wE},todo:{icon:"\u2705",nameKey:"Tasks",descKey:"A simple to-do list saved on this device.",render:bE},clock:{icon:"\u{1F550}",nameKey:"World Clock",descKey:"Time in five cities, live.",render:xE}};var SE={browser:"Web pages plus the CORTEX Network directory.",files:"Your files, kept on this device.",search:"Search apps, worlds, files, notes and tasks.",world:"2D maps, the 3D world, places and portals.",identity:"Your cortex:// identity and profile.",creator:"Build a space from a template and get a shareable address.",market:"Templates and the Freemium plans preview.",tv:"Play your own M3U or JSON playlists.",settings:"Language, appearance, layout, permissions and data.",about:"What CORTEX is, version, credits and the app list.",system:"Processes, memory, storage, backups and recovery.",network:"Connection status, request queue and diagnostics.",packages:"Installed packages, updates and rollback history.",developer:"App manifests, starter projects and validation.",runtime:"Run developer HTML in an isolated sandbox and manage sessions.",marketplace:"Local listings: submit, review, install and rate.",accounts:"Local publisher profiles for projects and listings.",cloud:"Cloud endpoint, sign-in, devices and sync."},xp="https://github.com/aethongroup/aethon-desktop/releases/download/cortex-android-v5.15.1/CORTEX-Android-5.15.1.apk";function Yv(n){let e=()=>{let t=L.get("installedApplets",[]);n.innerHTML=`
    <div class="pad">
      <h2>${Me("store","gold")} ${l("Store")}</h2>
      <p class="muted">${l("Install built-in apps onto your Home. Free; everything runs on this device.")}</p>
      <div class="banner demo-banner">${Me("lab")} ${l("Early catalog: apps are built-in modules. Third-party developer publishing and paid apps arrive with CORTEX ECOSYSTEM milestones.")}</div>
      <h3>${l("Apps you can install")}</h3>
      <div class="store-list">
        ${Object.entries(pc).map(([s,r])=>`
          <div class="store-item">
            <span class="store-icon">${Me(sa(s))}</span>
            <div class="store-meta"><b>${l(r.nameKey)}</b><p>${l(r.descKey)}</p>
              <span class="badge net">${l("FREE")}</span></div>
            ${t.includes(s)?`<div class="store-actions"><button class="cta small" data-open="${s}">${l("Open")}</button>
                 <button class="ghost small" data-un="${s}">${l("Remove")}</button></div>`:`<div class="store-actions"><button class="cta small" data-in="${s}">${l("Install")}</button></div>`}
          </div>`).join("")}
      </div>
      <h3>CORTEX \xB7 ${l("Android app")}</h3>
      <p class="muted small">${l("The same CORTEX on your phone as an installed app. Signed release build, checked on an emulator; it installs over older CORTEX Android builds because the package id and signing key stay the same.")}</p>
      <div class="store-list">
        <div class="store-item">
          <span class="store-icon">${Me("device")}</span>
          <div class="store-meta"><b>CORTEX Android 5.15.1</b>
            <p>${l("Download the APK from the DATUM release page. Android may ask you to allow installs from this source the first time.")}</p>
            <span class="badge net">${l("APK")}</span> <span class="muted small">2.2 MB \xB7 SHA-256 82bb5141\u2026</span></div>
          <div class="store-actions"><button class="cta small" data-apk="1">${l("Download")}</button></div>
        </div>
      </div>
      <h3>${l("System apps \u2014 always available")}</h3>
      <p class="muted small">${l("These ship with CORTEX and stay on the device. They cannot be removed.")}</p>
      <div class="store-list">
        ${Object.entries(window.__omni?.APPS||{}).filter(([s,r])=>s!=="home"&&!r.applet).map(([s,r])=>`
          <div class="store-item">
            <span class="store-icon">${Me(sa(s))}</span>
            <div class="store-meta"><b>${l(r.nameKey)}</b><p>${l(SE[s]||"")}</p>
              <span class="badge local">${l("Built in")}</span></div>
            <div class="store-actions"><button class="cta small" data-open="${s}">${l("Open")}</button></div>
          </div>`).join("")}
      </div>
    </div>`,n.querySelectorAll("[data-in]").forEach(s=>s.onclick=()=>{let r=s.dataset.in,o=L.get("installedApplets",[]);o.includes(r)||o.push(r),L.set("installedApplets",o);let a=L.get("favApps",["browser","world","files","creator","market","identity","store"]);a.includes(r)||a.push(r),L.set("favApps",a),e()}),n.querySelectorAll("[data-un]").forEach(s=>s.onclick=()=>{let r=s.dataset.un;L.set("installedApplets",(L.get("installedApplets",[])||[]).filter(o=>o!==r)),L.set("favApps",(L.get("favApps",[])||[]).filter(o=>o!==r)),e()}),n.querySelectorAll("[data-open]").forEach(s=>s.onclick=()=>Ie(s.dataset.open));let i=n.querySelector("[data-apk]");i&&(i.onclick=()=>{try{if(window.OmniNative&&typeof window.OmniNative.openBrowser=="function"){window.OmniNative.openBrowser(xp);return}}catch{}try{window.open(xp,"_blank","noopener")}catch{window.__omni.openAddress(xp)}})};return e(),e}Oe();qe();function Kv(n,e={}){let t=async()=>{let s=n.querySelector("#dev-card");if(!s)return;let r=[[l("Screen"),`${screen.width} x ${screen.height} @${window.devicePixelRatio||1}x`],[l("Language"),navigator.language||""],[l("Network"),navigator.onLine?l("Online"):l("Offline")],[l("Platform"),navigator.userAgentData&&navigator.userAgentData.platform||navigator.platform||""]];try{if(navigator.storage&&navigator.storage.estimate){let o=await navigator.storage.estimate();r.push([l("Storage used"),`${(o.usage/1048576).toFixed(1)} MB / ${Math.round(o.quota/1048576)} MB`])}}catch{}try{if(navigator.getBattery){let o=await navigator.getBattery();r.push([l("Battery"),`${Math.round(o.level*100)}%${o.charging?Me("bolt"):""}`])}}catch{}navigator.hardwareConcurrency&&r.push([l("CPU cores"),String(navigator.hardwareConcurrency)]),navigator.deviceMemory&&r.push([l("Memory"),navigator.deviceMemory+" GB"]),s.innerHTML=r.map(o=>`<div class="dev-row"><span>${o[0]}</span><b>${o[1]}</b></div>`).join("")},i=()=>{n.innerHTML=`
    <div class="pad about">
      <h1>\u25EE <b>CORTEX</b><span class="by-aethon"><img class="datum-mk" src="/brand/datum-mark-mono-light.svg" alt="">by DATUM</span></h1>
      <p class="tagline">${l("The Next Digital Civilization.")}</p>
      <p>${l("CORTEX is an integrated digital environment: one identity, one address space (cortex://), and six connected systems \u2014 CORTEX OS, WORLD, NETWORK, IDENTITY, CREATOR and MARKET.")}</p>
      <h2>${l("This device")}</h2>
      <div class="dev-card" id="dev-card"></div>
      <h2>${l("All apps")}</h2>
      <div class="app-grid small">
        ${Object.entries(fc).filter(([s,r])=>s!=="home"&&!(r.applet&&!(L.get("installedApplets",[])||[]).includes(s))).map(([s,r])=>`
          <button class="app-icon" data-app="${s}">${Ke(s)}<span class="ai-name">${l(r.nameKey)}</span></button>`).join("")}
      </div>
      <h2>${l("Open to everyone")}</h2>
      <p>${l("Anyone will be able to create a world or a service under clear content and safety policies, with reporting and review. Freemium: the basic experience stays free; professional tools are paid later, never basic access.")}</p>
      <p class="muted small"><img class="datum-lock" src="/brand/datum-lockup-on-dark.svg" alt="A PRODUCT OF DATUM TECHNOLOGY GROUP"></p>
    </div>`,n.querySelectorAll("[data-app]").forEach(s=>s.onclick=()=>Ie(s.dataset.app)),t()};return i(),i}js();Oe();function jv(){let n=document.getElementById("lang-modal");n.addEventListener("click",async e=>{if(e.target===n||e.target.closest(".lm-close")){n.hidden=!0;return}let t=e.target.closest("[data-lang]");t&&(n.hidden=!0,await dd(t.dataset.lang)||bi({icon:"\u{1F310}",titleKey:"Language unavailable",bodyKey:"This language file could not be loaded. Staying on English."}))}),document.addEventListener("omni:lang",()=>{n.hidden||Jv(n)})}async function Jv(n){let t=["en","ar",...((await Zp()).languages||[]).filter(s=>s!=="en"&&s!=="ar")],i=document.documentElement.lang||"en";n.innerHTML=`<div class="lm-card">
    <div class="lm-head"><span>${l("Language")}</span><button class="lm-close">\u2715</button></div>
    <div class="lm-note">${l("English and Arabic are hand-written. The other languages are machine translated and may contain errors.")}</div>
    <div class="lm-grid">${t.map(s=>`
      <button data-lang="${s}" class="lm-item ${s===i?"cur":""}">
        <span class="lm-native">${Qp(s)}</span>
        <span class="lm-code">${s}${ld.includes(s)?" \xB7 RTL":""}</span>
      </button>`).join("")}</div>
  </div>`}var Zv=new MutationObserver(()=>{let n=document.getElementById("lang-modal");n&&!n.hidden&&!n.querySelector(".lm-card")&&Jv(n)});document.addEventListener("DOMContentLoaded",()=>{let n=document.getElementById("lang-modal");n&&Zv.observe(n,{attributes:!0,attributeFilter:["hidden"]})});if(document.readyState!=="loading"){let n=document.getElementById("lang-modal");n&&Zv.observe(n,{attributes:!0,attributeFilter:["hidden"]})}js();qe();Oe();var Qv="seeded.v1";function ey(){if(L.get(Qv,!1))return;L.get("notes",[]).length||L.set("notes",[{text:l("Welcome to CORTEX. This is a sample note: tap Edit to change it, Pin to keep it on top, or Delete to remove it."),time:Date.now(),pin:!0}]),L.get("todos",[]).length||L.set("todos",[{text:l("Open Settings and pick your language"),done:!1,time:Date.now()},{text:l("Add a site to the home screen from the Browser"),done:!1,time:Date.now()},{text:l("Tap the box to finish this sample task"),done:!1,time:Date.now()}]);let n=L.get("files",null);(!n||n.length<=1)&&L.set("files",[{id:"seed-readme",name:l("Read me")+".txt",folder:!1,parent:"/",content:l("This file was created by CORTEX as a sample. You can edit it, rename it, or delete it.")},{id:"seed-samples",name:l("Samples"),folder:!0,parent:"/"}]),L.set(Qv,!0)}var Oo=null,ny=0,ty=!1,iy=()=>document.documentElement.dir==="rtl";document.addEventListener("touchstart",n=>{let e=n.touches[0];if(!e||n.touches.length>1){Oo=null;return}let t=innerWidth;ty=(iy()?t-e.clientX<=22:e.clientX<=22)&&document.body.dataset.ui!=="desktop"&&!!document.querySelector(".window.sheet.focus .w-close")&&!document.getElementById("lockscreen"),Oo=ty?e.clientX:null,ny=e.clientY},{passive:!0});document.addEventListener("touchend",n=>{if(Oo==null)return;let e=n.changedTouches[0],t=(e.clientX-Oo)*(iy()?-1:1),i=Math.abs(e.clientY-ny);if(Oo=null,t>90&&i<70){let s=document.querySelector(".window.sheet.focus .w-close");s&&s.click()}},{passive:!0});dc();Oe();qe();var _p=()=>window.__omni.APPS,Fs=()=>Object.keys(_p()).filter(n=>n!=="home"&&n!=="about"&&n!=="search"),$o=n=>l(_p()[n].nameKey),Bo=(n,e="dk-app")=>{let t=document.createElement("button");return t.className=e,t.title=$o(n),t.innerHTML=Ke(n,"dock")+`<span>${$o(n)}</span>`,t.onclick=()=>Ie(n),t},Fo=()=>wt().find(n=>n.el.classList.contains("focus"))||null;var Wi={},qi=null,sy=null,Ge=null,oy={active:()=>!!document.body.dataset.desk&&!!Ge,host:()=>Ge&&Ge.host()||document.getElementById("screen"),onOpen:n=>Ge&&Ge.onOpen&&Ge.onOpen(n),sync:()=>Ge&&Ge.sync&&Ge.sync(),onMax:n=>Ge&&Ge.onMax&&Ge.onMax(n),get noDrag(){return!!(Ge&&Ge.noDrag)},scale:()=>Ge&&Ge.scale?Ge.scale():1,onMoved:()=>Ge&&Ge.onMoved&&Ge.onMoved()};Object.defineProperty(oy,"scale",{value:()=>Ge&&Ge.scale?Ge.scale():null});function ry(){let n=document.body.dataset.desk;qi&&(qi.remove(),qi=null),Ge=null,sy=null,!(!n||!Wi[n])&&(sy=n,xm(),qi=document.createElement("div"),qi.id="deskroot",qi.className="desk-"+n,document.getElementById("root").appendChild(qi),Ge=Wi[n](qi),Ge.sync&&Ge.sync())}function ay(){window.__omniDesk=oy,ry(),document.addEventListener("omni:ui",()=>setTimeout(ry,0)),document.getElementById("tb-home").addEventListener("click",n=>{if(!Ge)return;n.stopImmediatePropagation(),n.preventDefault();let e=wt(),t=e.some(i=>!i.el.classList.contains("min"));e.forEach(i=>i.el.classList.toggle("min",t)),!t&&e[0]?Xt(e[e.length-1].id):Ge.sync&&Ge.sync()},!0),window.addEventListener("keydown",n=>{Ge&&Ge.key&&Ge.key(n)&&(n.preventDefault(),n.stopImmediatePropagation())},!0)}function ly(){return new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}function wp(n){try{let e=JSON.parse(localStorage.getItem(n)||"null");return e&&e.v}catch{return null}}function cy(){let n=wp("omni.tvpray."+new Date().toISOString().slice(0,10));if(!n)return"\u2026";let e=new Date;for(let t of["Fajr","Dhuhr","Asr","Maghrib","Isha"]){let[i,s]=n[t].split(":"),r=new Date;if(r.setHours(+i,+s,0,0),r>e)return l(t)+" "+n[t]}return l("Fajr")+" "+n.Fajr}function ME(n,e){n.innerHTML="",wt().forEach(t=>{let i=document.createElement("button");i.className="dk-chip"+(t.el.classList.contains("focus")&&!t.el.classList.contains("min")?" on":"")+(t.el.classList.contains("min")?" min":""),i.innerHTML=Ke(t.appId,"mini")+`<span>${l(t.titleKey)}</span>`,i.onclick=()=>{t.el.classList.contains("focus")&&!t.el.classList.contains("min")?(t.el.classList.add("min"),Ge.sync()):Xt(t.id)},n.appendChild(i)})}Wi.orbit=n=>{n.innerHTML=`<div class="ob-shell"><div class="ob-layer"></div><div class="ob-tray"></div><div class="ob-ring" hidden></div><button class="ob-orb" aria-label="Apps"><i></i></button><div class="ob-mini g"></div><div class="ob-hint muted small">${l("Drag the background to pan. Ctrl + wheel zooms. Hold the orb and flick toward an app.")}</div></div>`;let e=n.querySelector(".ob-shell"),t=n.querySelector(".ob-layer"),i=n.querySelector(".ob-ring"),s=n.querySelector(".ob-orb"),r=n.querySelector(".ob-mini"),o=n.querySelector(".ob-tray"),a=0,d=0,c=1,u=null,m=()=>e.clientWidth,p=()=>e.clientHeight,h=E=>{t.style.transition=E?"transform .45s cubic-bezier(.2,.9,.25,1)":"none",t.style.transform=`translate(${a}px,${d}px) scale(${c})`,e.style.backgroundPosition=`${a}px ${d}px`,e.style.backgroundSize=`${40*c}px ${40*c}px`,v()},f=E=>({x:E.el.offsetLeft,y:E.el.offsetTop,w:E.el.offsetWidth,h:E.el.offsetHeight}),y=E=>{let w=f(E);a=m()/2-(w.x+w.w/2)*c,d=p()/2-(w.y+w.h/2)*c,h(!0)},g=E=>{let w=f(E);c=Math.min(1.5,Math.max(.35,Math.min(m()/(w.w+80),p()/(w.h+120)))),y(E)};function v(){let E=wt(),w=-a/c,M=-d/c,S=w+m()/c,k=M+p()/c,N=w,O=M,$=S,P=k;E.forEach(J=>{let j=f(J);N=Math.min(N,j.x),O=Math.min(O,j.y),$=Math.max($,j.x+j.w),P=Math.max(P,j.y+j.h)});let F=190,W=116,I=Math.min(F/($-N),W/(P-O));r.innerHTML=E.map(J=>{let j=f(J);return`<i style="left:${(j.x-N)*I}px;top:${(j.y-O)*I}px;width:${j.w*I}px;height:${j.h*I}px" class="${J.el.classList.contains("focus")?"f":""}"></i>`}).join("")+`<i class="vp" style="left:${(w-N)*I}px;top:${(M-O)*I}px;width:${(S-w)*I}px;height:${(k-M)*I}px"></i>`,r._m={x0:N,y0:O,k:I}}r.onpointerdown=E=>{let w=r._m;if(!w)return;let M=r.getBoundingClientRect(),S=O=>{let $=(O.clientX-M.left)/w.k+w.x0,P=(O.clientY-M.top)/w.k+w.y0;a=m()/2-$*c,d=p()/2-P*c,h(!1)};S(E);let k=O=>S(O),N=()=>{removeEventListener("pointermove",k),removeEventListener("pointerup",N)};addEventListener("pointermove",k),addEventListener("pointerup",N)},e.addEventListener("pointerdown",E=>{if(E.target!==e&&E.target!==t)return;let w=E.clientX-a,M=E.clientY-d;i.hidden=!0;let S=N=>{a=N.clientX-w,d=N.clientY-M,h(!1)},k=()=>{removeEventListener("pointermove",S),removeEventListener("pointerup",k)};addEventListener("pointermove",S),addEventListener("pointerup",k)}),e.addEventListener("wheel",E=>{if(!E.target.closest(".window .w-body")){if(E.preventDefault(),E.ctrlKey){let w=Math.min(1.6,Math.max(.3,c*(E.deltaY<0?1.1:.9))),M=(E.clientX-a)/c,S=(E.clientY-48-d)/c;c=w,a=E.clientX-M*c,d=E.clientY-48-S*c}else a-=E.deltaX,d-=E.deltaY;h(!1)}},{passive:!1});let x=Fs().slice(0,14);(()=>{i.innerHTML="",x.forEach((E,w)=>{let M=(200+140*w/(x.length-1))*Math.PI/180,S=Math.min(220,120+x.length*8),k=Bo(E,"ob-app");k.style.left=`calc(50% + ${(S*Math.cos(M)).toFixed(0)}px)`,k.style.bottom=`${(-S*Math.sin(M)+12).toFixed(0)}px`,k.style.transitionDelay=w*18+"ms",k.dataset.id=E,k.onclick=()=>{Ie(E),i.hidden=!0},i.appendChild(k)})})();let b=!1,A=!1;s.onpointerdown=E=>{A=!1,b=i.hidden,i.hidden=!1,requestAnimationFrame(()=>i.classList.add("on"));let w=E.clientX,M=E.clientY,S=N=>{if(Math.hypot(N.clientX-w,N.clientY-M)>10&&(A=!0),A){let O=document.elementFromPoint(N.clientX,N.clientY);i.querySelectorAll(".ob-app").forEach($=>$.classList.toggle("hot",$===(O&&O.closest(".ob-app"))))}},k=N=>{if(removeEventListener("pointermove",S),removeEventListener("pointerup",k),A){let O=document.elementFromPoint(N.clientX,N.clientY),$=O&&O.closest(".ob-app");$&&Ie($.dataset.id),i.hidden=!0,i.classList.remove("on")}else b||(i.hidden=!0,i.classList.remove("on"))};addEventListener("pointermove",S),addEventListener("pointerup",k)};let T={host:()=>t,noDrag:!1,scale:()=>c,onMoved:v,onOpen(E){let w=wt().length-1,M=(m()/2-a)/c,S=(p()/2-d)/c;E.el.style.left=M-380+w%4*46-60+"px",E.el.style.top=S-260+w%4*36-30+"px"},onMax(E){g(E)},sync(){ME(o);let E=Fo();if(E&&E!==u){u=E;let w=f(E),M=w.x*c+a,S=w.y*c+d;(M<0||S<0||M+w.w*c>m()||S+w.h*c>p())&&y(E)}v()},key(E){return E.ctrlKey&&E.key.toLowerCase()==="k"||E.key===" "&&E.altKey?(i.hidden=!i.hidden,i.classList.toggle("on",!i.hidden),!0):E.key==="Escape"&&!i.hidden?(i.hidden=!0,!0):!1}};return h(!1),T};Wi.lanes=n=>{let e=["WORK","WORLD","MEDIA"],t={browser:0,files:0,market:0,store:0,settings:0,world:1,creator:1,identity:1,tv:2,notes:2,clock:2,calc:2};n.innerHTML=`<div class="ln-shell"><div class="ln-bar g"><span>\u2318</span><input class="ln-q" placeholder="${l("Search apps, windows, worlds, or type a cortex:// address")}" autocomplete="off"><kbd>Ctrl+K</kbd></div><div class="ln-res g" hidden></div><div class="ln-lanes">${e.map((m,p)=>`<section class="ln-lane empty" data-l="${p}"><div class="ln-h"><b>${l(m)}</b><span class="ln-chips"></span><span class="ln-sug"></span></div><div class="ln-row"></div></section>`).join("")}</div></div>`;let i=[...n.querySelectorAll(".ln-lane")],s=n.querySelector(".ln-q"),r=n.querySelector(".ln-res"),o=m=>L.get("laneOf",{})[m]??t[m]??0,a=["browser world files","world creator identity","tv notes clock"];i.forEach((m,p)=>{let h=m.querySelector(".ln-sug");a[p].split(" ").filter(f=>_p()[f]).forEach(f=>{let y=document.createElement("button");y.className="dk-chip",y.innerHTML=Ke(f,"mini")+`<span>${$o(f)}</span>`,y.onclick=()=>{let g=L.get("laneOf",{});g[f]=p,L.set("laneOf",g),Ie(f)},h.appendChild(y)})});let d=(m,p,h)=>{let f=m.el.parentElement,y=i.findIndex(g=>g.contains(m.el));if(h){let g=Math.min(i.length-1,Math.max(0,y+h));i[g].querySelector(".ln-row").appendChild(m.el);let v=L.get("laneOf",{});v[m.appId]=g,L.set("laneOf",v)}else{let g=p<0?m.el.previousElementSibling:m.el.nextElementSibling;g&&(p<0?f.insertBefore(m.el,g):f.insertBefore(g,m.el))}u.sync(),m.el.scrollIntoView({inline:"nearest",block:"nearest",behavior:"smooth"})},c=()=>{let m=s.value.trim().toLowerCase();if(!m){r.hidden=!0;return}let p=[];wt().filter(h=>l(h.titleKey).toLowerCase().includes(m)).forEach(h=>p.push({k:l("Switch to"),n:l(h.titleKey),f:()=>Xt(h.id)})),Fs().filter(h=>$o(h).toLowerCase().includes(m)).forEach(h=>p.push({k:l("Open"),n:$o(h),f:()=>Ie(h)})),un(m).filter(h=>h.type!=="app").slice(0,6).forEach(h=>p.push({k:l("Go"),n:h.title,f:()=>h.address&&window.__omni.openAddress(h.address)})),m.startsWith("cortex://")&&p.unshift({k:l("Go"),n:m,f:()=>window.__omni.openAddress(m)}),r.hidden=!p.length,r.innerHTML=p.slice(0,9).map((h,f)=>`<button data-i="${f}"><em>${h.k}</em><span></span></button>`).join(""),r.querySelectorAll("button").forEach((h,f)=>{h.querySelector("span").textContent=p[f].n,h.onclick=()=>{p[f].f(),s.value="",r.hidden=!0}}),r._items=p};s.oninput=c,s.onkeydown=m=>{m.key==="Enter"&&r._items&&r._items[0]&&(r._items[0].f(),s.value="",r.hidden=!0),m.key==="Escape"&&(s.value="",r.hidden=!0,s.blur())};let u={host:()=>i[0].querySelector(".ln-row"),noDrag:!0,onOpen(m){let p=o(m.appId);i[p].querySelector(".ln-row").appendChild(m.el);let h=m.el.querySelector(".w-actions");h.insertAdjacentHTML("afterbegin",'<button class="ln-mv" data-m="l" title="\u2190">\u25C0</button><button class="ln-mv" data-m="r" title="\u2192">\u25B6</button><button class="ln-mv" data-m="u" title="\u2191">\u25B2</button><button class="ln-mv" data-m="d" title="\u2193">\u25BC</button>'),h.querySelectorAll(".ln-mv").forEach(f=>f.onclick=y=>{y.stopPropagation();let g=f.dataset.m;d(m,g==="l"?-1:g==="r"?1:0,g==="u"?-1:g==="d"?1:0)})},onMax(m){m.el.classList.toggle("wide"),m.el.scrollIntoView({inline:"nearest",behavior:"smooth"})},sync(){i.forEach(p=>{let h=[...p.querySelectorAll(".window")];p.classList.toggle("empty",h.filter(y=>!y.classList.contains("min")).length===0);let f=p.querySelector(".ln-chips");f.innerHTML="",h.filter(y=>y.classList.contains("min")).forEach(y=>{let g=wt().find(x=>x.el===y);if(!g)return;let v=document.createElement("button");v.className="dk-chip min",v.innerHTML=Ke(g.appId,"mini")+`<span>${l(g.titleKey)}</span>`,v.onclick=()=>Xt(g.id),f.appendChild(v)}),p.classList.toggle("on",h.some(y=>y.classList.contains("focus")&&!y.classList.contains("min")))});let m=Fo();m&&!m.el.classList.contains("min")&&m.el.scrollIntoView({inline:"nearest",block:"nearest",behavior:"smooth"})},key(m){if(m.ctrlKey&&m.key.toLowerCase()==="k")return s.focus(),s.select(),!0;if(m.altKey&&m.shiftKey&&m.key.startsWith("Arrow")){let p=Fo();if(p){let h=m.key;return d(p,h==="ArrowLeft"?-1:h==="ArrowRight"?1:0,h==="ArrowUp"?-1:h==="ArrowDown"?1:0),!0}}return!1}};return u};Wi.deck=n=>{n.innerHTML=`<div class="dc-shell"><div class="dc-ribbon"><div class="g wd"><span>${l("Time")}</span><b class="dc-t"></b></div><div class="g wd"><span>${l("Next prayer")}</span><b class="dc-p"></b></div><div class="g wd"><span>${l("Weather")}</span><b class="dc-w"></b></div><div class="g wd dc-ctx"><span>${l("Front card")}</span><b class="dc-c"></b></div></div><div class="dc-main"></div><div class="dc-hand"></div></div>`;let e=n.querySelector(".dc-main"),t=n.querySelector(".dc-hand"),i=new Set,s=[],r=()=>{n.querySelector(".dc-t").textContent=ly(),n.querySelector(".dc-p").textContent=cy();let c=wp("omni.tvwx");n.querySelector(".dc-w").textContent=c?c.c+"\xB0C":"\u2026"};r();let o=setInterval(()=>{if(!n.isConnected)return clearInterval(o);r()},2e4),a=()=>{let c=e.querySelector(".dc-empty");return c||(c=document.createElement("div"),c.className="dc-empty g",c.innerHTML=`<h2>${l("Pick an app to deal your first card")}</h2><div class="dc-grid"></div>`,Fs().forEach(u=>c.querySelector(".dc-grid").appendChild(Bo(u))),e.appendChild(c)),c},d={host:()=>e,noDrag:!0,onOpen(c){let u=c.el.querySelector(".w-actions");u.insertAdjacentHTML("afterbegin",`<button class="dc-pin" title="${l("Pin side by side")}">\u21C5</button>`),u.querySelector(".dc-pin").onclick=m=>{m.stopPropagation(),d.onMax(c)}},onMax(c){i.has(c.id)?i.delete(c.id):i.add(c.id),d.sync()},sync(){let c=wt(),u=Fo(),m=u&&!u.el.classList.contains("min")?u:null;if(m){let g=s.indexOf(m.id);g>=0&&s.splice(g,1),s.push(m.id)}let p=new Set;c.forEach(g=>{!g.el.classList.contains("min")&&(i.has(g.id)||g===m)&&p.add(g.id)}),c.forEach(g=>{g.el.classList.toggle("deck-off",!p.has(g.id)),g.el.classList.toggle("deck-front",g===m)}),e.classList.toggle("has",p.size>0);let h=e.querySelector(".dc-empty");p.size?h&&(h.hidden=!0):a().hidden=!1;let f=c.filter(g=>!p.has(g.id)).sort((g,v)=>s.indexOf(v.id)-s.indexOf(g.id));t.innerHTML="";let y=f.length;f.forEach((g,v)=>{let x=document.createElement("button");x.className="g dc-card";let _=v-(y-1)/2;x.style.cssText=`left:calc(50% + ${_*112-80}px);transform:rotate(${_*5}deg) translateY(${Math.abs(_)*7}px);z-index:${10-Math.abs(Math.round(_))}`,x.innerHTML=`${Ke(g.appId,"mini")}<b>${l(g.titleKey)}</b><i></i><i></i><i style="width:60%"></i><u class="dc-x" title="${l("Close")}">\u2715</u>`;let b=0;x.onpointerdown=A=>{b=A.clientY},x.onpointerup=A=>{if(A.target.closest(".dc-x")){wi(g.id);return}b-A.clientY>50?(i.add(g.id),g.el.classList.remove("min"),Xt(g.id)):Xt(g.id)},t.appendChild(x)}),n.querySelector(".dc-c").textContent=m?l(m.titleKey)+(p.size>1?` + ${p.size-1}`:""):"\u2014"},key(c){if(c.altKey&&(c.key==="ArrowLeft"||c.key==="ArrowRight")){let u=wt();if(u.length<2)return!0;let m=Fo(),p=u.indexOf(m);return Xt(u[(p+(c.key==="ArrowRight"?1:-1)+u.length)%u.length].id),!0}return!1}};return d};Wi.mosaic=n=>{n.innerHTML=`<div class="ms-shell"><nav class="ms-dock g"></nav><div class="ms-grid"></div><div class="ms-empty g"><h2>${l("Windows tile themselves")}</h2><p class="muted">${l("Open apps from the left dock. They share the screen automatically. Double-click a title to make it the main tile.")}</p></div></div>`;let e=n.querySelector(".ms-dock"),t=n.querySelector(".ms-grid"),i=n.querySelector(".ms-empty");return Fs().forEach(s=>{let r=Bo(s,"ms-ico");r.innerHTML=Ke(s,"dock"),e.appendChild(r)}),{host:()=>t,noDrag:!0,onMax(s){t.insertBefore(s.el,t.firstChild),this.sync()},sync(){let s=[...t.children].filter(a=>!a.classList.contains("min")),r=s.length;i.hidden=r>0,t.dataset.n=Math.min(r,6);let o=Math.ceil(Math.sqrt(r));t.style.gridTemplateColumns=r===3?"1.35fr 1fr":r>3?`repeat(${o}, 1fr)`:r===2?"1fr 1fr":"1fr",t.style.gridTemplateRows=r===3?"1fr 1fr":r>3?`repeat(${Math.ceil(r/o)}, 1fr)`:"1fr",s.forEach((a,d)=>{a.style.gridRow=r===3&&d===0?"1 / span 2":""}),e.querySelectorAll(".ms-ico").forEach((a,d)=>{let c=Fs()[d];a.classList.toggle("run",wt().some(u=>u.appId===c))})}}};Wi.carousel=n=>{n.innerHTML=`<div class="cr-shell"><div class="cr-stage"></div><div class="cr-empty g"><h2>${l("Flip through your windows")}</h2><p class="muted">${l("Open an app from the bar below. Use Alt + Left and Right, or tap a side window, to flip.")}</p></div><div class="cr-bar g"></div></div>`;let e=n.querySelector(".cr-stage"),t=n.querySelector(".cr-bar"),i=n.querySelector(".cr-empty");return Fs().forEach(s=>{let r=Bo(s,"cr-app");r.innerHTML=Ke(s,"dock"),t.appendChild(r)}),e.addEventListener("click",s=>{let r=s.target.closest(".window");if(r&&!r.classList.contains("focus")){s.stopPropagation(),s.preventDefault();let o=wt().find(a=>a.el===r);o&&Xt(o.id)}},!0),{host:()=>e,noDrag:!0,onMax(){},sync(){let s=wt().filter(o=>!o.el.classList.contains("min"));i.hidden=s.length>0;let r=Math.max(0,s.findIndex(o=>o.el.classList.contains("focus")));s.forEach((o,a)=>{let d=a-r,c=o.el;c.style.transform=`translateX(${d*62}%) translateZ(${-Math.abs(d)*120}px) rotateY(${-Math.sign(d)*30}deg)`,c.style.opacity=Math.abs(d)>2?0:1-Math.abs(d)*.25,c.style.zIndex=50-Math.abs(d),c.style.pointerEvents=Math.abs(d)>2?"none":"",c.classList.toggle("cr-side",d!==0)})},key(s){if(s.altKey&&(s.key==="ArrowLeft"||s.key==="ArrowRight")){let r=wt().filter(a=>!a.el.classList.contains("min"));if(r.length<2)return!0;let o=r.findIndex(a=>a.el.classList.contains("focus"));return Xt(r[(o+(s.key==="ArrowRight"?1:-1)+r.length)%r.length].id),!0}return!1}}};Wi.panels=n=>{n.innerHTML=`<div class="pn-shell"><div class="pn-board"><div class="g pn-w"><span>${l("Time")}</span><b class="pn-t"></b></div><div class="g pn-w"><span>${l("Next prayer")}</span><b class="pn-p"></b></div><div class="g pn-w"><span>${l("Weather")}</span><b class="pn-wx"></b></div><div class="pn-apps"></div></div><div class="pn-stack"></div></div>`;let e=n.querySelector(".pn-stack"),t=n.querySelector(".pn-apps");Fs().forEach(r=>t.appendChild(Bo(r)));let i=()=>{n.querySelector(".pn-t").textContent=ly(),n.querySelector(".pn-p").textContent=cy();let r=wp("omni.tvwx");n.querySelector(".pn-wx").textContent=r?r.c+"\xB0C":"\u2026"};i();let s=setInterval(()=>{if(!n.isConnected)return clearInterval(s);i()},2e4);return{host:()=>e,noDrag:!0,onMax(r){r.el.classList.toggle("pn-full")},sync(){let r=wt().filter(d=>!d.el.classList.contains("min")),o=r.findIndex(d=>d.el.classList.contains("focus")),a=r.map((d,c)=>({w:d,i:c})).sort((d,c)=>(d.i===o)-(c.i===o));a.forEach(({w:d},c)=>{let u=a.length-1-c;d.el.style.setProperty("--back",u),d.el.style.zIndex=30+c,d.el.classList.toggle("pn-back",u>0)}),n.querySelector(".pn-board").classList.toggle("dim",r.length>0)},key(r){return!1}}};function dy(){window.__omni=window.__omni||{},window.__omni.openAddress=EE,window.addEventListener("hashchange",hy)}function uy(){hy()}function hy(){let n=location.hash;n.startsWith("#/app/")&&Ie(n.slice(6))}function EE(n){if(/^https?:\/\//.test(n)){Ie("browser",{params:{address:n}});return}let e=ro(n);e&&(e.type==="home"?Ie("browser",{params:{address:n}}):e.type==="app"?Ie(e.app):Ie("browser",{params:{address:n}}))}Oe();function py(n,e){let t=document.getElementById(n);return t||(t=document.createElement("div"),t.id=n,t.className=e,t.hidden=!0,document.getElementById("root").appendChild(t)),t}function fy(){let n=py("start-menu","glass"),e=py("switcher","glass-wrap"),t=()=>{n.hidden=!0,e.hidden=!0};function i(){let{APPS:o}=window.__omni,a=Object.keys(o).filter(c=>c!=="home");n.innerHTML=`
      <input id="sm-q" placeholder="${l("Search apps, worlds, files, or type a cortex:// address")}" autocomplete="off">
      <div class="sm-grid" id="sm-grid">${a.map(c=>`<button class="app-icon" data-app="${c}">${Ke(c)}<span class="ai-name">${l(o[c].nameKey)}</span></button>`).join("")}</div>
      ${It()?`<h3 class="os-sec">${l("Phone apps")}</h3><div class="sm-grid" id="sm-native">${Zn().map(as).join("")}</div>`:""}
      <div class="sm-foot"><span class="muted small">${l("CORTEX is a web OS that runs in your browser, not a native operating system.")}</span>
        <span class="sm-actions"><button class="ghost small" id="sm-home">${l("Home screen")}</button><button class="ghost small" id="sm-reload">${l("Restart")}</button></span></div>`,Zs(n,null),n.querySelectorAll("[data-app]").forEach(c=>c.onclick=()=>{t(),Ie(c.dataset.app)}),n.querySelectorAll(".app-icon.native").forEach(c=>c.addEventListener("click",()=>t())),n.querySelector("#sm-home").onclick=()=>{t(),An(),document.getElementById("tb-home").click()},n.querySelector("#sm-reload").onclick=()=>location.reload();let d=n.querySelector("#sm-q");d.oninput=()=>{let c=d.value.trim(),u=n.querySelector("#sm-grid");if(!c){i(),n.querySelector("#sm-q").focus();return}let m=un(c),p=n.querySelector("#sm-native");p&&(p.hidden=!0);let h=Aa(c);u.innerHTML=h.map(f=>`<button class="sr block" data-pkg2="${f.pkg}"><b></b><span class="sr-type">${l("Phone app")}</span></button>`).join("")+(m.length?m.slice(0,12).map((f,y)=>`<button class="sr block" data-i="${y}"><span>${f.icon}</span><b>${f.title}</b></button>`).join(""):h.length?"":`<p class="muted">${l("No results.")}</p>`),u.querySelectorAll("[data-pkg2]").forEach((f,y)=>{f.querySelector("b").textContent=h[y].label,f.onclick=()=>{t(),hn(h[y].pkg)}}),u.className="sm-list",u.querySelectorAll("[data-i]").forEach(f=>f.onclick=()=>{let y=m[+f.dataset.i];t(),y.type==="app"?Ie(y.id):y.address&&window.__omni.openAddress(y.address)})},d.onkeydown=c=>{if(c.key!=="Enter")return;let u=d.value.trim();if(u.startsWith("cortex://")){t(),window.__omni.openAddress(u);return}let m=n.querySelector("[data-i]");m&&m.click()}}function s(){e.hidden=!0,n.hidden?(i(),n.hidden=!1):n.hidden=!0}document.addEventListener("omni:start",s);function r(){let o=wt();e.innerHTML=`<div class="sw-head"><b>${l("Open apps")}</b><button class="ghost small" id="sw-clear">${l("Close all")}</button></div>
      <div class="sw-cards">${o.length?o.map(a=>`<div class="sw-card glass" data-id="${a.id}">
        ${Ke(a.appId)}<b>${l(a.titleKey)}</b><button class="sw-x" data-x="${a.id}" aria-label="${l("Close")}">\u2715</button></div>`).join(""):`<p class="muted">${l("No apps are open.")}</p>`}</div>`,e.querySelectorAll(".sw-card").forEach(a=>a.onclick=d=>{d.target.closest("[data-x]")||(e.hidden=!0,Xt(a.dataset.id))}),e.querySelectorAll("[data-x]").forEach(a=>a.onclick=()=>{wi(a.dataset.x),r()}),e.querySelector("#sw-clear").onclick=()=>{An(),e.hidden=!0}}document.getElementById("tb-switch").onclick=()=>{n.hidden=!0,e.hidden?(r(),e.hidden=!1):e.hidden=!0},e.addEventListener("click",o=>{o.target===e&&(e.hidden=!0)}),window.addEventListener("keydown",o=>{if((o.ctrlKey||o.metaKey)&&o.key.toLowerCase()==="k"){o.preventDefault(),s();return}if(o.key==="Escape"){t();return}o.altKey&&o.key.toLowerCase()==="w"&&(o.preventDefault(),qr()),o.altKey&&o.key.toLowerCase()==="q"&&(o.preventDefault(),Uf())}),document.addEventListener("pointerdown",o=>{!n.hidden&&!o.target.closest("#start-menu")&&!o.target.closest("#start-btn")&&(n.hidden=!0)},!0)}function my(){let n=navigator.userAgent||"",e=s=>window.matchMedia&&window.matchMedia(s).matches;if(!(/; wv\)/.test(n)||/Version\/[\d.]+ Chrome/.test(n)&&/Android/.test(n)&&/wv/.test(n)||e("(display-mode: standalone)")||e("(display-mode: fullscreen)")||new URL(location.href).searchParams.has("launcher")))return;document.body.classList.add("launcher");try{window.OmniNative&&window.OmniNative.setImmersive&&window.OmniNative.setImmersive(!0)}catch{}let i=()=>{try{history.pushState({omniGuard:1},"")}catch{}};try{history.replaceState({omniBase:1},"")}catch{}i(),i(),window.addEventListener("popstate",()=>{let s=document.getElementById("start-menu"),r=document.getElementById("switcher"),o=document.getElementById("lang-modal"),a=document.getElementById("notif-panel"),d=document.getElementById("shade");d&&d.classList.contains("open")?document.getElementById("sh-close").click():o&&!o.hidden?o.hidden=!0:a&&!a.hidden?a.hidden=!0:s&&!s.hidden?s.hidden=!0:r&&!r.hidden?r.hidden=!0:wt().length&&qr(),i()})}var gy="cortex:system:recovery:v1",bp="cortex-backup-v1";var Gn=new Map,AE=0;function Sp(){try{return typeof localStorage<"u"?localStorage:null}catch{return null}}function Bs(n){try{let e=JSON.stringify(n);return e===void 0||e.length>2097152?null:JSON.parse(e)}catch{return null}}function zo(n){let e=2166136261;for(let t=0;t<n.length;t++)e^=n.charCodeAt(t),e=Math.imul(e,16777619);return(e>>>0).toString(16).padStart(8,"0")}function Mp(n,e={}){try{typeof document<"u"&&typeof CustomEvent<"u"&&document.dispatchEvent(new CustomEvent(`cortex:recovery-${n}`,{detail:e}))}catch{}}function vy(){let n=Sp();if(!n)return!1;try{let e=[...Gn.values()].slice(-20),t=JSON.stringify(e);return t.length>2097152?!1:(n.setItem(gy,t),!0)}catch{return!1}}function TE(){let n=Sp();if(n)try{let e=JSON.parse(n.getItem(gy)||"[]");if(!Array.isArray(e))return;for(let t of e.slice(-20)){if(!t||typeof t.id!="string"||typeof t.label!="string"||!Number.isFinite(t.createdAt)||typeof t.checksum!="string")continue;let i=Bs(t.data);if(i===null)continue;let s=JSON.stringify({id:t.id,label:t.label,createdAt:t.createdAt,data:i});zo(s)===t.checksum&&Gn.set(t.id,{...t,data:i})}}catch{Mp("storage-corrupt")}}TE();function Ho(n,e,t={}){let i=Bs(e);if(i===null)return{ok:!1,reason:"invalid-or-too-large-data"};let s=`rp-${Date.now().toString(36)}-${++AE}`,r={id:s,label:String(n||"Restore point").slice(0,80),createdAt:Date.now(),data:i};for(r.checksum=zo(JSON.stringify(r)),Gn.set(s,r);Gn.size>20;)Gn.delete(Gn.keys().next().value);let o=vy();return Mp("restore-point-created",{id:s,label:r.label,persisted:o}),{ok:!0,id:s,persisted:o}}function mc(){return[...Gn.values()].map(({id:n,label:e,createdAt:t,checksum:i})=>({id:n,label:e,createdAt:t,checksum:i}))}function yy(n){let e=Gn.get(String(n));if(!e)return{ok:!1,reason:"not-found"};let t=Bs(e.data),i=JSON.stringify({id:e.id,label:e.label,createdAt:e.createdAt,data:t});return t===null||zo(i)!==e.checksum?{ok:!1,reason:"integrity-check-failed"}:(Mp("restore-point-read",{id:e.id}),{ok:!0,data:t})}function xy(n){let e=Gn.delete(String(n));return e&&vy(),e}function gc(n,e={}){let t=Bs(n);if(t===null)return{ok:!1,reason:"invalid-or-too-large-data"};let i={format:bp,version:"5.20.0",createdAt:Date.now(),metadata:Bs(e)||{},data:t},s=JSON.stringify(i);return s.length>2097152?{ok:!1,reason:"backup-too-large"}:{ok:!0,backup:JSON.stringify({...i,checksum:zo(s)},null,2)}}function Ep(n){let e;try{e=typeof n=="string"?JSON.parse(n):Bs(n)}catch{return{ok:!1,reason:"invalid-json"}}if(!e||e.format!==bp||typeof e.checksum!="string"||!Number.isFinite(e.createdAt)||!Object.prototype.hasOwnProperty.call(e,"data"))return{ok:!1,reason:"unsupported-format"};let t={format:e.format,version:e.version,createdAt:e.createdAt,metadata:e.metadata||{},data:e.data};if(zo(JSON.stringify(t))!==e.checksum)return{ok:!1,reason:"integrity-check-failed"};let i=Bs(e.data);return i===null?{ok:!1,reason:"invalid-or-too-large-data"}:{ok:!0,backup:{...t,data:i}}}function _y(n,e="Imported backup"){let t=Ep(n);return t.ok?Ho(e,t.backup.data):t}function vc(){return{restorePoints:Gn.size,maxRestorePoints:20,maxBackupBytes:2097152,persistentStorageAvailable:!!Sp(),format:bp}}Oe();var Xn=n=>{try{return n()}catch(e){return{unavailable:!0,error:String(e?.message||e).slice(0,160)}}};function Vo(){return{generatedAt:Date.now(),online:typeof navigator>"u"?null:!!navigator.onLine,core:Xn(aa),resources:Xn(ca),kernel:Xn(da),security:Xn(pa),processes:Xn(ma),memory:Xn(ga),storage:Xn(va),recovery:Xn(vc),restorePoints:Xn(mc)}}function yc(n){if(n==="prune-processes")return{ok:!0,removed:Xn(()=>Qr({keep:20}))};if(n==="restore-point"){let e=Vo();return Ho("System Control Center snapshot",e)}return{ok:!1,reason:"unsupported-action"}}function Ap(){return gc(Vo(),{product:"CORTEX",purpose:"system-diagnostics"})}function wy(n){let e=(t="")=>{let i=Vo(),s=i.processes?.activeCount??"\u2014",r=Array.isArray(i.restorePoints)?i.restorePoints.length:"\u2014";n.innerHTML=`<div class="pad cortex-control">
      <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><h2 style="margin:0">${l("System Control Center")}</h2><p class="muted small">${l("CORTEX runtime diagnostics and maintenance")}</p></div><span class="badge">${i.online===null?l("Status unknown"):i.online?l("Online"):l("Offline")}</span></div>
      ${t?`<p class="muted small" role="status">${t}</p>`:""}
      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:14px 0">
        <section class="card"><b>${s}</b><div class="muted small">${l("Active processes")}</div></section>
        <section class="card"><b>${r}</b><div class="muted small">${l("Restore points")}</div></section>
        <section class="card"><b>${i.core?.apps?.length??"\u2014"}</b><div class="muted small">${l("Tracked apps")}</div></section>
        <section class="card"><b>${i.core?.errors?.length??"\u2014"}</b><div class="muted small">${l("Recent errors")}</div></section>
      </div>
      <h3>${l("Subsystem health")}</h3><div class="list">
        ${[["Core",i.core],["Resources",i.resources],["Kernel",i.kernel],["Security",i.security],["Processes",i.processes],["Memory",i.memory],["Storage",i.storage],["Recovery",i.recovery]].map(([o,a])=>`<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.2))"><span>${l(o)}</span><span class="muted small">${a?.unavailable?l("Unavailable"):l("Responding")}</span></div>`).join("")}
      </div>
      <h3 style="margin-top:18px">${l("Maintenance")}</h3><div class="row" style="gap:8px;flex-wrap:wrap">
        <button class="cta small" id="cc-refresh">${l("Refresh")}</button><button class="ghost small" id="cc-restore">${l("Create restore point")}</button><button class="ghost small" id="cc-backup">${l("Export diagnostics backup")}</button><button class="ghost small" id="cc-prune">${l("Prune old processes")}</button>
      </div><p class="muted small" style="margin-top:12px">${l("Diagnostics are local to this browser. A diagnostics backup does not include credentials, arbitrary app data, or a full device image.")}</p>
    </div>`,n.querySelector("#cc-refresh").onclick=()=>e(l("Diagnostics refreshed.")),n.querySelector("#cc-restore").onclick=()=>{let o=yc("restore-point");e(o.ok?l("Restore point created."):l("Restore point failed: ")+(o.reason||l("unknown error")))},n.querySelector("#cc-prune").onclick=()=>{let o=yc("prune-processes");e(l("Maintenance complete. Removed ")+(o.removed??0)+l(" old process records."))},n.querySelector("#cc-backup").onclick=()=>{let o=Ap();if(!o.ok){e(l("Backup failed: ")+o.reason);return}try{let a=new Blob([o.backup],{type:"application/json"}),d=URL.createObjectURL(a),c=document.createElement("a");c.href=d,c.download=`cortex-diagnostics-${new Date().toISOString().slice(0,10)}.json`,c.click(),setTimeout(()=>URL.revokeObjectURL(d),1e3),e(l("Diagnostics backup exported."))}catch{e(l("Backup created but browser download was unavailable."))}}};e()}var Yn=new Map,Nr=[],Tp=new Set,by=!1,CE=0,Gi=typeof navigator>"u"?null:!!navigator.onLine,Sy=Date.now(),My=null,qo=!1;function Kn(n,e={}){Nr.unshift({id:++CE,type:n,at:Date.now(),...e}),Nr.length>100&&(Nr.length=100);let t=Xi();for(let i of[...Tp])try{i(t)}catch{}}function Xi(){let n=typeof navigator<"u"?navigator.connection||navigator.mozConnection||navigator.webkitConnection:null;return{online:Gi,browserOnline:typeof navigator>"u"?null:!!navigator.onLine,connection:n?{effectiveType:n.effectiveType||null,downlink:Number.isFinite(n.downlink)?n.downlink:null,rtt:Number.isFinite(n.rtt)?n.rtt:null,saveData:!!n.saveData}:null,queuedJobs:Yn.size,flushing:qo,lastChangeAt:Sy,lastFlushAt:My,history:Nr.slice(0,20),limits:{queue:50,history:100}}}function Ey(n){if(typeof n!="function")return()=>{};Tp.add(n);try{n(Xi())}catch{}return()=>Tp.delete(n)}function Ay(n=globalThis){if(by||!n?.addEventListener)return Xi();by=!0;let e=i=>{let s=!!i;Gi!==s&&(Gi=s,Sy=Date.now(),Kn(s?"online":"offline"),s&&Ur())};return n.addEventListener("online",()=>e(!0)),n.addEventListener("offline",()=>e(!1)),n.navigator?.connection?.addEventListener?.("change",()=>Kn("connection-change")),Gi=typeof n.navigator?.onLine=="boolean"?n.navigator.onLine:Gi,Kn("initialized"),Xi()}function Ty(n,e,t={}){if(typeof n!="string"||!n.trim()||typeof e!="function")return{ok:!1,reason:"invalid-job"};if(Yn.has(n))return{ok:!1,reason:"duplicate-id"};if(Yn.size>=50)return{ok:!1,reason:"queue-full"};let i=Math.max(1,Math.min(5,Number(t.maxAttempts)||3));return Yn.set(n,{id:n,run:e,attempts:0,maxAttempts:i,createdAt:Date.now()}),Kn("job-queued",{jobId:n}),Gi===!0&&Ur(),{ok:!0,queued:!0}}async function Ur(){if(qo||Gi===!1)return{ok:!1,reason:qo?"already-flushing":"offline"};qo=!0,My=Date.now();let n=0,e=0;try{for(let[t,i]of[...Yn]){if(Gi===!1)break;i.attempts++;try{let s=await i.run();if(s===!1||s?.ok===!1)throw new Error("job-not-confirmed");Yn.delete(t),n++,Kn("job-completed",{jobId:t,attempts:i.attempts})}catch(s){e++,i.attempts>=i.maxAttempts?(Yn.delete(t),Kn("job-abandoned",{jobId:t,attempts:i.attempts,error:String(s?.message||s).slice(0,120)})):Kn("job-retry",{jobId:t,attempts:i.attempts})}}}finally{qo=!1,Kn("queue-flushed",{completed:n,failed:e,remaining:Yn.size})}return{ok:!0,completed:n,failed:e,remaining:Yn.size}}function Cy(n){let e=Yn.delete(n);return e&&Kn("job-cancelled",{jobId:n}),{ok:e}}function Ry(){let n=Nr.length;return Nr.length=0,Kn("history-cleared",{removed:n}),{ok:!0,removed:n}}Oe();var RE={initialized:"Initialized",online:"Online",offline:"Offline","connection-change":"Connection changed","job-queued":"Task queued","job-completed":"Task completed","job-retry":"Task retry","job-cancelled":"Task cancelled","job-abandoned":"Task abandoned","job-not-confirmed":"Task not confirmed","queue-flushed":"Queue processed","queue-full":"Queue full","history-cleared":"History cleared","already-flushing":"Already processing","duplicate-id":"Duplicate task","invalid-job":"Invalid task",change:"Change"};function ky(n){let e=!1,t=()=>{},i=(s="")=>{if(e||!n?.isConnected)return;let r=Xi(),o=r.connection;n.innerHTML=`<div class="pad">
      <div class="row" style="justify-content:space-between;align-items:center;gap:10px"><div><h2 style="margin:0">${l("Network Manager")}</h2><p class="muted small">${l("Connectivity, connection hints and deferred tasks")}</p></div><span class="badge">${r.online===null?l("Unknown"):r.online?l("Online"):l("Offline")}</span></div>
      ${s?`<p class="muted small" role="status">${s}</p>`:""}
      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:14px 0">
        <section class="card"><b>${r.online===null?"\u2014":r.online?l("Connected"):l("Disconnected")}</b><div class="muted small">${l("Browser status")}</div></section>
        <section class="card"><b>${r.queuedJobs}</b><div class="muted small">${l("Queued tasks")}</div></section>
        <section class="card"><b>${o?.effectiveType||l("Unavailable")}</b><div class="muted small">${l("Effective type")}</div></section>
        <section class="card"><b>${o?.rtt==null?"\u2014":`${o.rtt} ms`}</b><div class="muted small">${l("Estimated RTT")}</div></section>
      </div>
      <p class="muted small">${l("Connection speed and RTT are browser-provided estimates, not an internet speed test. Queue tasks exist only while this page remains open.")}</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="cta small" id="nm-flush" ${r.online===!1||!r.queuedJobs?"disabled":""}>${l("Retry queued tasks")}</button><button class="ghost small" id="nm-clear">${l("Clear event history")}</button></div>
      <h3 style="margin-top:18px">${l("Recent network events")}</h3>
      <div class="list">${r.history.length?r.history.map(a=>`<div class="row" style="justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.2))"><span>${l(RE[a.type]||a.type)}${a.jobId?` \xB7 ${a.jobId}`:""}</span><span class="muted small">${new Date(a.at).toLocaleTimeString()}</span></div>`).join(""):`<p class="muted small">${l("No events recorded.")}</p>`}</div>
    </div>`,n.querySelector("#nm-flush").onclick=async()=>{let a=await Ur();i(a.ok?`${l("Queue processed")}: ${a.completed} ${l("completed")}, ${a.failed} ${l("failed")}.`:`${l("Retry unavailable")}: ${a.reason}.`)},n.querySelector("#nm-clear").onclick=()=>{Ry(),i(l("Event history cleared."))}};return i(),t=Ey(()=>i()),()=>{e=!0,t()}}Oe();qe();var Ly="packageManager",Py=100,Iy=[{id:"cortex-notes",name:"CORTEX Notes",version:"1.2.0",channel:"stable",description:"A lightweight notes app package.",source:"builtin"},{id:"cortex-weather",name:"CORTEX Weather",version:"1.1.0",channel:"stable",description:"A weather dashboard package.",source:"builtin"},{id:"cortex-player",name:"CORTEX Player",version:"1.0.0",channel:"stable",description:"A local media player package.",source:"builtin"}],mi=()=>{let n=L.get(Ly,{});return n&&typeof n=="object"&&!Array.isArray(n)?n:{}},Wo=n=>{L.set(Ly,n)},xc=n=>typeof n=="string"&&/^[a-z0-9][a-z0-9._-]{1,63}$/.test(n);function _c(n){return!!n&&typeof n=="object"&&!Array.isArray(n)&&xc(n.id)&&typeof n.name=="string"&&n.name.trim().length>0&&n.name.length<=80&&typeof n.version=="string"&&/^\d+\.\d+\.\d+$/.test(n.version)&&(n.channel==null||["stable","beta","dev"].includes(n.channel))}function Dy(n,e){let t=String(n).split(".").map(Number),i=String(e).split(".").map(Number);if(t.length!==3||i.length!==3||[...t,...i].some(s=>!Number.isSafeInteger(s)||s<0))return null;for(let s=0;s<3;s++)if(t[s]!==i[s])return t[s]>i[s]?1:-1;return 0}function Go(n,e,t,i=""){n.history=[...n.history||[],{at:Date.now(),action:e,id:t,detail:String(i).slice(0,120)}].slice(-Py)}function wc(){return Iy.map(n=>({...n}))}function Or(){return Object.values(mi().installed||{}).map(n=>({...n}))}function Xo(){return[...mi().history||[]].reverse()}function Yo(n=Iy){if(!Array.isArray(n)||n.some(i=>!_c(i)))return{ok:!1,reason:"invalid-catalog"};let e=mi().installed||{},t=[];for(let i of n){let s=e[i.id];s&&Dy(i.version,s.version)===1&&t.push({id:i.id,name:i.name,current:s.version,available:i.version})}return{ok:!0,checkedAt:Date.now(),updates:t}}function $r(n){if(!_c(n))return{ok:!1,reason:"invalid-manifest"};let e=mi();return e.installed||(e.installed={}),e.installed[n.id]?{ok:!1,reason:"already-installed"}:(e.installed[n.id]={id:n.id,name:n.name.trim(),version:n.version,channel:n.channel||"stable",installedAt:Date.now(),source:n.source||"imported"},Go(e,"install",n.id,n.version),Wo(e),{ok:!0,package:{...e.installed[n.id]}})}function bc(n){if(!_c(n))return{ok:!1,reason:"invalid-manifest"};let e=mi();e.installed||(e.installed={});let t=e.installed[n.id];if(!t)return{ok:!1,reason:"not-installed"};let i=Dy(n.version,t.version);return i===null||i<=0?{ok:!1,reason:i===0?"already-current":"version-not-newer"}:(t.previousVersions=[...t.previousVersions||[],{version:t.version,at:Date.now()}].slice(-10),t.version=n.version,t.updatedAt=Date.now(),t.name=n.name.trim(),Go(e,"update",n.id,`${n.version}`),Wo(e),{ok:!0,package:{...t}})}function Sc(n){if(!xc(n))return{ok:!1,reason:"invalid-id"};let e=mi(),t=e.installed?.[n];if(!t||!t.previousVersions?.length)return{ok:!1,reason:"no-rollback-version"};let i=t.previousVersions.pop(),s=t.version;return t.version=i.version,t.rolledBackAt=Date.now(),Go(e,"rollback",n,`${s} -> ${t.version}`),Wo(e),{ok:!0,package:{...t}}}function Fr(n){if(!xc(n))return{ok:!1,reason:"invalid-id"};let e=mi();return e.installed?.[n]?(delete e.installed[n],Go(e,"uninstall",n),Wo(e),{ok:!0}):{ok:!1,reason:"not-installed"}}function Mc(){let n=mi();return{schema:"cortex.package-state",schemaVersion:1,exportedAt:Date.now(),installed:n.installed||{},history:n.history||[]}}function Cp(n){if(!n||n.schema!=="cortex.package-state"||n.schemaVersion!==1||!n.installed||typeof n.installed!="object"||Array.isArray(n.installed))return{ok:!1,reason:"invalid-backup"};for(let[e,t]of Object.entries(n.installed))if(!xc(e)||!_c(t)||t.id!==e)return{ok:!1,reason:"invalid-package-entry"};return n.history!=null&&(!Array.isArray(n.history)||n.history.length>Py)?{ok:!1,reason:"invalid-history"}:{ok:!0}}function Ny(n){let e=Cp(n);if(!e.ok)return e;let t=mi();return t.installed=Object.fromEntries(Object.entries(n.installed).map(([i,s])=>[i,{id:i,name:s.name,version:s.version,channel:s.channel||"stable",installedAt:Number(s.installedAt)||Date.now(),source:s.source||"backup"}])),Go(t,"import-state","*",`${Object.keys(t.installed).length} packages`),Wo(t),{ok:!0,count:Object.keys(t.installed).length}}function Uy(n){let e="",t=()=>{let i=wc(),s=Or(),r=new Map(s.map(d=>[d.id,d])),o=Yo(),a=new Set(o.ok?o.updates.map(d=>d.id):[]);n.innerHTML=`<div class="pad"><h2>${Me("package")} ${l("Update & Package Manager")}</h2><p class="muted small">${l("Manage package records, versions and rollback history")}</p>${e?`<p class="muted small" role="status">${e}</p>`:""}
      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:14px 0"><section class="card"><b>${s.length}</b><div class="muted small">${l("Installed packages")}</div></section><section class="card"><b>${o.updates?.length||0}</b><div class="muted small">${l("Available updates")}</div></section><section class="card"><b>${Xo().length}</b><div class="muted small">${l("Recent actions")}</div></section></div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="ghost small" id="pm-export">${l("Export package state")}</button><button class="ghost small" id="pm-refresh">${l("Check updates")}</button></div><h3>${l("Built-in catalog")}</h3><div class="list">${i.map(d=>{let c=r.get(d.id);return`<section class="card" style="margin:8px 0"><div class="row" style="justify-content:space-between;gap:8px"><b>${l(d.name)}</b><span class="badge">v${c?.version||d.version}</span></div><p class="muted small">${l(d.description)}</p><div class="row" style="gap:8px;flex-wrap:wrap">${c?`<button class="ghost small" data-remove="${d.id}">${l("Remove")}</button>${a.has(d.id)?`<button class="cta small" data-update="${d.id}">${l("Update to")} ${d.version}</button>`:""}${c.previousVersions?.length?`<button class="ghost small" data-rollback="${d.id}">${l("Rollback")}</button>`:""}`:`<button class="cta small" data-install="${d.id}">${l("Install")}</button>`}</div></section>`}).join("")}</div>
      <h3>${l("Recent package actions")}</h3><div class="list">${Xo().slice(0,8).map(d=>`<div class="row" style="justify-content:space-between;padding:6px 0"><span>${d.action} \xB7 ${d.id}</span><span class="muted small">${new Date(d.at).toLocaleString()}</span></div>`).join("")||`<p class="muted small">${l("No actions yet.")}</p>`}</div>
      <p class="muted small">${l("This release manages trusted built-in package metadata only. It does not download or execute third-party code, and update checks use the bundled catalog.")}</p></div>`,n.querySelector("#pm-refresh").onclick=()=>{let d=Yo();e=d.ok?`${d.updates.length} ${l("update(s) found.")}`:l("Catalog validation failed."),t()},n.querySelector("#pm-export").onclick=()=>{let d=Mc(),c=new Blob([JSON.stringify(d,null,2)],{type:"application/json"}),u=URL.createObjectURL(c),m=document.createElement("a");m.href=u,m.download="cortex-package-state.json",m.click(),setTimeout(()=>URL.revokeObjectURL(u),1e3),e=l("Package state exported."),t()},n.querySelectorAll("[data-install]").forEach(d=>d.onclick=()=>{let c=i.find(m=>m.id===d.dataset.install),u=$r(c);e=u.ok?`${l(c.name)} ${l("installed.")}`:`${l("Install failed")}: ${u.reason}`,t()}),n.querySelectorAll("[data-remove]").forEach(d=>d.onclick=()=>{let c=Fr(d.dataset.remove);e=c.ok?l("Package removed."):`${l("Remove failed")}: ${c.reason}`,t()}),n.querySelectorAll("[data-update]").forEach(d=>d.onclick=()=>{let c=i.find(m=>m.id===d.dataset.update),u=bc(c);e=u.ok?`${l(c.name)} ${l("updated.")}`:`${l("Update failed")}: ${u.reason}`,t()}),n.querySelectorAll("[data-rollback]").forEach(d=>d.onclick=()=>{let c=Sc(d.dataset.rollback);e=c.ok?`${l("Rolled back to")} ${c.package.version}.`:`${l("Rollback failed")}: ${c.reason}`,t()})};t()}qe();qe();var Oy="developerIdentity",$y=100,Fy=200,kE=/^[a-z][a-z0-9-]{1,47}$/,Br=(n,e=120)=>typeof n=="string"?n.trim().slice(0,e):"",Yi=()=>{let n=L.get(Oy,{});return n&&typeof n=="object"&&!Array.isArray(n)?n:{}},Ec=n=>L.set(Oy,n);function Ac(n,e,t,i=""){n.events=[...n.events||[],{at:Date.now(),action:e,id:t,detail:Br(i,160)}].slice(-Fy)}function Tc(){return(Yi().accounts||[]).map(e=>({...e})).sort((e,t)=>e.createdAt-t.createdAt)}function gi(){let n=Yi();return(n.accounts||[]).find(e=>e.id===n.activeId)||null}function Cc(n={}){let e=Br(n.id,48).toLowerCase(),t=Br(n.displayName,80),i=Br(n.email,160).toLowerCase(),s=["developer","reviewer","admin"].includes(n.role)?n.role:"developer";if(!kE.test(e))return{ok:!1,reason:"invalid-account-id"};if(!t)return{ok:!1,reason:"invalid-display-name"};if(i&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i))return{ok:!1,reason:"invalid-email"};let r=Yi();if(r.accounts||(r.accounts=[]),r.accounts.length>=$y)return{ok:!1,reason:"account-limit"};if(r.accounts.some(a=>a.id===e))return{ok:!1,reason:"duplicate-account"};if(i&&r.accounts.some(a=>a.email===i))return{ok:!1,reason:"duplicate-email"};let o={id:e,displayName:t,email:i,role:s,verified:!1,createdAt:Date.now(),updatedAt:Date.now()};return r.accounts.push(o),r.activeId||(r.activeId=e),Ac(r,"account-created",e,s),Ec(r),{ok:!0,account:{...o}}}function Rc(n,e={}){let t=Yi(),i=(t.accounts||[]).find(s=>s.id===n);if(!i)return{ok:!1,reason:"account-not-found"};if(e.displayName!=null){let s=Br(e.displayName,80);if(!s)return{ok:!1,reason:"invalid-display-name"};i.displayName=s}if(e.email!=null){let s=Br(e.email,160).toLowerCase();if(s&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))return{ok:!1,reason:"invalid-email"};if(s&&t.accounts.some(r=>r.id!==n&&r.email===s))return{ok:!1,reason:"duplicate-email"};i.email=s}return i.updatedAt=Date.now(),Ac(t,"account-updated",n),Ec(t),{ok:!0,account:{...i}}}function kc(n){let e=Yi();return(e.accounts||[]).some(t=>t.id===n)?(e.activeId=n,Ac(e,"account-selected",n),Ec(e),{ok:!0,account:gi()}):{ok:!1,reason:"account-not-found"}}function Lc(n){let e=Yi(),t=e.accounts||[];return t.some(i=>i.id===n)?t.length<=1?{ok:!1,reason:"last-account"}:(e.accounts=t.filter(i=>i.id!==n),e.activeId===n&&(e.activeId=e.accounts[0].id),Ac(e,"account-deleted",n),Ec(e),{ok:!0}):{ok:!1,reason:"account-not-found"}}function Pc(){return[...Yi().events||[]].reverse().map(n=>({...n}))}function By(){let n=Yi();return{accounts:(n.accounts||[]).length,activeAccount:n.activeId||null,events:(n.events||[]).length,maxAccounts:$y,maxEvents:Fy,authentication:"local-profile-only"}}var zy="developerPlatform",Hy=100,Vy=120,qy=/^[a-z][a-z0-9-]{1,47}$/,Ko=()=>{let n=L.get(zy,{});return n&&typeof n=="object"&&!Array.isArray(n)?n:{}},Wy=n=>L.set(zy,n),zs=(n,e=120)=>typeof n=="string"?n.trim().slice(0,e):"";function Ki(n){return!n||typeof n!="object"||Array.isArray(n)?{ok:!1,reason:"invalid-manifest"}:typeof n.id!="string"||!qy.test(n.id)?{ok:!1,reason:"invalid-id"}:zs(n.name,80)?typeof n.version!="string"||!/^\d+\.\d+\.\d+$/.test(n.version)?{ok:!1,reason:"invalid-version"}:n.entry!=null&&(typeof n.entry!="string"||!/^[a-zA-Z0-9_./-]{1,100}$/.test(n.entry)||n.entry.includes(".."))?{ok:!1,reason:"invalid-entry"}:n.permissions!=null&&(!Array.isArray(n.permissions)||n.permissions.length>20||n.permissions.some(e=>!["storage","notifications","network","filesystem"].includes(e)))?{ok:!1,reason:"invalid-permissions"}:{ok:!0}:{ok:!1,reason:"invalid-name"}}function Gy(n,e,t,i=""){n.events=[...n.events||[],{at:Date.now(),action:e,id:t,detail:zs(String(i),140)}].slice(-Vy)}function bn(){return(Ko().projects||[]).map(n=>({...n,manifest:{...n.manifest,permissions:[...n.manifest.permissions||[]]}}))}function Xy(){return[...Ko().events||[]].reverse()}function jo(n={}){let e={id:zs(n.id,48),name:zs(n.name,80),version:zs(n.version||"0.1.0",24),entry:zs(n.entry||"src/main.js",100),permissions:Array.isArray(n.permissions)?n.permissions:[]},t=Ki(e);if(!t.ok)return t;let i=Ko();if(i.projects||(i.projects=[]),i.projects.length>=Hy)return{ok:!1,reason:"project-limit"};if(i.projects.some(o=>o.manifest.id===e.id))return{ok:!1,reason:"duplicate-id"};let s=gi(),r={manifest:e,publisherId:s?.id||null,createdAt:Date.now(),updatedAt:Date.now(),status:"draft"};return i.projects.push(r),Gy(i,"create",e.id,e.version),Wy(i),{ok:!0,project:{...r}}}function Ic(n){let e=Ko(),t=e.projects||[],i=t.filter(s=>s.manifest?.id!==n);return i.length===t.length?{ok:!1,reason:"not-found"}:(e.projects=i,Gy(e,"delete",n),Wy(e),{ok:!0})}function Dc(n){let e=bn().find(t=>t.manifest.id===n);return e?{ok:!0,file:{schema:"cortex.developer-project",schemaVersion:1,exportedAt:Date.now(),project:e}}:{ok:!1,reason:"not-found"}}function Rp(n){return!n||n.schema!=="cortex.developer-project"||n.schemaVersion!==1||!n.project?{ok:!1,reason:"invalid-project-file"}:Ki(n.project.manifest)}function Yy(n){let e=Rp(n);if(!e.ok)return e;let t=n.project;return jo({...t.manifest})}function Nc(n){let e=zs(n,48);if(!qy.test(e))throw new TypeError("Invalid application id");return Object.freeze({app:Object.freeze({id:e}),storage:Object.freeze({get(t,i=null){let s=L.get(`devapp.${e}`,{});return Object.hasOwn(s,t)?s[t]:i},set(t,i){if(typeof t!="string"||t.length>80)return!1;let s=L.get(`devapp.${e}`,{});return s[t]=i,L.set(`devapp.${e}`,s),!0},remove(t){let i=L.get(`devapp.${e}`,{});delete i[t],L.set(`devapp.${e}`,i)}}),events:Object.freeze({emit(t,i={}){return typeof t!="string"||!/^[a-z][a-z0-9:._-]{0,63}$/i.test(t)?!1:(document.dispatchEvent(new CustomEvent(`cortex:dev:${e}:${t}`,{detail:i})),!0)}})})}function Ky(){let n=Ko();return{projectCount:(n.projects||[]).length,eventCount:(n.events||[]).length,maxProjects:Hy,maxEvents:Vy}}Oe();function jy(n){let e="",t=()=>{let i=bn();n.innerHTML=`<div class="pad"><h2>${Me("tool")} ${l("Developer Studio")}</h2><p class="muted small">${l("Create and manage CORTEX app manifests and starter projects. Project source is not executed by this build.")}</p>${e?`<p class="muted small" role="status">${e}</p>`:""}
      <section class="card" style="margin:12px 0"><h3>${l("New application")}</h3><div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px"><label>${l("App ID")}<input id="dev-id" maxlength="48" placeholder="my-first-app"></label><label>${l("Display name")}<input id="dev-name" maxlength="80" placeholder="My First App"></label><label>${l("Version")}<input id="dev-version" value="0.1.0"></label><label>${l("Entry file")}<input id="dev-entry" value="src/main.js"></label></div><p class="muted small">${l("Allowed permissions: storage, notifications, network, filesystem")}</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="cta small" id="dev-create">${l("Create project")}</button><button class="ghost small" id="dev-template">${l("Show manifest example")}</button></div><pre id="dev-example" hidden style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></section>
      <h3>${l("Projects")} (${i.length})</h3>${i.length?i.map(s=>`<section class="card" style="margin:8px 0"><div class="row" style="justify-content:space-between;gap:8px"><b>${ji(s.manifest.name)}</b><span class="badge">v${ji(s.manifest.version)}</span></div><p class="muted small">${ji(s.manifest.id)} \xB7 ${ji(s.manifest.entry)}</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="ghost small" data-export="${ji(s.manifest.id)}">${l("Export manifest")}</button><button class="danger small" data-delete="${ji(s.manifest.id)}">${l("Delete")}</button></div></section>`).join(""):`<p class="muted small">${l("No developer projects yet.")}</p>`}
      <h3>${l("Recent developer events")}</h3>${Xy().slice(0,8).map(s=>`<p class="muted small">${ji(s.action)} \xB7 ${ji(s.id)} \xB7 ${new Date(s.at).toLocaleString()}</p>`).join("")||`<p class="muted small">${l("No events yet.")}</p>`}</div>`,n.querySelector("#dev-create").onclick=()=>{let s={id:n.querySelector("#dev-id").value,name:n.querySelector("#dev-name").value,version:n.querySelector("#dev-version").value,entry:n.querySelector("#dev-entry").value,permissions:[]},r=Ki({...s,permissions:[]});if(!r.ok){e=`${l("Manifest error")}: ${r.reason}`,t();return}let o=jo(s);e=o.ok?l("Project {0} created.").replace("{0}",s.id):`${l("Could not create project")}: ${o.reason}`,t()},n.querySelector("#dev-template").onclick=()=>{let s=n.querySelector("#dev-example");s.hidden=!s.hidden,s.textContent=JSON.stringify({id:"my-first-app",name:"My First App",version:"0.1.0",entry:"src/main.js",permissions:["storage"]},null,2)},n.querySelectorAll("[data-delete]").forEach(s=>s.onclick=()=>{Ic(s.dataset.delete),e=l("Deleted {0}.").replace("{0}",s.dataset.delete),t()}),n.querySelectorAll("[data-export]").forEach(s=>s.onclick=()=>{let r=Dc(s.dataset.export);r.ok&&(LE(r.file,`${s.dataset.export}.cortex-app.json`),e=l("Exported {0}.").replace("{0}",s.dataset.export),t())})};t()}function ji(n){return String(n).replace(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e])}function LE(n,e){let t=URL.createObjectURL(new Blob([JSON.stringify(n,null,2)],{type:"application/json"})),i=document.createElement("a");i.href=t,i.download=e,i.click(),setTimeout(()=>URL.revokeObjectURL(t),1e3)}Oe();var kp=256*1024,Vs=new Map,PE=0,Hs=n=>String(n??"").slice(0,160);function Lp(n,e){let t=Ki(n);return t.ok?typeof e!="string"||!e.trim()?{ok:!1,reason:"empty-source"}:e.length>kp?{ok:!1,reason:"source-too-large"}:{ok:!0,bytes:new TextEncoder().encode(e).length}:t}function IE(n,e){if(typeof n!="string"||n.length>kp)throw new TypeError("Invalid app source");let i=`<script>(()=>{const token='${String(e).replace(/[^a-zA-Z0-9_-]/g,"")}';let port=null,seq=0;const pending=new Map();window.addEventListener('message',e=>{if(e.source!==parent||e.data?.type!=='cortex:init'||e.data?.token!==token||!e.ports?.[0])return;port=e.ports[0];port.onmessage=ev=>{const m=ev.data||{};if(m.type==='response'&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.ok?p.resolve(m.value):p.reject(new Error(m.error||'Host request failed'));}};port.start?.();window.CORTEX=Object.freeze({app:Object.freeze({id:e.data.appId}),storage:Object.freeze({get:key=>request('storage.get',{key}),set:(key,value)=>request('storage.set',{key,value}),remove:key=>request('storage.remove',{key})}),events:Object.freeze({emit:(name,detail={})=>request('events.emit',{name,detail})}),log:(...args)=>request('log',{args:args.map(x=>String(x).slice(0,300))})});function request(action,payload){if(!port)return Promise.reject(new Error('Runtime not connected'));const id=++seq;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});port.postMessage({type:'request',id,action,payload});});}document.dispatchEvent(new Event('cortex:ready'));});})();<\/script>`,s=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">`,r=n.replace(/<meta\s+http-equiv=["']Content-Security-Policy["'][^>]*>/ig,"");return`<!doctype html><html><head><meta charset="utf-8">${s}<meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${r}${i}</body></html>`}function zr(){return[...Vs.values()].map(n=>({id:n.id,appId:n.appId,status:n.status,startedAt:n.startedAt,messages:n.messages}))}function Uc(n,e,t,i={}){let s=Lp(e,t);if(!s.ok)return s;if(!n||typeof document>"u")return{ok:!1,reason:"dom-unavailable"};let r=`runtime-${++PE}`,o=document.createElement("iframe");o.title=Hs(e.name)||e.id,o.setAttribute("sandbox","allow-scripts"),o.setAttribute("referrerpolicy","no-referrer"),o.style.cssText="display:block;width:100%;height:100%;min-height:280px;border:0;border-radius:12px;background:#fff";let a=`${Date.now().toString(36)}-${r}`,d=new MessageChannel,c=Nc(e.id),u={id:r,appId:e.id,status:"starting",startedAt:Date.now(),messages:0,iframe:o,channel:d},m=h=>{h.source!==o.contentWindow||h.data?.type!=="cortex:hello"||h.data?.token},p=(h,f,y,g)=>{try{d.port1.postMessage({type:"response",id:h,ok:f,value:y,error:g})}catch{}};return d.port1.onmessage=h=>{let f=h.data;if(!(!f||f.type!=="request"||!Number.isSafeInteger(f.id)||typeof f.action!="string")){u.messages++;try{let y=f.payload||{};f.action==="storage.get"?p(f.id,!0,c.storage.get(Hs(y.key),null)):f.action==="storage.set"?p(f.id,c.storage.set(Hs(y.key),y.value)):f.action==="storage.remove"?(c.storage.remove(Hs(y.key)),p(f.id,!0,!0)):f.action==="events.emit"?p(f.id,c.events.emit(Hs(y.name),y.detail&&typeof y.detail=="object"?y.detail:{})):f.action==="log"?(document.dispatchEvent(new CustomEvent("cortex:runtime-log",{detail:{appId:e.id,args:Array.isArray(y.args)?y.args.slice(0,8).map(Hs):[]}})),p(f.id,!0,!0)):p(f.id,!1,null,"unsupported-action")}catch(y){p(f.id,!1,null,Hs(y?.message||"runtime-error"))}}},o.addEventListener("load",()=>{if(Vs.has(r)){u.status="running";try{o.contentWindow.postMessage({type:"cortex:init",token:a,appId:e.id},"*",[d.port2])}catch{u.status="error"}document.dispatchEvent(new CustomEvent("cortex:runtime-state",{detail:{id:r,appId:e.id,status:u.status}}))}},{once:!0}),window.addEventListener("message",m),u.dispose=()=>{if(Vs.has(r)){Vs.delete(r),window.removeEventListener("message",m);try{d.port1.close(),d.port2.close()}catch{}o.srcdoc="<!doctype html><title>Stopped</title>",o.remove(),u.status="stopped",document.dispatchEvent(new CustomEvent("cortex:runtime-state",{detail:{id:r,appId:e.id,status:"stopped"}}))}},Vs.set(r,u),o.srcdoc=IE(t,a),n.replaceChildren(o),i.onSession&&i.onSession({id:r,appId:e.id,stop:u.dispose}),{ok:!0,id:r,stop:u.dispose}}function qs(n){let e=Vs.get(n);return e?(e.dispose(),{ok:!0}):{ok:!1,reason:"not-found"}}function Jy(){for(let n of[...Vs.values()])n.dispose()}function Zy(){let n=zr();return{active:n.length,running:n.filter(e=>e.status==="running").length,starting:n.filter(e=>e.status==="starting").length,totalMessages:n.reduce((e,t)=>e+t.messages,0),maxSourceBytes:kp}}function Qy(n,e={},t={}){let i=null,s=()=>{let o=bn(),a=zr();n.innerHTML=`<div class="pad"><h2>\u25B6\uFE0F ${l("App Runtime")}</h2><p class="muted small">${l("Run developer HTML in an isolated, opaque-origin iframe. Scripts are restricted by CSP; host access is limited to the CORTEX bridge.")}</p>
      <section class="card" style="margin:12px 0"><label>${l("Developer project")}<select id="rt-project">${o.map(u=>`<option value="${Sn(u.manifest.id)}">${Sn(u.manifest.name)} \xB7 ${Sn(u.manifest.id)}</option>`).join("")}</select></label>
      <label style="display:block;margin-top:10px">${l("HTML source")}<textarea id="rt-source" rows="8" style="width:100%;font-family:monospace" spellcheck="false"><main style="font-family:system-ui;padding:24px"><h1>Hello from CORTEX</h1><p>Your app is running in a sandbox.</p><button id="hello">Test host bridge</button><p id="result"></p></main><script>document.querySelector('#hello').onclick=async()=>{await CORTEX.storage.set('lastRun',new Date().toISOString());document.querySelector('#result').textContent='Saved: '+await CORTEX.storage.get('lastRun');};<\/script></textarea></label>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><button class="cta small" id="rt-run" ${o.length?"":"disabled"}>${l("Run in sandbox")}</button><button class="ghost small" id="rt-stop" ${i?"":"disabled"}>${l("Stop current app")}</button></div><p id="rt-notice" class="muted small" role="status">${o.length?l("Ready to launch."):l("Create a project in Developer Studio first.")}</p></section>
      <h3>${l("Runtime sessions")} (${a.length})</h3>${a.map(u=>`<section class="card" style="margin:8px 0"><b>${Sn(u.appId)}</b><span class="badge" style="margin-left:8px">${Sn(u.status)}</span><p class="muted small">${Sn(u.id)} \xB7 ${u.messages} ${l("bridge messages")}</p><button class="ghost small" data-stop="${Sn(u.id)}">${l("Stop")}</button></section>`).join("")||`<p class="muted small">${l("No active sessions.")}</p>`}<div id="rt-frame" style="margin-top:12px;min-height:280px"></div></div>`;let d=n.querySelector("#rt-run");d&&(d.onclick=()=>{let u=o.find(p=>p.manifest.id===n.querySelector("#rt-project").value);if(!u)return;let m=Uc(n.querySelector("#rt-frame"),u.manifest,n.querySelector("#rt-source").value,{onSession:p=>{i=p.id}});n.querySelector("#rt-notice").textContent=m.ok?`${l("Runtime session")} ${m.id} ${l("starting.")}`:`${l("Launch failed")}: ${m.reason}`,m.ok&&(i=m.id,n.querySelector("#rt-stop").disabled=!1),r()});let c=n.querySelector("#rt-stop");c&&(c.onclick=()=>{i&&qs(i),i=null;let u=n.querySelector("#rt-frame");u&&u.replaceChildren(),c&&(c.disabled=!0),n.querySelector("#rt-notice").textContent=l("Runtime stopped."),r()}),n.querySelectorAll("[data-stop]").forEach(u=>u.onclick=()=>{qs(u.dataset.stop),i===u.dataset.stop&&(i=null),s()})},r=()=>{let o=n.querySelector("h3");if(!o)return;let a=zr(),d=document.createElement("div");d.innerHTML=`<h3>${l("Runtime sessions")} (${a.length})</h3>${a.map(u=>`<section class="card" style="margin:8px 0"><b>${Sn(u.appId)}</b><span class="badge" style="margin-left:8px">${Sn(u.status)}</span><p class="muted small">${Sn(u.id)} \xB7 ${u.messages} ${l("bridge messages")}</p><button class="ghost small" data-stop="${Sn(u.id)}">${l("Stop")}</button></section>`).join("")||`<p class="muted small">${l("No active sessions.")}</p>`}`,o.replaceWith(d.firstElementChild);let c=n.querySelector("h3");for(c?.nextElementSibling?.remove();c?.nextElementSibling?.matches("section.card");)c.nextElementSibling.remove();n.querySelectorAll("[data-stop]").forEach(u=>u.onclick=()=>{qs(u.dataset.stop),i===u.dataset.stop&&(i=null),s()})};s(),t.onCleanup&&t.onCleanup(()=>{i&&qs(i)})}function Sn(n){return String(n??"").replace(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e])}Oe();qe();var e0="appMarketplace",DE=200,NE=500,Ws=()=>{let n=L.get(e0,{});return n&&typeof n=="object"&&!Array.isArray(n)?n:{}},Pp=n=>L.set(e0,n),Jo=(n,e=160)=>typeof n=="string"?n.trim().slice(0,e):"",t0=n=>typeof n=="string"&&/^[a-z][a-z0-9-]{1,47}$/.test(n);function Ip(n,e,t,i=""){n.events=[...n.events||[],{at:Date.now(),action:e,id:t,detail:Jo(i,120)}].slice(-150)}function Oc(n,e={}){let t=bn().find(a=>a.manifest.id===n);if(!t)return{ok:!1,reason:"project-not-found"};let i=Ki(t.manifest);if(!i.ok)return i;let s=Ws();if(s.submissions||(s.submissions=[]),s.submissions.some(a=>a.id===n&&["pending","approved"].includes(a.status)))return{ok:!1,reason:"already-submitted"};if(s.submissions.length>=DE)return{ok:!1,reason:"submission-limit"};let r=gi();if(r&&t.publisherId&&r.id!==t.publisherId)return{ok:!1,reason:"project-owned-by-another-publisher"};let o={id:n,publisherId:r?.id||t.publisherId||null,publisherName:r?.displayName||"Local publisher",manifest:{...t.manifest},description:Jo(e.description||t.manifest.name,500),category:Jo(e.category||"Utilities",40),submittedAt:Date.now(),status:"pending",reviewNote:""};return s.submissions.push(o),Ip(s,"submit",n),Pp(s),{ok:!0,submission:{...o}}}function Zo(n,e,t=""){if(!t0(n)||!["approve","reject"].includes(e))return{ok:!1,reason:"invalid-review"};let i=Ws(),s=(i.submissions||[]).find(r=>r.id===n&&r.status==="pending");return s?(s.status=e==="approve"?"approved":"rejected",s.reviewedAt=Date.now(),s.reviewNote=Jo(t,240),Ip(i,e,n,s.reviewNote),Pp(i),{ok:!0,listing:{...s}}):{ok:!1,reason:"pending-submission-not-found"}}function Gs(){return(Ws().submissions||[]).filter(n=>n.status==="approved").map(n=>({...n,manifest:{...n.manifest}}))}function $c(){return[...Ws().submissions||[]].map(n=>({...n,manifest:{...n.manifest}})).reverse()}function Fc(n){let e=Gs().find(t=>t.id===n);return e?$r({id:e.id,name:e.manifest.name,version:e.manifest.version,channel:"stable",source:"marketplace"}):{ok:!1,reason:"listing-not-found"}}function Bc(n){return Gs().find(t=>t.id===n)?Fr(n):{ok:!1,reason:"listing-not-found"}}function zc(n,e,t=""){if(!t0(n)||!Number.isInteger(e)||e<1||e>5||!Gs().some(s=>s.id===n))return{ok:!1,reason:"invalid-review"};let i=Ws();return i.reviews||(i.reviews=[]),i.reviews.length>=NE&&i.reviews.shift(),i.reviews.push({id:n,rating:e,comment:Jo(t,300),at:Date.now()}),Ip(i,"rate",n,`${e}/5`),Pp(i),{ok:!0}}function Hc(n){let e=(Ws().reviews||[]).filter(t=>t.id===n);return{count:e.length,average:e.length?Math.round(e.reduce((t,i)=>t+i.rating,0)/e.length*10)/10:null}}function Vc(){let n=Ws();return{submissions:(n.submissions||[]).length,published:(n.submissions||[]).filter(e=>e.status==="approved").length,pending:(n.submissions||[]).filter(e=>e.status==="pending").length,reviews:(n.reviews||[]).length,events:(n.events||[]).length}}function n0(n){let e="",t=s=>String(s??"").replace(/[&<>"']/g,r=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[r]),i=()=>{let s=bn(),r=Gs(),o=$c(),a=new Set(Or().map(c=>c.id)),d=Vc();n.innerHTML=`<div class="pad"><h2>${Me("cart")} ${l("CORTEX App Marketplace")}</h2><p class="muted small">${l("Local marketplace prototype. Publishing and reviews are stored on this device; there is no remote marketplace server or code delivery yet.")}</p>${e?`<p class="muted small" role="status">${t(e)}</p>`:""}
      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:12px 0"><section class="card"><b>${d.published}</b><p class="muted small">${l("Published")}</p></section><section class="card"><b>${d.pending}</b><p class="muted small">${l("Pending review")}</p></section><section class="card"><b>${d.reviews}</b><p class="muted small">${l("Ratings")}</p></section></div>
      <section class="card" style="margin:12px 0"><h3>${l("Submit developer project")}</h3><label>${l("Project")}<select id="ams-project">${s.map(c=>`<option value="${t(c.manifest.id)}">${t(c.manifest.name)} \xB7 ${t(c.manifest.id)}</option>`).join("")}</select></label><label style="display:block;margin-top:8px">${l("Description")}<input id="ams-desc" maxlength="500" placeholder="${l("What does this app do?")}"></label><label style="display:block;margin-top:8px">${l("Category")}<input id="ams-category" maxlength="40" value="Utilities"></label><button class="cta small" id="ams-submit" ${s.length?"":"disabled"}>${l("Submit for review")}</button></section>
      <h3>${l("Marketplace catalog")} (${r.length})</h3>${r.map(c=>{let u=Hc(c.id);return`<section class="card" style="margin:8px 0"><div class="row" style="justify-content:space-between;gap:8px"><b>${t(c.manifest.name)}</b><span class="badge">v${t(c.manifest.version)}</span></div><p class="muted small">${t(c.description)} \xB7 ${t(c.category)}</p><p class="muted small">${u.average??l("No ratings")} ${u.average?"\u2605":""} ${u.count?`(${u.count})`:""}</p><div class="row" style="gap:8px;flex-wrap:wrap">${a.has(c.id)?`<button class="ghost small" data-uninstall="${t(c.id)}">${l("Uninstall record")}</button>`:`<button class="cta small" data-install="${t(c.id)}">${l("Install package record")}</button>`}<select data-rating="${t(c.id)}"><option value="5">${l("Rate 5 \u2605")}</option><option value="4">4 \u2605</option><option value="3">3 \u2605</option><option value="2">2 \u2605</option><option value="1">1 \u2605</option></select><button class="ghost small" data-rate="${t(c.id)}">${l("Submit rating")}</button></div></section>`}).join("")||`<p class="muted small">${l("No approved listings yet.")}</p>`}
      <h3>${l("Submission review queue")}</h3>${o.map(c=>`<section class="card" style="margin:8px 0"><b>${t(c.manifest.name)}</b><span class="badge" style="margin-left:8px">${t(c.status)}</span><p class="muted small">${t(c.id)} \xB7 ${t(c.reviewNote||c.description)}</p>${c.status==="pending"?`<div class="row" style="gap:8px"><button class="cta small" data-approve="${t(c.id)}">${l("Approve")}</button><button class="danger small" data-reject="${t(c.id)}">${l("Reject")}</button></div>`:""}</section>`).join("")||`<p class="muted small">${l("No submissions yet.")}</p>`}</div>`,n.querySelector("#ams-submit")?.addEventListener("click",()=>{let c=Oc(n.querySelector("#ams-project").value,{description:n.querySelector("#ams-desc").value,category:n.querySelector("#ams-category").value});e=c.ok?l("Submission queued for local review."):`${l("Submission failed")}: ${c.reason}`,i()}),n.querySelectorAll("[data-approve]").forEach(c=>c.onclick=()=>{let u=Zo(c.dataset.approve,"approve","Approved in local review");e=u.ok?l("Listing approved and published locally."):u.reason,i()}),n.querySelectorAll("[data-reject]").forEach(c=>c.onclick=()=>{let u=Zo(c.dataset.reject,"reject","Rejected in local review");e=u.ok?l("Submission rejected."):u.reason,i()}),n.querySelectorAll("[data-install]").forEach(c=>c.onclick=()=>{let u=Fc(c.dataset.install);e=u.ok?l("Package record installed. App source is not downloaded or executed."):u.reason,i()}),n.querySelectorAll("[data-uninstall]").forEach(c=>c.onclick=()=>{let u=Bc(c.dataset.uninstall);e=u.ok?l("Package record removed."):u.reason,i()}),n.querySelectorAll("[data-rate]").forEach(c=>c.onclick=()=>{let u=Number(n.querySelector(`[data-rating="${c.dataset.rate}"]`).value),m=zc(c.dataset.rate,u);e=m.ok?l("Rating saved on this device."):m.reason,i()})};i()}Oe();function i0(n){let e="",t=s=>String(s??"").replace(/[&<>"']/g,r=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[r]),i=()=>{let s=Tc(),r=gi();n.innerHTML=`<div class="pad"><h2>\u{1F464} ${l("Developer Accounts")}</h2><p class="muted small">${l("Local publisher profiles for organizing projects and marketplace ownership. These are not authenticated online accounts.")}</p>${e?`<p role="status" class="muted small">${t(e)}</p>`:""}<section class="card" style="margin:12px 0"><h3>${l("Create publisher profile")}</h3><div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px"><label>${l("Account ID")}<input id="di-id" maxlength="48" placeholder="my-publisher"></label><label>${l("Display name")}<input id="di-name" maxlength="80" placeholder="Publisher name"></label><label>${l("Email (optional)")}<input id="di-email" maxlength="160" type="email" placeholder="name@example.com"></label><label>${l("Local role")}<select id="di-role"><option value="developer">${l("Developer")}</option><option value="reviewer">${l("Reviewer")}</option><option value="admin">${l("Admin")}</option></select></label></div><button class="cta small" id="di-create">${l("Create profile")}</button></section><h3>${l("Publisher profiles")} (${s.length})</h3>${s.map(o=>`<section class="card" style="margin:8px 0"><div class="row" style="justify-content:space-between;gap:8px"><b>${t(o.displayName)}</b><span class="badge">${t(o.role)}</span></div><p class="muted small">${t(o.id)} \xB7 ${t(o.email||l("No email"))} ${o.id===r?.id?"\xB7 "+l("Active"):""}</p><div class="row" style="gap:8px;flex-wrap:wrap">${o.id!==r?.id?`<button class="cta small" data-select="${t(o.id)}">${l("Switch profile")}</button>`:""}<button class="ghost small" data-edit="${t(o.id)}">${l("Edit profile")}</button><button class="danger small" data-delete="${t(o.id)}" ${s.length<=1?"disabled":""}>${l("Delete")}</button></div></section>`).join("")||`<p class="muted small">${l("No publisher profiles yet.")}</p>`}<h3>${l("Recent account activity")}</h3>${Pc().slice(0,12).map(o=>`<p class="muted small">${t(o.action)} \xB7 ${t(o.id)} \xB7 ${new Date(o.at).toLocaleString()}</p>`).join("")||`<p class="muted small">${l("No account activity yet.")}</p>`}</div>`,n.querySelector("#di-create")?.addEventListener("click",()=>{let o=Cc({id:n.querySelector("#di-id").value,displayName:n.querySelector("#di-name").value,email:n.querySelector("#di-email").value,role:n.querySelector("#di-role").value});e=o.ok?`${l("Created")} ${o.account.displayName}.`:`${l("Could not create profile")}: ${o.reason}`,i()}),n.querySelectorAll("[data-select]").forEach(o=>o.onclick=()=>{let a=kc(o.dataset.select);e=a.ok?`${l("Switched to")} ${a.account.displayName}.`:a.reason,i()}),n.querySelectorAll("[data-delete]").forEach(o=>o.onclick=()=>{let a=Lc(o.dataset.delete);e=a.ok?l("Profile deleted."):a.reason,i()}),n.querySelectorAll("[data-edit]").forEach(o=>o.onclick=()=>{let a=s.find(m=>m.id===o.dataset.edit),d=prompt(l("Publisher display name"),a.displayName);if(d===null)return;let c=prompt(l("Publisher email (optional)"),a.email||"");if(c===null)return;let u=Rc(a.id,{displayName:d,email:c});e=u.ok?l("Profile updated."):u.reason,i()})};i()}Oe();qe();var Dp="cloudSync.config",Np="cloudSync.outbox",Up=200,s0=100,Ve=null,qc=!1,Wc=[],Ji=(n,e=160)=>typeof n=="string"?n.trim().slice(0,e):"";function r0(){let n=L.get(Dp,{});return n&&typeof n=="object"?n:{}}function Op(){let n=L.get(Np,[]);return Array.isArray(n)?n.slice(-Up):[]}function Mn(n,e={}){Wc.unshift({type:n,at:Date.now(),...e}),Wc.length>s0&&(Wc.length=s0)}function UE(n){try{let e=new URL(n);return(e.protocol==="https:"||["localhost","127.0.0.1"].includes(e.hostname))&&!e.username&&!e.password?e.origin:null}catch{return null}}function Xc(n){let e=UE(n);return e?(L.set(Dp,{baseUrl:e}),Mn("configured",{origin:e}),{ok:!0,baseUrl:e}):{ok:!1,reason:"https-required"}}function Yc(){return L.remove(Dp),Ve=null,Mn("configuration-cleared"),{ok:!0}}function $p(n){return typeof n!="string"||n.length<16||n.length>4096?{ok:!1,reason:"invalid-token"}:(Ve=n,Mn("session-established"),{ok:!0})}function Kc(){return Ve=null,Mn("session-cleared"),{ok:!0}}async function Ye(n,e={}){let t=r0().baseUrl;if(!t)throw new Error("cloud-not-configured");if(typeof fetch!="function")throw new Error("fetch-unavailable");let i={Accept:"application/json",...e.body?{"Content-Type":"application/json"}:{},...Ve?{Authorization:`Bearer ${Ve}`}:{},...e.headers||{}},s=await fetch(`${t}${n}`,{...e,headers:i,credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"}),r=null;try{r=await s.json()}catch{}if(!s.ok){let o=new Error(s.status===401?"unauthorized":s.status===409?"conflict":`http-${s.status}`);throw o.status=s.status,o.data=r,o}return r}async function jc(n,e,t=""){let i=Ji(n,160).toLowerCase();if(!/^\S+@\S+\.\S+$/.test(i)||typeof e!="string"||e.length<8||e.length>256)return{ok:!1,reason:"invalid-credentials"};try{let s=await Ye("/v1/auth/session",{method:"POST",body:JSON.stringify({email:i,password:e,deviceId:Fp(),deviceLabel:Ji(globalThis.navigator?.userAgent,64)||"CORTEX device",platform:Ji(globalThis.navigator?.platform,32)||"unknown",...t?{otp:String(t).replace(/\D/g,"").slice(0,6)}:{}})});return!s||typeof s.accessToken!="string"||s.accessToken.length<16?{ok:!1,reason:"invalid-server-response"}:($p(s.accessToken),{ok:!0,user:s.user&&typeof s.user=="object"?s.user:null,expiresAt:Number.isFinite(s.expiresAt)?s.expiresAt:null,sessionId:s.sessionId||null,newDevice:s.newDevice===!0})}catch(s){return Mn("sign-in-failed",{reason:s.message}),{ok:!1,reason:s.message}}}function Jc(n){if(!n||typeof n!="object"||Array.isArray(n))return{ok:!1,reason:"invalid-change"};let e=Ji(n.type,48),t=Ji(n.entityId,96),i=Ji(n.operation,16);if(!/^[a-z][a-z0-9._-]*$/i.test(e)||!t||!["upsert","delete"].includes(i))return{ok:!1,reason:"invalid-change"};let s;try{s=JSON.stringify(n.payload??null)}catch{return{ok:!1,reason:"invalid-payload"}}if(s.length>64e3)return{ok:!1,reason:"payload-too-large"};let r=Op();if(r.length>=Up)return{ok:!1,reason:"outbox-full"};let o={id:`chg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,9)}`,type:e,entityId:t,operation:i,payload:JSON.parse(s),queuedAt:Date.now()};return r.push(o),L.set(Np,r),Mn("change-queued",{id:o.id,type:e}),{ok:!0,id:o.id,queued:r.length}}async function Zc(){if(qc)return{ok:!1,reason:"already-syncing"};if(!Ve)return{ok:!1,reason:"not-authenticated"};let n=Op();if(!n.length)return{ok:!0,synced:0,remaining:0};qc=!0;try{let e=await Ye("/v1/sync/changes",{method:"POST",body:JSON.stringify({changes:n})});if(!e||!Array.isArray(e.acceptedIds))return{ok:!1,reason:"invalid-server-response"};let t=new Set(e.acceptedIds.filter(s=>typeof s=="string")),i=n.filter(s=>!t.has(s.id));return L.set(Np,i),Mn("sync-completed",{synced:n.length-i.length,remaining:i.length}),{ok:!0,synced:n.length-i.length,remaining:i.length,conflicts:Array.isArray(e.conflicts)?e.conflicts.slice(0,50):[]}}catch(e){return Mn("sync-failed",{reason:e.message}),{ok:!1,reason:e.message,conflict:e.message==="conflict",remaining:n.length}}finally{qc=!1}}function Qc(){let n=r0();return{configured:!!n.baseUrl,baseUrl:n.baseUrl||null,authenticated:!!Ve,syncing:qc,queuedChanges:Op().length,maxQueuedChanges:Up,recentEvents:Wc.slice(0,20),credentialPersistence:"memory-only"}}var Gc="cloudSync.deviceId";function Fp(){let n=L.get(Gc,"");return/^[0-9a-f-]{36}$/i.test(n)||(n=globalThis.crypto?.randomUUID?.()||"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,e=>{let t=Math.random()*16|0;return(e==="x"?t:t&3|8).toString(16)}),L.set(Gc,n)),n}async function ed(n="CORTEX device",e=globalThis.navigator?.platform||"unknown"){if(!Ve)return{ok:!1,reason:"not-authenticated"};try{return await Ye("/v1/devices",{method:"POST",body:JSON.stringify({id:Fp(),label:Ji(n,64)||"CORTEX device",platform:Ji(e,32)||"unknown"})})}catch(t){return Mn("device-register-failed",{reason:t.message}),{ok:!1,reason:t.message}}}async function td(){if(!Ve)return{ok:!1,reason:"not-authenticated",devices:[]};try{let n=await Ye("/v1/devices");return{ok:!0,devices:Array.isArray(n.devices)?n.devices:[]}}catch(n){return{ok:!1,reason:n.message,devices:[]}}}async function nd(){if(!Ve)return{ok:!1,reason:"not-authenticated"};try{let n=Fp();return await Ye(`/v1/devices/${encodeURIComponent(n)}/heartbeat`,{method:"POST",body:"{}"})}catch(n){return{ok:!1,reason:n.message}}}async function id(n){if(!Ve||typeof n!="string"||!/^[0-9a-f-]{36}$/i.test(n))return{ok:!1,reason:"invalid-request"};try{let e=await Ye(`/v1/devices/${encodeURIComponent(n)}`,{method:"DELETE"});return n===L.get(Gc,"")&&L.remove(Gc),Mn("device-revoked",{deviceId:n}),e}catch(e){return{ok:!1,reason:e.message}}}async function o0(){if(!Ve)return{ok:!1,reason:"not-authenticated",sessions:[]};try{let n=await Ye("/v1/auth/sessions");return{ok:!0,sessions:Array.isArray(n.sessions)?n.sessions:[]}}catch(n){return{ok:!1,reason:n.message,sessions:[]}}}async function a0(){if(!Ve)return{ok:!1,reason:"not-authenticated"};try{return await Ye("/v1/security/policy")}catch(n){return{ok:!1,reason:n.data?.error||n.message}}}async function l0(n){if(!Ve)return{ok:!1,reason:"not-authenticated"};if(!n||!["monitor","enforce"].includes(n.mode)||typeof n.alertOnNewDevice!="boolean"||typeof n.alertOnRepeatedFailures!="boolean"||!Number.isInteger(n.repeatedFailureThreshold)||n.repeatedFailureThreshold<2||n.repeatedFailureThreshold>20)return{ok:!1,reason:"invalid-policy"};try{return await Ye("/v1/security/policy",{method:"PUT",body:JSON.stringify(n)})}catch(e){return{ok:!1,reason:e.data?.error||e.message}}}async function c0(){if(!Ve)return{ok:!1,reason:"not-authenticated"};try{return{ok:!0,overview:(await Ye("/v1/security/overview")).overview||{}}}catch(n){return{ok:!1,reason:n.message}}}async function d0(){if(!Ve)return{ok:!1,reason:"not-authenticated"};try{return{ok:!0,integrity:(await Ye("/v1/security/audit/integrity")).integrity||{}}}catch(n){return{ok:!1,reason:n.data?.error||n.message}}}async function u0(n=200){if(!Ve)return{ok:!1,reason:"not-authenticated",events:[]};let e=Math.max(1,Math.min(500,Math.floor(Number(n)||200)));try{let t=await Ye(`/v1/security/audit/export?limit=${e}`);return{ok:!0,...t,events:Array.isArray(t.events)?t.events:[]}}catch(t){return{ok:!1,reason:t.data?.error||t.message,events:[]}}}async function h0(){if(!Ve)return{ok:!1,reason:"not-authenticated"};try{return await Ye("/v1/security/audit/report",{method:"POST"})}catch(n){return{ok:!1,reason:n.data?.error||n.message}}}async function p0(){if(!Ve)return{ok:!1,reason:"not-authenticated"};try{return await Ye("/v1/security/audit/anchors",{method:"POST"})}catch(n){return{ok:!1,reason:n.data?.error||n.message}}}async function f0(){if(!Ve)return{ok:!1,reason:"not-authenticated",anchors:[]};try{let n=await Ye("/v1/security/audit/anchors");return{ok:!0,anchors:Array.isArray(n.anchors)?n.anchors:[],complete:n.complete!==!1}}catch(n){return{ok:!1,reason:n.data?.error||n.message,anchors:[]}}}async function m0(n=50){if(!Ve)return{ok:!1,reason:"not-authenticated",events:[]};let e=Math.max(1,Math.min(100,Math.floor(Number(n)||50)));try{let t=await Ye(`/v1/security/events?limit=${e}`);return{ok:!0,events:Array.isArray(t.events)?t.events:[]}}catch(t){return{ok:!1,reason:t.message,events:[]}}}async function g0(n,e){if(!Ve)return{ok:!1,reason:"not-authenticated"};if(typeof n!="string"||typeof e!="string"||e.length<12||e.length>256||n===e)return{ok:!1,reason:"invalid-password-policy"};try{let t=await Ye("/v1/auth/password/change",{method:"POST",body:JSON.stringify({currentPassword:n,newPassword:e})});return Mn("password-changed",{otherSessionsRevoked:t.otherSessionsRevoked===!0}),{ok:!0,...t}}catch(t){return{ok:!1,reason:t.data?.error||t.message}}}async function v0(){if(!Ve)return{ok:!1,reason:"not-authenticated"};try{return await Ye("/v1/auth/mfa/enroll",{method:"POST",body:"{}"})}catch(n){return{ok:!1,reason:n.data?.error||n.message}}}async function y0(n){if(!Ve||!/^\d{6}$/.test(String(n)))return{ok:!1,reason:"invalid-code"};try{return await Ye("/v1/auth/mfa/confirm",{method:"POST",body:JSON.stringify({code:String(n)})})}catch(e){return{ok:!1,reason:e.data?.error||e.message}}}async function x0(n){if(!Ve||!/^\d{6}$/.test(String(n)))return{ok:!1,reason:"invalid-code"};try{return await Ye("/v1/auth/mfa/disable",{method:"POST",body:JSON.stringify({code:String(n)})})}catch(e){return{ok:!1,reason:e.data?.error||e.message}}}async function _0(){if(!Ve)return{ok:!1,reason:"not-authenticated"};try{return await Ye("/v1/auth/mfa/status")}catch(n){return{ok:!1,reason:n.data?.error||n.message}}}async function w0(n){if(!Ve||!/^\d{6}$/.test(String(n)))return{ok:!1,reason:"invalid-code"};try{return await Ye("/v1/auth/mfa/recovery/regenerate",{method:"POST",body:JSON.stringify({code:String(n)})})}catch(e){return{ok:!1,reason:e.data?.error||e.message}}}async function b0(n=50,e={}){if(!Ve)return{ok:!1,reason:"not-authenticated",alerts:[]};let t=Math.max(1,Math.min(100,Math.floor(Number(n)||50))),i=["all","low","medium","high","critical"].includes(e.severity)?e.severity:"all",s=["all","open","acknowledged","resolved"].includes(e.status)?e.status:"all";try{let r=await Ye(`/v1/security/alerts?limit=${t}&severity=${encodeURIComponent(i)}&status=${encodeURIComponent(s)}`);return{ok:!0,alerts:Array.isArray(r.alerts)?r.alerts:[]}}catch(r){return{ok:!1,reason:r.message,alerts:[]}}}async function S0(n,e){if(!Ve||typeof n!="string"||!/^[0-9a-f-]{36}$/i.test(n)||!["acknowledge","resolve","reopen"].includes(e))return{ok:!1,reason:"invalid-request"};try{return await Ye(`/v1/security/alerts/${encodeURIComponent(n)}/action`,{method:"POST",body:JSON.stringify({action:e})})}catch(t){return{ok:!1,reason:t.message}}}async function M0(){if(!Ve)return{ok:!1,reason:"not-authenticated",approvals:[]};try{let n=await Ye("/v1/security/approvals");return{ok:!0,approvals:Array.isArray(n.approvals)?n.approvals:[]}}catch(n){return{ok:!1,reason:n.data?.error||n.message,approvals:[]}}}async function E0(n){if(!Ve||typeof n!="string"||!/^[0-9a-f-]{36}$/i.test(n))return{ok:!1,reason:"invalid-request"};try{return await Ye("/v1/security/approvals",{method:"POST",body:JSON.stringify({sessionId:n})})}catch(e){return{ok:!1,reason:e.data?.error||e.message}}}async function A0(n,e){if(!Ve||typeof n!="string"||!/^[0-9a-f-]{36}$/i.test(n)||!["approve","reject"].includes(e))return{ok:!1,reason:"invalid-request"};try{return await Ye(`/v1/security/approvals/${encodeURIComponent(n)}/decision`,{method:"POST",body:JSON.stringify({decision:e})})}catch(t){return{ok:!1,reason:t.data?.error||t.message}}}async function T0(n){if(!Ve||typeof n!="string"||!/^[0-9a-f-]{36}$/i.test(n))return{ok:!1,reason:"invalid-request"};try{return await Ye(`/v1/security/alerts/${encodeURIComponent(n)}/simulate`,{method:"POST",body:"{}"})}catch(e){return{ok:!1,reason:e.data?.error||e.message}}}async function C0(){if(!Ve)return{ok:!1,reason:"not-authenticated",responses:[]};try{let n=await Ye("/v1/security/responses");return{ok:!0,responses:Array.isArray(n.responses)?n.responses:[]}}catch(n){return{ok:!1,reason:n.data?.error||n.message,responses:[]}}}async function R0(n="External auditor",e=24){if(!Ve)return{ok:!1,reason:"not-authenticated"};if(typeof n!="string"||!Number.isInteger(e)||e<1||e>168)return{ok:!1,reason:"invalid-share-options"};try{return await Ye("/v1/security/auditor-shares",{method:"POST",body:JSON.stringify({auditorLabel:n,expiresInHours:e})})}catch(t){return{ok:!1,reason:t.data?.error||t.message}}}async function k0(){if(!Ve)return{ok:!1,reason:"not-authenticated",shares:[]};try{let n=await Ye("/v1/security/auditor-shares");return{ok:!0,shares:Array.isArray(n.shares)?n.shares:[]}}catch(n){return{ok:!1,reason:n.data?.error||n.message,shares:[]}}}async function L0(n){if(!Ve||typeof n!="string"||!/^[0-9a-f-]{36}$/i.test(n))return{ok:!1,reason:"invalid-request"};try{return await Ye(`/v1/security/auditor-shares/${encodeURIComponent(n)}`,{method:"DELETE"})}catch(e){return{ok:!1,reason:e.data?.error||e.message}}}async function P0(n){if(!Ve||typeof n!="string"||!/^[0-9a-f-]{36}$/i.test(n))return{ok:!1,reason:"invalid-request",accesses:[]};try{let e=await Ye(`/v1/security/auditor-shares/${encodeURIComponent(n)}/access-log`);return{ok:!0,accesses:Array.isArray(e.accesses)?e.accesses:[]}}catch(e){return{ok:!1,reason:e.data?.error||e.message,accesses:[]}}}function I0(n){let e="",t=s=>String(s??"").replace(/[&<>"']/g,r=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[r]),i=()=>{let s=Qc();n.innerHTML=`<div class="pad"><h2>\u2601\uFE0F ${l("CORTEX Cloud Identity & Sync")}</h2><p class="muted small">${l("Connect to a separately deployed CORTEX-compatible API. No cloud server is bundled with this client.")}</p>${e?`<p role="status" class="muted small">${t(e)}</p>`:""}<section class="card" style="margin:12px 0"><h3>${l("API endpoint")}</h3><label>${l("HTTPS API base URL")}<input id="cs-url" type="url" placeholder="${l("https://api.example.com")}" value="${t(s.baseUrl||"")}"></label><div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px"><button class="cta small" id="cs-config">${l("Save endpoint")}</button><button class="ghost small" id="cs-clear-config">${l("Disconnect endpoint")}</button></div></section><section class="card" style="margin:12px 0"><h3>${l("Cloud account")}</h3><p class="muted small">${l("Sign-in uses the server contract POST /v1/auth/session. The returned access token stays in memory and is cleared on reload.")}</p><label>${l("Email")}<input id="cs-email" type="email" autocomplete="username"></label><label>${l("Password")}<input id="cs-password" type="password" autocomplete="current-password"></label><label>${l("Authenticator or recovery code (if enabled)")}<input id="cs-login-otp" inputmode="text" autocomplete="one-time-code" placeholder="${l("6-digit code or XXXX-XXXX-XXXX-XXXX")}"></label><div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px"><button class="cta small" id="cs-signin" ${s.configured?"":l("disabled")}>${l("Sign in")}</button><button class="ghost small" id="cs-signout">${l("Sign out")}</button></div></section><div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px"><section class="card"><b>${s.configured?l("Configured"):l("Not configured")}</b><div class="muted small">${l("API")}</div></section><section class="card"><b>${s.authenticated?l("Signed in"):l("Signed out")}</b><div class="muted small">${l("Session")}</div></section><section class="card"><b>${s.queuedChanges}</b><div class="muted small">${l("Pending changes")}</div></section></div><section class="card" style="margin:12px 0"><h3>${l("Device management")}</h3><p class="muted small">${l("Register this browser installation, refresh its last-seen time, and revoke devices on your account.")}</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="cta small" id="cs-device-register" ${s.authenticated?"":l("disabled")}>${l("Register this device")}</button><button class="ghost small" id="cs-device-refresh" ${s.authenticated?"":l("disabled")}>${l("Refresh devices")}</button></div><div id="cs-devices" class="muted small" style="margin-top:8px">${l("Device list loads on request.")}</div></section><section class="card" style="margin:12px 0"><h3>${l("Active sessions")}</h3><p class="muted small">${l("Review signed-in sessions and revoke access from a specific session.")}</p><button class="ghost small" id="cs-session-refresh" ${s.authenticated?"":l("disabled")}>${l("Refresh sessions")}</button><div id="cs-sessions" class="muted small" style="margin-top:8px">${l("Session list loads on request.")}</div><div id="cs-approvals" class="muted small" style="margin-top:10px">${l("Security approvals load on request.")}</div></section><section class="card" style="margin:12px 0"><h3>${l("Change account password")}</h3><p class="muted small">${l("Use your current password and choose a new password of at least 12 characters. Other active sessions will be revoked.")}</p><label>${l("Current password")}<input id="cs-current-password" type="password" autocomplete="current-password"></label><label>${l("New password")}<input id="cs-new-password" type="password" autocomplete="new-password" minlength="12"></label><button class="cta small" id="cs-password-change" ${s.authenticated?"":l("disabled")}>${l("Change password")}</button></section><section class="card" style="margin:12px 0"><h3>${l("Security Policy")}</h3><p class="muted small">${l("Configure account-scoped detection rules. Enforce mode is reserved for future response actions; current rules only monitor and alert.")}</p><label>${l("Policy mode")}<select id="cs-policy-mode"><option value="monitor">${l("Monitor only")}</option><option value="enforce">${l("Enforce (no automatic actions yet)")}</option></select></label><label><input id="cs-policy-new-device" type="checkbox" checked> ${l("Alert on new devices")}</label><label><input id="cs-policy-failures" type="checkbox" checked> ${l("Alert on repeated failed sign-ins")}</label><label>${l("Failure threshold")}<input id="cs-policy-threshold" type="number" min="2" max="20" value="4"></label><button class="ghost small" id="cs-policy-refresh" ${s.authenticated?"":l("disabled")}>${l("Load policy")}</button> <button class="cta small" id="cs-policy-save" ${s.authenticated?"":l("disabled")}>${l("Save policy")}</button><div id="cs-policy-status" class="muted small" style="margin-top:8px">${l("Load account policy to begin.")}</div></section><section class="card" style="margin:12px 0"><h3>${l("Security Center")}</h3><p class="muted small">${l("Account security activity, active access and failed sign-in attempts over the last 7 days. Response controls run in simulation only and never revoke access automatically.")}</p><button class="ghost small" id="cs-security-refresh" ${s.authenticated?"":l("disabled")}>${l("Refresh security center")}</button><div id="cs-security-overview" class="muted small" style="margin-top:8px">${l("Security overview loads on request.")}</div><div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px"><label>${l("Severity")}<select id="cs-alert-severity"><option value="all">${l("All severities")}</option><option value="critical">${l("Critical")}</option><option value="high">${l("High")}</option><option value="medium">${l("Medium")}</option><option value="low">${l("Low")}</option></select></label><label>${l("Status")}<select id="cs-alert-status"><option value="all">${l("All statuses")}</option><option value="open">${l("Open")}</option><option value="acknowledged">${l("Acknowledged")}</option><option value="resolved">${l("Resolved")}</option></select></label><button class="ghost small" id="cs-alert-filter">${l("Apply filters")}</button></div><div id="cs-security-alerts" class="muted small" style="margin-top:10px">${l("Security alerts load on request.")}</div><div id="cs-security-events" class="muted small" style="margin-top:10px">${l("Security activity loads on request.")}</div><section style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line,rgba(128,128,128,.2))"><h4>${l("Audit integrity")}</h4><p class="muted small">${l("Verify the cryptographic chain for new audit events and export your account-scoped audit records.")}</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="ghost small" id="cs-audit-verify" ${s.authenticated?"":l("disabled")}>${l("Verify audit chain")}</button><button class="ghost small" id="cs-audit-export" ${s.authenticated?"":l("disabled")}>${l("Export audit JSON")}</button><button class="ghost small" id="cs-audit-anchor" ${s.authenticated?"":l("disabled")}>${l("Create external anchor")}</button><button class="ghost small" id="cs-audit-anchors" ${s.authenticated?"":l("disabled")}>${l("View anchors")}</button><button class="cta small" id="cs-audit-signed-report" ${s.authenticated?"":l("disabled")}>${l("Generate signed audit report")}</button></div><div id="cs-audit-status" class="muted small" style="margin-top:8px">${l("Audit verification has not been run.")}</div><section style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line,rgba(128,128,128,.2))"><h4>${l("Auditor access governance")}</h4><p class="muted small">${l("Create a time-limited, read-only share of a verified signed report. The auditor opens")} <code>/auditor.html</code>${l("; send the secret token separately through a secure channel.")}</p><label>${l("Auditor label")}<input id="cs-auditor-label" maxlength="80" value="External auditor"></label><label>${l("Access duration")}<select id="cs-auditor-expiry"><option value="1">${l("1 hour")}</option><option value="24" selected>${l("24 hours")}</option><option value="72">${l("3 days")}</option><option value="168">${l("7 days")}</option></select></label><div class="row" style="gap:8px;flex-wrap:wrap"><button class="cta small" id="cs-auditor-create" ${s.authenticated?"":l("disabled")}>${l("Create read-only access")}</button><button class="ghost small" id="cs-auditor-refresh" ${s.authenticated?"":l("disabled")}>${l("Refresh shares")}</button></div><div id="cs-auditor-result" class="muted small" style="margin-top:8px">${l("Create a share to generate a one-time token.")}</div><div id="cs-auditor-list" class="muted small" style="margin-top:8px">${l("Auditor shares load on request.")}</div></section></section><div id="cs-security-responses" class="muted small" style="margin-top:10px">${l("Response simulations load on request.")}</div></section><section class="card" style="margin:12px 0"><h3>${l("Two-factor authentication (TOTP)")}</h3><p class="muted small">${l("Protect sign-in with a time-based code from an authenticator app. Configure the Worker secret MFA_ENCRYPTION_KEY before enabling this feature.")}</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="ghost small" id="cs-mfa-status" ${s.authenticated?"":l("disabled")}>${l("Refresh MFA status")}</button><button class="cta small" id="cs-mfa-start" ${s.authenticated?"":l("disabled")}>${l("Set up authenticator")}</button></div><div id="cs-mfa-setup" class="muted small" style="margin-top:8px">${l("Sign in to manage two-factor authentication.")}</div><label>${l("Authenticator code")}<input id="cs-mfa-code" inputmode="text" autocomplete="one-time-code"></label><div class="row" style="gap:8px;flex-wrap:wrap"><button class="ghost small" id="cs-mfa-confirm" ${s.authenticated?"":l("disabled")}>${l("Confirm and enable")}</button><button class="ghost small" id="cs-mfa-disable" ${s.authenticated?"":l("disabled")}>${l("Disable MFA")}</button><button class="ghost small" id="cs-mfa-recovery" ${s.authenticated?"":l("disabled")}>${l("Regenerate recovery codes")}</button></div></section><section class="card" style="margin:12px 0"><h3>${l("Sync outbox")}</h3><p class="muted small">${l("Queue a sample metadata change to validate the integration, then synchronize accepted changes.")}</p><button class="ghost small" id="cs-sample">${l("Queue test change")}</button> <button class="cta small" id="cs-sync" ${!s.authenticated||!s.queuedChanges?l("disabled"):""}>${l("Sync now")}</button></section><p class="muted small">${l("Credentials are not saved. Use HTTPS in production. Local endpoint exceptions are limited to localhost development.")}</p></div>`,n.querySelector("#cs-config").onclick=()=>{let g=Xc(n.querySelector("#cs-url").value);e=g.ok?l("API endpoint saved."):`Endpoint rejected: ${g.reason}`,i()},n.querySelector("#cs-clear-config").onclick=()=>{Yc(),e="Cloud endpoint and in-memory session cleared.",i()},n.querySelector("#cs-signin").onclick=async()=>{let g=n.querySelector("#cs-signin");g.disabled=!0;let v=await jc(n.querySelector("#cs-email").value,n.querySelector("#cs-password").value,n.querySelector("#cs-login-otp").value);e=v.ok?v.newDevice?l("New device detected and registered. Review your active sessions."):"Signed in successfully.":`Sign-in failed: ${v.reason}`,i()},n.querySelector("#cs-signout").onclick=()=>{Kc(),e="Cloud session cleared.",i()},n.querySelector("#cs-password-change").onclick=async()=>{let g=n.querySelector("#cs-current-password").value,v=n.querySelector("#cs-new-password").value,x=n.querySelector("#cs-password-change");x.disabled=!0;let _=await g0(g,v);e=_.ok?"Password changed. Other sessions have been revoked.":l("Password change failed: ")+_.reason,i()},n.querySelector("#cs-device-register").onclick=async()=>{let g=await ed();e=g.ok?"This device is registered.":`Device registration failed: ${g.reason}`,await r()};let r=async()=>{let g=n.querySelector("#cs-devices");g.textContent=l("Loading devices\u2026");let v=await td();if(!v.ok){g.textContent=`${l("Unable to load devices: ")}${v.reason}`;return}g.innerHTML=v.devices.length?v.devices.map(x=>`<div class="row" style="justify-content:space-between;gap:8px;padding:7px 0;border-top:1px solid var(--line,rgba(128,128,128,.2))"><span><b>${t(x.label)}</b><br><span class="muted">${t(x.platform)} \xB7 ${x.revokedAt?"Revoked":`Last seen ${new Date(x.lastSeenAt).toLocaleString()}`}</span></span>${x.revokedAt?"":`<button class="ghost small" data-revoke="${t(x.id)}">Revoke</button>`}</div>`).join(""):"No registered devices.",g.querySelectorAll("[data-revoke]").forEach(x=>x.onclick=async()=>{let _=await id(x.dataset.revoke);e=_.ok?"Device revoked.":`Revoke failed: ${_.reason}`,await r()})};n.querySelector("#cs-device-refresh").onclick=async()=>{let g=await nd();e=g.ok?"Current device heartbeat updated.":`Heartbeat failed: ${g.reason}`,await r()};let o=async()=>{let g=n.querySelector("#cs-sessions");g.textContent=l("Loading sessions\u2026");let v=await o0();if(!v.ok){g.textContent=`${l("Unable to load sessions: ")}${v.reason}`;return}g.innerHTML=v.sessions.length?v.sessions.map(x=>`<div class="row" style="justify-content:space-between;gap:8px;padding:7px 0;border-top:1px solid var(--line,rgba(128,128,128,.2))"><span><b>${t(x.label||"Unknown device")}</b><br><span class="muted">${t(x.platform||"unknown")} \xB7 ${x.isCurrent?"Current session":`Created ${new Date(x.createdAt).toLocaleString()}`}${x.revokedAt?" \xB7 Revoked":""}</span></span>${!x.revokedAt&&!x.isCurrent?`<button class="ghost small" data-session-approval="${t(x.id)}">Request revocation approval</button>`:""}</div>`).join(""):"No active sessions.",g.querySelectorAll("[data-session-approval]").forEach(x=>x.onclick=async()=>{x.disabled=!0;let _=await E0(x.dataset.sessionApproval);e=_.ok?"Approval request created. It expires in 10 minutes.":`Request failed: ${_.reason}`,await o()})},a=async()=>{let g=n.querySelector("#cs-approvals"),v=await M0();if(!v.ok){g.textContent=l("Unable to load approvals: ")+v.reason;return}g.innerHTML=`<h4>${l("Pending security approvals")}</h4>`+(v.approvals.length?v.approvals.map(x=>`<div style="padding:7px 0;border-top:1px solid var(--line,rgba(128,128,128,.2))"><b>${t(x.actionType.replaceAll("_"," "))}</b> \xB7 ${t(x.status)}<br><span class="muted">Expires ${new Date(x.expiresAt).toLocaleString()}</span>${x.status==="pending"||x.status==="approved"&&x.executionState==="running"?`<div class="row" style="gap:6px;margin-top:5px"><button class="cta small" data-approval-decision="approve" data-approval-id="${t(x.id)}">${x.status==="pending"?"Approve & execute":"Retry interrupted execution"}</button>${x.status==="pending"?`<button class="ghost small" data-approval-decision="reject" data-approval-id="${t(x.id)}">Reject</button>`:""}</div>`:""}<div class="muted">Execution: ${t(x.executionState||"not_started")} \xB7 Attempts: ${Number(x.executionAttempts||0)}</div></div>`).join(""):"No approval requests."),g.querySelectorAll("[data-approval-decision]").forEach(x=>x.onclick=async()=>{x.disabled=!0;let _=await A0(x.dataset.approvalId,x.dataset.approvalDecision);e=_.ok?_.executed?`Approved: session access revoked${_.recovered?" (recovered safely)":""}.`:"Approval rejected.":`Decision failed: ${_.reason}`,await a(),await o()})};n.querySelector("#cs-session-refresh").onclick=async()=>{await o(),await a()},s.authenticated?(r(),o(),a()):(n.querySelector("#cs-devices").textContent=l("Sign in to view registered devices."),n.querySelector("#cs-sessions").textContent=l("Sign in to view sessions."),n.querySelector("#cs-approvals").textContent=l("Sign in to manage security approvals."));let d=n.querySelector("#cs-policy-status"),c=async()=>{let g=await a0();if(!g.ok){d.textContent=l("Unable to load policy: ")+g.reason;return}let v=g.policy;n.querySelector("#cs-policy-mode").value=v.mode,n.querySelector("#cs-policy-new-device").checked=v.alertOnNewDevice,n.querySelector("#cs-policy-failures").checked=v.alertOnRepeatedFailures,n.querySelector("#cs-policy-threshold").value=v.repeatedFailureThreshold,d.textContent=l("Policy loaded")+(v.updatedAt?" \xB7 Updated "+new Date(v.updatedAt).toLocaleString():" \xB7 Using defaults")+"."};n.querySelector("#cs-policy-refresh").onclick=c,n.querySelector("#cs-policy-save").onclick=async()=>{let g=n.querySelector("#cs-policy-save");g.disabled=!0;let v=await l0({mode:n.querySelector("#cs-policy-mode").value,alertOnNewDevice:n.querySelector("#cs-policy-new-device").checked,alertOnRepeatedFailures:n.querySelector("#cs-policy-failures").checked,repeatedFailureThreshold:Number(n.querySelector("#cs-policy-threshold").value)});g.disabled=!1,d.textContent=v.ok?"Policy saved. Current engine remains monitor-only.":l("Save failed: ")+v.reason},s.authenticated?c():d.textContent=l("Sign in to manage account security policy.");let u=async()=>{let g=n.querySelector("#cs-security-overview"),v=n.querySelector("#cs-security-events");g.textContent=l("Loading security overview\u2026"),v.textContent=l("Loading security activity\u2026");let[x,_,b,A]=await Promise.all([c0(),m0(50),b0(50,{severity:n.querySelector("#cs-alert-severity").value,status:n.querySelector("#cs-alert-status").value}),C0()]);if(!x.ok)g.textContent=`${l("Unable to load security overview: ")}${x.reason}`;else{let w=x.overview;g.innerHTML=`<div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px"><div><b>${Number(w.activeSessions)||0}</b><br><span class="muted">${l("Active sessions")}</span></div><div><b>${Number(w.activeDevices)||0}</b><br><span class="muted">${l("Active devices")}</span></div><div><b>${Number(w.failedLogins7d)||0}</b><br><span class="muted">${l("Failed logins \xB7 7 days")}</span></div></div>`}let T=n.querySelector("#cs-security-alerts");b.ok?(T.innerHTML=`<h4>${l("Security alerts")}</h4>`+(b.alerts.length?b.alerts.map(w=>`<div style="padding:8px 0;border-top:1px solid var(--line,rgba(128,128,128,.2))"><b>${t(w.title)}</b> \xB7 ${t(w.severity)} \xB7 ${t(w.status)}<br><span class="muted">${new Date(w.createdAt).toLocaleString()}</span><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:5px"><button class="ghost small" data-response-simulate="${t(w.id)}">${l("Simulate response")}</button>${w.status==="open"?`<button class="ghost small" data-alert-action="acknowledge" data-alert-ack="${t(w.id)}" data-alert-id="${t(w.id)}">Acknowledge</button>`:""}${w.status!=="resolved"?`<button class="ghost small" data-alert-action="resolve" data-alert-id="${t(w.id)}">Resolve</button>`:`<button class="ghost small" data-alert-action="reopen" data-alert-id="${t(w.id)}">Reopen</button>`}</div></div>`).join(""):"No security alerts."),T.querySelectorAll("[data-response-simulate]").forEach(w=>w.onclick=async()=>{w.disabled=!0;let M=await T0(w.dataset.responseSimulate);e=M.ok?`Simulation recorded: ${M.simulation.recommendedAction}. No account action was executed.`:`Simulation failed: ${M.reason}`,await u()}),T.querySelectorAll("[data-alert-action]").forEach(w=>w.onclick=async()=>{let M=await S0(w.dataset.alertId,w.dataset.alertAction);e=M.ok?{acknowledge:"Alert acknowledged.",resolve:"Alert resolved.",reopen:"Alert reopened."}[w.dataset.alertAction]:`Unable to update alert: ${M.reason}`,await u()})):T.textContent=`${l("Unable to load security alerts: ")}${b.reason}`;let E=n.querySelector("#cs-security-responses");A.ok?E.innerHTML=`<h4>${l("Response simulations")}</h4>`+(A.responses.length?A.responses.map(w=>`<div style="padding:6px 0;border-top:1px solid var(--line,rgba(128,128,128,.2))"><b>${t(w.recommendedAction.replaceAll("_"," "))}</b> \xB7 ${t(w.status)}<br><span class="muted">${new Date(w.createdAt).toLocaleString()} \xB7 Simulation only</span></div>`).join(""):"No response simulations yet."):E.textContent=`${l("Unable to load response simulations: ")}${A.reason}`,_.ok?v.innerHTML=`<h4>${l("Recent security activity")}</h4>`+(_.events.length?_.events.map(w=>`<div style="padding:7px 0;border-top:1px solid var(--line,rgba(128,128,128,.2))"><b>${t(w.action.replaceAll("_"," "))}</b><br><span class="muted">${new Date(w.createdAt).toLocaleString()}</span></div>`).join(""):"No security events recorded."):v.textContent=`${l("Unable to load security events: ")}${_.reason}`};n.querySelector("#cs-audit-verify").onclick=async()=>{let g=n.querySelector("#cs-audit-status");g.textContent=l("Verifying audit chain\u2026");let v=await d0();if(!v.ok){g.textContent=`${l("Verification failed: ")}${v.reason}`;return}let x=v.integrity;g.textContent=x.valid===null?`Verification incomplete: more than 10,000 chained records. Checked ${x.checked}; legacy unchained records: ${x.legacyUnchained}.`:`${x.valid?"Chain valid":"CHAIN INTEGRITY FAILURE"} \xB7 Verified ${x.checked} event(s) \xB7 Legacy unchained: ${x.legacyUnchained} \xB7 Head sequence: ${x.headSequence}`},n.querySelector("#cs-audit-export").onclick=async()=>{let g=n.querySelector("#cs-audit-status"),v=await u0(500);if(!v.ok){g.textContent=`${l("Export failed: ")}${v.reason}`;return}let x=new Blob([JSON.stringify({exportedAt:v.exportedAt,count:v.count,events:v.events},null,2)],{type:"application/json"}),_=URL.createObjectURL(x),b=document.createElement("a");b.href=_,b.download="cortex-audit-export.json",b.click(),URL.revokeObjectURL(_),g.textContent=`${l("Exported ")}${v.count} audit event(s).`},n.querySelector("#cs-audit-anchor").onclick=async()=>{let g=n.querySelector("#cs-audit-status");g.textContent=l("Verifying and anchoring current audit head\u2026");let v=await p0();g.textContent=v.ok?`External anchor ${v.alreadyAnchored?"already exists":"created"} \xB7 sequence ${v.anchor.sequence} \xB7 SHA-256 ${v.anchor.headHash}`:`Anchor failed: ${v.reason}`},n.querySelector("#cs-audit-anchors").onclick=async()=>{let g=n.querySelector("#cs-audit-status");g.textContent=l("Loading external anchors\u2026");let v=await f0();g.textContent=v.ok?`External anchors: ${v.anchors.length}${v.complete?"":" \xB7 list truncated"}. `+v.anchors.map(x=>`#${x.sequence} ${x.headHash}`).join(" | "):`Unable to load anchors: ${v.reason}`},n.querySelector("#cs-audit-signed-report").onclick=async()=>{let g=n.querySelector("#cs-audit-status");g.textContent=l("Verifying and signing audit report\u2026");let v=await h0();if(!v.ok){g.textContent=`${l("Signed report failed: ")}${v.reason}`;return}let x=new Blob([JSON.stringify({report:v.report,signature:v.signature,signatureAlgorithm:v.signatureAlgorithm,keyId:v.keyId,publicKey:v.publicKey,verificationHint:v.verificationHint},null,2)],{type:"application/json"}),_=URL.createObjectURL(x),b=document.createElement("a");b.href=_,b.download="cortex-signed-audit-report.json",b.click(),URL.revokeObjectURL(_),g.textContent=`${l("Signed report exported \xB7 ")}${v.report.eventCount} event(s) \xB7 key ${v.keyId}. Pin the key ID through a trusted channel before relying on the signature.`};let m=n.querySelector("#cs-auditor-result"),p=n.querySelector("#cs-auditor-list"),h=async()=>{p.textContent=l("Loading auditor shares\u2026");let g=await k0();if(!g.ok){p.textContent=l("Unable to load shares: ")+g.reason;return}p.innerHTML=g.shares.length?g.shares.map(v=>`<div style="padding:8px 0;border-top:1px solid var(--line,rgba(128,128,128,.2))"><b>${t(v.auditorLabel)}</b> \xB7 ${v.revokedAt?"Revoked":v.expiresAt>Date.now()?"Active":"Expired"}<br><span class="muted">Expires ${new Date(v.expiresAt).toLocaleString()} \xB7 Accesses ${Number(v.accessCount)||0} \xB7 Key ${t(v.keyId)}</span><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:5px"><button class="ghost small" data-auditor-log="${t(v.id)}">${l("Access log")}</button>${!v.revokedAt&&v.expiresAt>Date.now()?`<button class="ghost small" data-auditor-revoke="${t(v.id)}">Revoke</button>`:""}</div><div class="muted small" data-auditor-log-box="${t(v.id)}"></div></div>`).join(""):"No auditor shares.",p.querySelectorAll("[data-auditor-revoke]").forEach(v=>v.onclick=async()=>{v.disabled=!0;let x=await L0(v.dataset.auditorRevoke);e=x.ok?"Auditor access revoked.":l("Revoke failed: ")+x.reason,await h()}),p.querySelectorAll("[data-auditor-log]").forEach(v=>v.onclick=async()=>{let x=await P0(v.dataset.auditorLog),_=p.querySelector(`[data-auditor-log-box="${v.dataset.auditorLog}"]`);_.textContent=x.ok?`Access history: ${x.accesses.length} event(s). `+x.accesses.map(b=>`${new Date(b.accessedAt).toLocaleString()} \xB7 ${t(b.auditorLabel)}`).join(" | "):l("Access log failed: ")+x.reason})};n.querySelector("#cs-auditor-refresh").onclick=h,n.querySelector("#cs-auditor-create").onclick=async()=>{let g=n.querySelector("#cs-auditor-create");g.disabled=!0,m.textContent=l("Verifying chain and creating signed read-only share\u2026");let v=await R0(n.querySelector("#cs-auditor-label").value,Number(n.querySelector("#cs-auditor-expiry").value));if(g.disabled=!1,!v.ok){m.textContent=l("Share creation failed: ")+v.reason;return}m.innerHTML=`<b>${l("Share created. Copy this token now; it will not be shown again.")}</b><textarea readonly rows="3" style="width:100%;margin-top:6px">${t(v.token)}</textarea><button class="ghost small" id="cs-auditor-copy">${l("Copy token")}</button><p class="muted small">Read-only report \xB7 Expires ${new Date(v.share.expiresAt).toLocaleString()}. Auditor page: /auditor.html. Deliver the token separately from the page/API address.</p>`,m.querySelector("#cs-auditor-copy").onclick=async()=>{try{await navigator.clipboard.writeText(v.token),e=l("Auditor token copied.")}catch{e=l("Clipboard unavailable; select and copy the token manually.")}},await h()},s.authenticated&&h(),n.querySelector("#cs-security-refresh").onclick=u,n.querySelector("#cs-alert-filter").onclick=u,s.authenticated?u():(n.querySelector("#cs-security-overview").textContent=l("Sign in to view account security."),n.querySelector("#cs-security-alerts").textContent=l("Sign in to view security alerts."),n.querySelector("#cs-security-events").textContent=l("Sign in to view security activity."),n.querySelector("#cs-security-responses").textContent=l("Sign in to view response simulations."));let f=n.querySelector("#cs-mfa-setup"),y=async()=>{let g=await _0();f.textContent=g.ok?g.enabled?l("Two-factor authentication is enabled")+(g.enabledAt?l(" since ")+new Date(g.enabledAt).toLocaleString():"")+". "+l("Remaining recovery codes: ")+(g.remainingRecoveryCodes??0)+".":l("Two-factor authentication is disabled."):l("Unable to load MFA status: ")+g.reason};n.querySelector("#cs-mfa-status").onclick=y,n.querySelector("#cs-mfa-start").onclick=async()=>{let g=await v0();if(!g.ok){f.textContent=`${l("Enrollment failed: ")}${g.reason}`;return}f.textContent=`${l("Add this secret to your authenticator app: ")}${g.secret} \xB7 URI: ${g.otpauthUri}. Then enter the six-digit code and confirm.`},n.querySelector("#cs-mfa-confirm").onclick=async()=>{let g=await y0(n.querySelector("#cs-mfa-code").value);await y(),f.textContent=g.ok?l("MFA enabled. Save these 10 one-time recovery codes now. They will not be shown again: ")+(g.recoveryCodes||[]).join("  "):l("MFA setup failed: ")+g.reason},n.querySelector("#cs-mfa-disable").onclick=async()=>{let g=await x0(n.querySelector("#cs-mfa-code").value);e=g.ok?l("Two-factor authentication disabled."):l("MFA disable failed: ")+g.reason,await y()},n.querySelector("#cs-mfa-recovery").onclick=async()=>{let g=await w0(n.querySelector("#cs-mfa-code").value);f.textContent=g.ok?l("New recovery codes. All previous codes are now invalid; save these codes because they will not be shown again: ")+(g.recoveryCodes||[]).join("  "):l("Recovery code rotation failed: ")+g.reason},s.authenticated&&y(),n.querySelector("#cs-sample").onclick=()=>{let g=Jc({type:"diagnostic",entityId:`client-${Date.now()}`,operation:"upsert",payload:{source:"cortex-cloud-sync",createdAt:Date.now()}});e=g.ok?l("Diagnostic change queued."):`Queue failed: ${g.reason}`,i()},n.querySelector("#cs-sync").onclick=async()=>{let g=await Zc();e=g.ok?`Synchronization accepted ${g.synced} change(s); ${g.remaining} remain.`:`Sync failed: ${g.reason}`,i()}};i()}var fc={home:{icon:"\u25EE",nameKey:"Home",render:In},browser:{icon:"\u{1F310}",nameKey:"Browser",render:Lm},files:{icon:"\u{1F5C2}",nameKey:"Files",render:$m},search:{icon:"\u{1F50D}",nameKey:"Search",render:Fm},world:{icon:"\u{1F30D}",nameKey:"World",render:Ev},identity:{icon:"\u{1FAAA}",nameKey:"Identity",render:Tv},creator:{icon:"\u{1F6E0}",nameKey:"Creator",render:kv},market:{icon:"\u{1F6D2}",nameKey:"Market",render:Pv},tv:{icon:"\u{1F4FA}",nameKey:"TV",render:Gv},store:{icon:"\u{1F3EA}",nameKey:"Store",render:Yv},settings:{icon:"\u2699\uFE0F",nameKey:"Settings",render:Hv},about:{icon:"\u2139\uFE0F",nameKey:"About CORTEX",render:Kv},system:{icon:"\u{1F5A5}\uFE0F",nameKey:"System Control Center",render:wy},network:{icon:"\u{1F310}",nameKey:"Network Manager",render:ky},packages:{icon:"\u{1F4E6}",nameKey:"Update & Package Manager",render:Uy},developer:{icon:"\u{1F9F0}",nameKey:"Developer Studio",render:jy},runtime:{icon:"\u25B6\uFE0F",nameKey:"App Runtime",render:Qy},marketplace:{icon:"\u{1F6CD}\uFE0F",nameKey:"CORTEX App Marketplace",render:n0},accounts:{icon:"\u{1F464}",nameKey:"Developer Accounts",render:i0},cloud:{icon:"\u2601\uFE0F",nameKey:"Cloud Identity & Sync",render:I0},...Object.fromEntries(Object.entries(pc).map(([n,e])=>[n,{icon:e.icon,nameKey:e.nameKey,descKey:e.descKey,render:e.render,applet:!0}]))};window.__omni=window.__omni||{};window.__omni.APPS=fc;window.__omni.core={diagnostics:aa,resources:ca,kernel:da,security:pa,processes:ma,memory:ga,storage:va,recovery:vc,createRestorePoint:Ho,listRestorePoints:mc,restorePoint:yy,deleteRestorePoint:xy,exportBackup:gc,validateBackup:Ep,importBackup:_y,snapshotWindows:Of,restoreWindows:$f,listProcesses:Af,terminateAppProcesses:Tf,pruneTerminatedProcesses:Qr,revokeAppPermissions:bf,setPermissionApprovalHandler:_f,recoverApp:vf,registerAppRecovery:gf,reportError:yi,runtime:Zy,runtimeSessions:zr,stopRuntimeSession:qs,stopAllRuntimeSessions:Jy,validateRuntimePayload:Lp,launchSandboxedApp:Uc,system:Vo,systemMaintenance:yc,createSystemBackup:Ap,network:Xi,flushNetworkQueue:Ur,enqueueNetworkJob:Ty,cancelNetworkJob:Cy,packages:Or,packageCatalog:wc,checkPackageUpdates:Yo,installPackage:$r,updatePackage:bc,uninstallPackage:Fr,rollbackPackage:Sc,exportPackageState:Mc,validatePackageState:Cp,importPackageState:Ny,packageHistory:Xo,developer:Ky,developerProjects:bn,createDeveloperProject:jo,deleteDeveloperProject:Ic,exportDeveloperProject:Dc,validateDeveloperProjectFile:Rp,importDeveloperProject:Yy,createDeveloperSDK:Nc,identity:By,developerAccounts:Tc,activeDeveloperAccount:gi,createDeveloperAccount:Cc,updateDeveloperAccount:Rc,selectDeveloperAccount:kc,deleteDeveloperAccount:Lc,developerIdentityEvents:Pc,marketplace:Vc,submitMarketplaceListing:Oc,reviewMarketplaceListing:Zo,listMarketplaceListings:Gs,listMarketplaceSubmissions:$c,installMarketplaceListing:Fc,uninstallMarketplaceListing:Bc,rateMarketplaceListing:zc,getMarketplaceRating:Hc,cloudSync:Qc,configureCloudSync:Xc,clearCloudConfiguration:Yc,cloudSignIn:jc,setCloudAccessToken:$p,clearCloudSession:Kc,enqueueCloudChange:Jc,syncCloudChanges:Zc,registerCloudDevice:ed,listCloudDevices:td,heartbeatCloudDevice:nd,revokeCloudDevice:id};window.__omni.t=l;window.__omni.wm={openApp:Ie};window.__omni.iconMenu=eu;var OE={emerald:"#10b981",glass:"#5b8cff",neon:"#c04bff",frost:"#3b6bff",sunset:"#ff7a45",forest:"#2fd48a",ocean:"#2aa8ff",amoled:"#ffffff",sakura:"#ff6fa8",crimson:"#ff2d55",gold:"#ffcf4d",mint:"#2fe0b4",lavender:"#7a5ae0",graphite:"#8a93a8",cyber:"#fff200",desert:"#e0a85a",arctic:"#3a86c8"};function Qo(){let n=L.get("accent",null)||OE[L.get("theme","emerald")]||"#10b981";document.documentElement.style.setProperty("--accent",n)}function Bp(){document.body.dataset.theme=L.get("theme","emerald"),Qo()}function ea(){let n=L.get("wallpaper","aurora");document.body.dataset.wallpaper=n;let e=document.getElementById("wp");e||(e=document.createElement("div"),e.id="wp",document.body.prepend(e));let t=Rn(n);e.style.background=t,e.hidden=!t,document.body.classList.toggle("has-wp",!!t),document.body.dataset.icons=L.get("iconShape","auto");try{t&&!String(n).startsWith("my:")&&t.length<4e5?L.set("wpcss",t):L.set("wpcss","")}catch{}}async function $E(){Qo(),Bp(),ea(),await ef(),await am(),Qo(),ea(),Bp(),ra(),window.addEventListener("resize",ra),document.addEventListener("omni:ui",a=>{let d=!!(a.detail&&a.detail.keep);ra(),d||An(),In(document.getElementById("screen"),d)}),jv();let n=a=>{let d=()=>{try{a()}catch{}};requestAnimationFrame(()=>window.requestIdleCallback?requestIdleCallback(d,{timeout:1200}):setTimeout(d,60))};cf(),ay(),fy(),my(),n(()=>{Wf(),gp(),Sm()});let e=async()=>{await nm(),document.dispatchEvent(new CustomEvent("omni:nativeapps"))};window.addEventListener("omni-apps-changed",e),window.addEventListener("omni-home",()=>{["lang-modal","notif-panel","start-menu","switcher"].forEach(a=>{let d=document.getElementById(a);d&&(d.hidden=!0)}),document.querySelector(".nt-sheet")?.remove(),An(),In(document.getElementById("screen"))}),e(),dy();let t=document.getElementById("root"),i=document.getElementById("screen");document.getElementById("tb-home").onclick=()=>{An(),In(i)},document.getElementById("tb-full").onclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{})},document.getElementById("tb-apps").onclick=()=>document.dispatchEvent(new CustomEvent("omni:start")),document.getElementById("tb-lang").onclick=()=>document.getElementById("lang-modal").hidden=!1;let s=()=>{let a=new Date;document.getElementById("tb-clock").textContent=a.toLocaleTimeString([document.documentElement.lang||"en"].map(d=>d+"-u-nu-latn"),{hour:"2-digit",minute:"2-digit"})};s(),setInterval(s,2e4),(a=>a())(()=>{t.hidden=!1,In(i),uy();let a=L.get("startApp","home");a!=="home"&&fc[a]&&!location.hash&&location.pathname==="/"&&Ie(a),ey(),rf(),nf(),n(Vf),dp()}),"serviceWorker"in navigator&&n(()=>navigator.serviceWorker.register("/sw.js").catch(()=>{})),Ay(window);let r=document.getElementById("tb-offline"),o=()=>{r&&(r.hidden=navigator.onLine)};window.addEventListener("online",o),window.addEventListener("offline",o),o(),window.addEventListener("beforeinstallprompt",a=>{a.preventDefault(),window.__omni.installPrompt=a,document.dispatchEvent(new CustomEvent("omni:installable"))}),window.addEventListener("appinstalled",()=>{window.__omni.installPrompt=null,L.set("pwaInstalled",!0),document.dispatchEvent(new CustomEvent("omni:installable"))})}document.addEventListener("omni:lang",()=>{let n=(t,i)=>{let s=document.getElementById(t);s&&(s.title=l(i))};n("tb-home","Home"),n("tb-notif","Notifications"),n("tb-lang","Language"),n("tb-full","Fullscreen"),n("tb-switch","Open apps"),n("tb-apps","All apps");let e=document.getElementById("tb-offline");e&&(e.textContent=l("OFFLINE")),Qo(),ea(),An(),In(document.getElementById("screen"))});document.addEventListener("omni:nativeapps",()=>{!document.querySelector(".window:not(.min)")&&document.querySelector(".home.os")&&In(document.getElementById("screen"))});document.addEventListener("omni:accent",Qo);document.addEventListener("omni:theme",Bp);document.addEventListener("omni:wallpaper",ea);window.addEventListener("resize",()=>{String(L.get("wallpaper","")).startsWith("my:")&&ea()});$E();})();
/*! Bundled license information:

three/build/three.module.js:
  (**
   * @license
   * Copyright 2010-2024 Three.js Authors
   * SPDX-License-Identifier: MIT
   *)
*/
