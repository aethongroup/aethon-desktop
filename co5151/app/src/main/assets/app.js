(()=>{var Zp=Object.defineProperty;var js=(n,t)=>()=>(n&&(t=n(n=0)),t);var jd=(n,t)=>{for(var e in t)Zp(n,e,{get:t[e],enumerable:!0})};var Qd,tu=js(()=>{Qd=["en","ar","af","sq","am","hy","az","eu","be","bn","bs","bg","ca","ceb","ny","zh-CN","zh-TW","hr","cs","da","nl","et","tl","fi","fr","fy","gl","ka","de","el","gu","ht","ha","he","hi","hu","is","ig","id","ga","it","ja","jw","kn","kk","km","rw","ko","ku","ky","lo","la","lv","lt","mk","mg","ms","ml","mt","mi","mr","mn","my","ne","no","ps","fa","pl","pt","pa","ro","ru","gd","sr","sn","sd","si","sk","sl","so","es","su","sw","sv","tg","ta","te","th","tr","uk","ur","ug","uz","vi","yi","or","co","haw"]});function ds(){return qa}function g(n){return qa==="en"||!Qs?n:Qs[n]||n}async function eu(n){let t=["/i18n/"+n,"i18n/"+n,"./i18n/"+n];for(let e of t)try{let i=await fetch(e);if(i.ok)return await i.json()}catch{}for(let e of t)try{let i=await new Promise((s,r)=>{let o=new XMLHttpRequest;o.open("GET",e),o.onload=()=>(o.status===200||o.status===0)&&o.responseText?s(o.responseText):r(),o.onerror=r,o.send()});return JSON.parse(i)}catch{}return null}async function nu(){if($r)return $r;let n=await eu("index.json");return $r=n&&n.languages&&n.languages.length>2?n:{languages:Qd},$r}function iu(n){try{return new Intl.DisplayNames([n],{type:"language"}).of(n)||n}catch{return n}}async function Xa(n,t=!0){let e=!0;if(n!=="en"){let s=await eu(n+".json");if(s)try{localStorage.setItem("omni.dict."+n,JSON.stringify(s))}catch{}else try{s=JSON.parse(localStorage.getItem("omni.dict."+n)||"null")}catch{s=null}s?Qs=s:(e=!1,Qs=null,n="en")}else Qs=null;qa=n;let i=Ga.includes(n);return document.documentElement.dir=i?"rtl":"ltr",document.documentElement.lang=n,t&&localStorage.setItem("omni.lang",n),document.dispatchEvent(new CustomEvent("omni:lang",{detail:{ok:e}})),e}async function su(){let e=new URL(location.href).searchParams.get("lang")||localStorage.getItem("omni.lang")||"en";e&&e!=="en"?await Xa(e,!0):document.documentElement.dir="ltr"}var Ga,Qs,qa,$r,Wt=js(()=>{tu();Ga=["ar","he","fa","ur","ps","ku","sd","yi","ug"],Qs=null,qa="en",$r=null});var Ya,D,jt=js(()=>{Ya="omni.",D={get(n,t){try{let e=localStorage.getItem(Ya+n);return e==null?t:JSON.parse(e)}catch{return t}},set(n,t){localStorage.setItem(Ya+n,JSON.stringify(t)),document.dispatchEvent(new CustomEvent("omni:store:"+n))},remove(n){localStorage.removeItem(Ya+n)}}});function bu(){D.get("notifs",null)||(D.set("notifs",[]),ir())}function ni({icon:n="\u{1F514}",titleKey:t,bodyKey:e,app:i="CORTEX"}){let s=D.get("notifs",[]);s.unshift({id:"n"+Date.now().toString(36),time:Date.now(),icon:n,titleKey:t,bodyKey:e,app:i,read:!1}),D.set("notifs",s.slice(0,50)),ir()}function Ci(){return D.get("notifs",[])}function sr(n){D.set("notifs",n),ir()}function Su(){sr(Ci().map(n=>({...n,read:!0})))}function ir(){let n=D.get("notifs",[]),t=document.getElementById("notif-dot");t&&(t.hidden=!n.some(e=>!e.read))}function Mu(){let n=document.getElementById("tb-notif"),t=document.getElementById("notif-panel");document.addEventListener("click",e=>{!t.hidden&&!e.target.closest("#notif-panel")&&!e.target.closest("#tb-notif")&&(t.hidden=!0)}),document.addEventListener("omni:lang",()=>{t.hidden||Eu(t)})}function Wr(n){if(n==null||!isFinite(+n)||+n<=0)return"";let t=Math.max(0,Math.round((Date.now()-+n)/6e4));if(t<1)return g("just now");if(t<60)return t+" "+g("min ago");let e=Math.round(t/60);return e<24?e+" "+g("h ago"):Math.round(e/24)+" "+g("d ago")}function Eu(n){let t=D.get("notifs",[]);n.innerHTML=`<div class="np-card">
    <div class="np-head">${g("Notifications")}
      ${t.length?`<button class="ghost small" id="np-clear">${g("Clear all")}</button>`:""}</div>
    ${t.map(i=>`<div class="np-item">
      <span class="np-icon">${i.icon}</span>
      <div><b>${g(i.titleKey)}</b><p>${g(i.bodyKey)}</p><span class="np-time">${Wr(i.time)}</span></div>
    </div>`).join("")||`<div class="np-item">${g("No notifications.")}</div>`}
  </div>`;let e=n.querySelector("#np-clear");e&&(e.onclick=()=>{D.set("notifs",[]),ir(),Eu(n)}),D.set("notifs",t.map(i=>({...i,read:!0}))),ir()}var hs=js(()=>{Wt();jt()});var Hd={};jd(Hd,{close:()=>Si,dev:()=>ke,initShade:()=>zd,isOpen:()=>mn,open:()=>Fd,showVolume:()=>Bd,toggle:()=>vp});function J_(){jn=document.createElement("div"),jn.id="shade-scrim",jn.hidden=!0,re=document.createElement("div"),re.id="shade",re.setAttribute("aria-hidden","true"),document.getElementById("root").append(jn,re),jn.onclick=()=>Si()}function mn(){return re&&re.classList.contains("open")}function Fd(){bi=0,os=!1,Dn(),jn.hidden=!1,requestAnimationFrame(()=>{re.classList.add("open"),jn.classList.add("open"),re.style.transform=""}),re.setAttribute("aria-hidden","false"),Su()}function Si(){re&&(bi=0,os=!1,re.classList.remove("open"),jn.classList.remove("open"),re.style.transform="",re.setAttribute("aria-hidden","true"),setTimeout(()=>{mn()||(jn.hidden=!0)},320))}function vp(){mn()?Si():Fd()}function fp(n,t,e,i,s){return`<div class="qs-slider ${s?"":"off"}" data-s="${n}"><span class="qs-ic">${t}</span><div class="qs-track"><i style="width:${Math.round((i??.5)*100)}%"></i><input type="range" min="0" max="100" value="${Math.round((i??.5)*100)}" ${s?"":"disabled"} aria-label="${e}"></div></div>`}function j_(n,t){n=n||{};let e=n.package||n.packageName||n.pkg||"";return{key:n.key!=null?String(n.key):n.id!=null?String(n.id):e+":"+pp(n.time||n.timeStamp||n.postTime)+":"+t,pkg:e,app:n.app||n.appName||n.appLabel||e||g("Phone"),title:n.title||n.notificationTitle||"",text:n.text||n.body||n.content||n.bigText||"",time:pp(n.time||n.timeStamp||n.postTime||n.when),clearable:n.clearable!==!1&&!(n.ongoing&&n.clearable!==!0),hasIntent:n.hasIntent===void 0?!0:!!n.hasIntent,raw:n}}function mp(n){let t={};return n.forEach(e=>{var i;(t[i=e.app]||(t[i]=[])).push(e)}),t}function Dn(){if(bi){os=!0;return}let n=Ci(),t={};n.forEach(m=>{var v;(t[v=m.app||"CORTEX"]||(t[v]=[])).push(m)});let e=ke.getVolume(),i=ke.getBrightness(),s=!!Od(),r=Ud(fe("getBattery")),o=fe("isWifiEnabled"),a=as("listNotifications"),l=ke.notifAccess(),c=l?ke.notifs().map(j_).filter(m=>m.clearable):[],d=new Date,u=(()=>{try{return[document.documentElement.lang||void 0]}catch{return[]}})();re.innerHTML=`<div class="shade-in">
    <div class="shade-head"><div><div class="sh-time">${d.toLocaleTimeString(u,{hour:"2-digit",minute:"2-digit"})}</div><div class="sh-date">${d.toLocaleDateString(u,{weekday:"long",day:"numeric",month:"long"})}</div>${r?`<div class="sh-bat">${r.percent}%${r.charging?" \u26A1":""}${o===!0?" \xB7 Wi-Fi":""}</div>`:""}</div>
      <button class="sh-x" id="sh-close" aria-label="${g("Close")}">${Ke.x}</button></div>
    <div class="qs-tiles">
      <button class="qs-tile" data-q="theme">${Ke.palette}<span>${g("Style")}</span></button>
      <button class="qs-tile" data-q="lang">${Ke.lang}<span>${g("Language")}</span></button>
      <button class="qs-tile" data-q="full">${Ke.full}<span>${g("Fullscreen")}</span></button>
      <button class="qs-tile" data-q="home">${Ke.home}<span>${g("Home screen")}</span></button>
      <button class="qs-tile" data-q="settings">${Ke.gear}<span>${g("Settings")}</span></button>
      ${s?`<button class="qs-tile" data-q="android">${Ke.phone}<span>${g("Phone settings")}</span></button>`:""}
      ${as("setFlashlight")?`<button class="qs-tile ${fe("isFlashlightOn")?"on":""}" data-q="flash">${Ke.sun}<span>${g("Flashlight")}</span></button>`:""}
      ${as("openPanel")?[["internet","Internet"],["bluetooth","Bluetooth"],["airplane","Airplane"],["hotspot","Hotspot"],["dnd","Do not disturb"],["display","Display"]].map(([m,v])=>`<button class="qs-tile" data-q="panel:${m}">${Ke.gear}<span>${g(v)}</span></button>`).join(""):""}
    </div>
    <div class="qs-sliders">
      ${fp("vol",Ke.vol,g("Volume"),e,ke.hasVolume())}
      ${fp("bri",Ke.sun,g("Brightness"),i,ke.hasBrightness()&&ke.canWrite())}
      ${ke.hasBrightness()&&!ke.canWrite()?`<button class="ghost small" id="bri-grant">${g("Allow brightness control")}</button>`:""}
      ${!ke.hasVolume()&&!ke.hasBrightness()?`<p class="muted small">${g("Volume and brightness control the phone only inside the CORTEX Android app.")}</p>`:""}
    </div>
    <div class="nt-head"><b>${g("Notifications")}</b>${n.length||c.length?`<button class="ghost small" id="nt-clear">${g("Clear all")}</button>`:""}</div>
    ${a&&!l?`<div class="nt-group nt-access"><p>${g("Show your phone notifications here by allowing notification access.")}</p><button class="cta small" id="nt-grant">${g("Allow notification access")}</button><p class="muted small">${g("If access is greyed out on Android 13 or newer: open the CORTEX app info, tap the three dots, then Allow restricted settings.")}</p><button class="ghost small" id="nt-appinfo">${g("Open app info")}</button></div>`:""}
    ${Object.entries(mp(c)).map(([m,v])=>`<section class="nt-group nat" data-napp="${m.replace(/"/g,"")}"><div class="nt-gh"><span class="g-name"></span></div>${v.map((b,M)=>`<div class="nt-card nat-card" data-key="${b.key}"><span class="nt-ic"><img alt=""></span><div class="nt-tx"><b></b><p></p></div><span class="nt-ago"></span></div>`).join("")}</section>`).join("")}
    <div class="nt-groups">${Object.entries(t).map(([m,v])=>`<section class="nt-group" data-app="${m}">
      <div class="nt-gh"><span>${m}</span><button class="nt-gx" data-clear="${m}">${g("Clear")}</button></div>
      ${v.map(b=>`<div class="nt-card" data-id="${b.id}"><span class="nt-ic">${b.icon}</span><div class="nt-tx"><b>${b.title||g(b.titleKey)}</b><p>${b.body||g(b.bodyKey)}</p></div><span class="nt-ago">${Wr(b.time)}</span></div>`).join("")}
    </section>`).join("")||`<p class="muted nt-none">${g("No notifications.")}</p>`}</div>
    <div class="sh-grab"></div>
  </div>`,re.querySelector("#sh-close").onclick=Si;let h=re.querySelector("#nt-grant");h&&(h.onclick=()=>fe("requestNotificationAccess"));let p=re.querySelector("#nt-appinfo");p&&(p.onclick=()=>fe("appInfo","com.aethon.omniverse"));let f=re.querySelector("#bri-grant");f&&(f.onclick=()=>fe("requestWriteSettings")),re.querySelectorAll(".nt-group.nat").forEach(m=>{let v=mp(c)[m.dataset.napp]||[];m.querySelector(".g-name").textContent=m.dataset.napp,m.querySelectorAll(".nat-card").forEach((b,M)=>{let S=v[M];if(!S)return;b.querySelector("b").textContent=S.title||"",b.querySelector("p").textContent=S.text||"",b.querySelector(".nt-ago").textContent=S.time?Wr(S.time):"";let C=b.querySelector("img");try{let E=fe("getIcon",S.pkg,64);E?C.src=/^data:|^https?:/.test(E)?E:"data:image/png;base64,"+E:C.remove()}catch{C.remove()}b.dataset.key=S.key,b.onclick=()=>{b.__sw||S.hasIntent&&(Si(),fe("openNotification",S.key))},b.dataset.id="n:"+S.key,b.dataset.clearable=S.clearable?"1":""})});let y=re.querySelector("#nt-clear");y&&(y.onclick=()=>{sr([]),fe("dismissAllNotifications"),Dn()}),re.querySelectorAll("[data-clear]").forEach(m=>m.onclick=()=>{sr(Ci().filter(v=>(v.app||"CORTEX")!==m.dataset.clear)),Dn()}),re.querySelectorAll(".qs-tile").forEach(m=>m.onclick=()=>{let v=m.dataset.q;if(v==="theme"){let b=D.get("theme","emerald");D.set("theme",Nd[(Nd.indexOf(b)+1)%Nd.length]),D.set("accent",""),document.dispatchEvent(new CustomEvent("omni:theme"));return}if(v==="flash"){let b=!fe("isFlashlightOn");fe("setFlashlight",b),m.classList.toggle("on",b);return}if(Si(),v.startsWith("panel:"))fe("openPanel",v.slice(6));else if(v==="lang")document.getElementById("lang-modal").hidden=!1;else if(v==="full")document.getElementById("tb-full").click();else if(v==="home")document.getElementById("tb-home").click();else if(v==="settings")try{(window.__omni.wm&&window.__omni.wm.openApp?window.__omni.wm:window.__omni).openApp("settings")}catch{}else v==="android"&&fe("openSettings")}),re.querySelectorAll(".qs-slider input").forEach(m=>{let v=m.closest(".qs-slider").dataset.s;m.oninput=()=>{let b=m.value/100;m.previousElementSibling.style.width=m.value+"%",v==="vol"?(ke.setVolume(b),Bd(b,!0)):ke.setBrightness(b)}}),re.querySelectorAll(".nt-card").forEach(m=>{let v=0,b=0,M=!1;m.addEventListener("pointerdown",C=>{v=C.clientX,b=0,M=!0}),m.addEventListener("pointermove",C=>{M&&(b=C.clientX-v,Math.abs(b)>8&&(m.style.transition="none",m.style.transform=`translateX(${b}px)`,m.style.opacity=String(1-Math.min(1,Math.abs(b)/220))))});let S=()=>{M&&(M=!1,m.style.transition="",Math.abs(b)>90?(m.classList.add("gone"),m.style.transform=`translateX(${b>0?400:-400}px)`,m.style.opacity="0",setTimeout(()=>{m.dataset.key?fe("dismissNotification",m.dataset.key):sr(Ci().filter(C=>C.id!==m.dataset.id)),Dn()},220)):(m.style.transform="",m.style.opacity=""))};m.addEventListener("pointerup",S),m.addEventListener("pointercancel",S),m.addEventListener("pointerleave",S)})}function Bd(n,t){n==null&&(n=ke.getVolume()??.5),kn||(kn=document.createElement("div"),kn.id="vol-panel",document.getElementById("root").appendChild(kn)),kn.dataset.style=D.get("volstyle","pill");let e=Math.round(n*100);kn.style.setProperty("--v",e+"%"),kn.style.setProperty("--vn",n),kn.innerHTML=`<span class="vp-ic">${e===0?Ke.mute:Ke.vol}</span><div class="vp-bar"><i></i></div><b class="vp-n">${e}</b>
    <svg class="vp-ring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" /><circle class="vp-arc" cx="22" cy="22" r="18" style="stroke-dasharray:${(113*n).toFixed(1)} 113"/></svg>`,kn.classList.add("show"),clearTimeout(gp),gp=setTimeout(()=>kn.classList.remove("show"),1800)}function zd(){J_();let n=document.getElementById("tb-notif");n&&(n.onclick=c=>{c.stopPropagation(),vp()});let t=null,e=0,i="",s=()=>Math.max(64,Math.min(150,Math.round(window.innerHeight*.16))),r=c=>document.querySelector(".window:not(.min)")?!1:!(c&&c.closest&&c.closest(".app-icon, .os-dock, button, .qs-tile"));document.addEventListener("touchstart",c=>{let d=c.touches[0];if(d){if(mn()){t=d.clientY,e=d.clientX,i="close";return}if(d.clientY<s()&&r(c.target)){t=d.clientY,e=d.clientX,i="open";return}t=null}},{passive:!0}),document.addEventListener("touchmove",c=>{if(t==null)return;let d=c.touches[0].clientY-t;if(i==="open"&&d>50&&Math.abs(c.touches[0].clientX-e)<d){t=null;try{document.activeElement&&document.activeElement.blur&&document.activeElement.blur()}catch{}Fd()}else i==="close"&&d<-70&&!c.target.closest(".nt-groups")&&(t=null,Si())},{passive:!0}),document.addEventListener("touchend",()=>{t=null},{passive:!0}),document.addEventListener("keydown",c=>{c.key==="Escape"&&mn()&&Si()});let o=0,a=c=>{!mn()||!(c.target&&c.target.closest&&c.target.closest("#shade"))||(bi++,clearTimeout(o),o=setTimeout(()=>{bi=0,os&&(os=!1,Dn())},4e3))},l=()=>{bi&&(bi=0,clearTimeout(o),os&&(os=!1,setTimeout(()=>{!bi&&mn()&&Dn()},80)))};document.addEventListener("pointerdown",a,!0),document.addEventListener("pointerup",l,!0),document.addEventListener("pointercancel",l,!0),window.addEventListener("omni-volume",c=>{let d=c.detail||{},u=d.percent!=null?d.percent/100:d.max?d.level/d.max:ke.getVolume();Bd(u??void 0)}),window.addEventListener("omni-notifications",()=>{mn()&&Dn()}),window.addEventListener("focus",()=>{mn()&&Dn()}),document.addEventListener("omni:lang",()=>{mn()&&Dn()}),document.addEventListener("omni:theme",()=>{mn()&&Dn()})}var Od,as,fe,Ud,ke,Ke,Nd,re,jn,pp,bi,os,kn,gp,Da=js(()=>{Wt();jt();hs();Od=()=>window.OmniNative||null,as=n=>{let t=Od();return!!(t&&typeof t[n]=="function")},fe=(n,...t)=>{try{return as(n)?Od()[n](...t):void 0}catch{return}},Ud=n=>{try{return typeof n=="string"?JSON.parse(n):n}catch{return null}},ke={hasVolume(){return as("getVolume")},hasBrightness(){return as("getBrightness")},getVolume(n="music"){let t=Ud(fe("getVolume",n));return t==null?null:typeof t=="number"?t/100:t.percent!=null?t.percent/100:t.max?t.level/t.max:null},setVolume(n,t="music"){fe("setVolume",t,Math.round(n*100))},getBrightness(){let n=fe("getBrightness");return n==null?null:+n/100},setBrightness(n){fe("setBrightness",Math.max(1,Math.round(n*100)))},canWrite(){let n=fe("canWriteSettings");return n===void 0?!0:!!n},notifAccess(){return as("listNotifications")&&!!fe("hasNotificationAccess")},notifs(){let n=Ud(fe("listNotifications"));return Array.isArray(n)?n:[]}},Ke={vol:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/></svg>',mute:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',sun:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',palette:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a3 3 0 003-3c0-6-4-11-8-11z"/><circle cx="7.5" cy="11" r="1"/><circle cx="11" cy="7" r="1"/><circle cx="16" cy="8" r="1"/></svg>',lang:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h8M7 3v2M4 9c1 3 3 5 6 6M10 5c-1 5-3 8-7 10M13 21l4-10 4 10M14.5 18h5"/></svg>',full:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',gear:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/></svg>',phone:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',home:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/></svg>',x:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'},Nd=["emerald","glass","neon","frost","sunset","forest","ocean","amoled","sakura"];pp=n=>{if(n==null)return 0;let t=typeof n=="number"?n:+new Date(n);return isFinite(t)?t:0};bi=0,os=!1});(function(){"use strict";if(typeof Element>"u"||window.__omniGuard)return;var n="http://www.w3.org/1999/xhtml",t=/^(script|iframe|frame|frameset|object|embed|applet|base|meta|portal|noembed|noframes)$/i,e=/^(href|src|xlink:href|action|formaction|data|poster|background|ping|codebase|longdesc|manifest|cite|usemap|lowsrc|dynsrc)$/i,i=/^(template|textarea|style|script|title|noscript|iframe|xmp|plaintext|noembed|noframes|select|table|thead|tbody|tfoot|tr|colgroup)$/i,s=/^(animate|set|animatetransform|animatemotion)$/i;function r(h){var p=String(h).replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\ufeff]+/g,"").toLowerCase();return/^(javascript|vbscript|livescript|mocha):/.test(p)||/^data:(?!image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,])/.test(p)}function o(h){var p=h.localName;if(t.test(p))return h.remove(),!1;if(s.test(p)){var f=h.getAttribute("attributeName");if(f&&/^(on|(xlink:)?href|formaction|srcdoc)/i.test(f))return h.remove(),!1}for(var y=h.attributes,m=y.length-1;m>=0;m--){var v=y[m],b=v.name.toLowerCase();if(b.indexOf("on")===0||b==="srcdoc"){h.removeAttribute(v.name);continue}if(e.test(b)&&r(v.value)){h.removeAttribute(v.name);continue}b==="style"&&/expression\s*\(|javascript:|behavior\s*:|-moz-binding/i.test(v.value)&&h.removeAttribute(v.name)}if(p==="use"){var M=h.getAttribute("href")||h.getAttribute("xlink:href");M&&M.charAt(0)!=="#"&&(h.removeAttribute("href"),h.removeAttribute("xlink:href"))}return!0}function a(h){for(var p=document.createTreeWalker(h,NodeFilter.SHOW_ELEMENT),f,y=[];f=p.nextNode();)y.push(f);for(var m=0;m<y.length;m++){var v=y[m];h.contains(v)&&o(v)&&v.localName==="template"&&v.content&&a(v.content)}}var l=Element.prototype,c=Object.getOwnPropertyDescriptor(l,"innerHTML");if(!(!c||!c.set)){var d=c.set;Object.defineProperty(l,"innerHTML",{configurable:!0,enumerable:c.enumerable,get:c.get,set:function(h){var p=h===null?"":String(h);if(p.indexOf("<")<0){d.call(this,p);return}if(this.namespaceURI!==n||i.test(this.localName)){d.call(this,p),a(this.localName==="template"&&this.content?this.content:this);return}try{var f=document.createElement("template");for(d.call(f,p),a(f.content);this.firstChild;)this.removeChild(this.firstChild);this.appendChild(f.content)}catch{d.call(this,p),a(this)}}});var u=l.insertAdjacentHTML;l.insertAdjacentHTML=function(h,p){if(p=String(p),p.indexOf("<")<0)return u.call(this,h,p);var f=document.createElement("template");d.call(f,p),a(f.content);var y=f.content,m=String(h).toLowerCase();if(m==="beforebegin")this.parentNode&&this.parentNode.insertBefore(y,this);else if(m==="afterbegin")this.insertBefore(y,this.firstChild);else if(m==="beforeend")this.appendChild(y);else if(m==="afterend")this.parentNode&&this.parentNode.insertBefore(y,this.nextSibling);else throw new DOMException("The value provided ("+h+") is not one of beforebegin, afterbegin, beforeend, afterend.","SyntaxError")},Object.defineProperty(window,"__omniGuard",{value:!0})}})();Wt();jt();Wt();var ru={phone:'<path d="M6.6 3.5h3l1.4 4-2 1.4a11 11 0 005.1 5.1l1.4-2 4 1.4v3a2 2 0 01-2.2 2A15.5 15.5 0 014.6 5.7 2 2 0 016.6 3.5z"/>',msg:'<path d="M4 5.5h16a1.5 1.5 0 011.5 1.5v9A1.5 1.5 0 0120 17.5h-8l-5 3.5v-3.5H4A1.5 1.5 0 012.5 16V7A1.5 1.5 0 014 5.5z"/><path d="M7.5 10h9M7.5 13.5h5"/>',camera:'<path d="M4 8h3l1.5-2.5h7L17 8h3a1.5 1.5 0 011.5 1.5V18A1.5 1.5 0 0120 19.5H4A1.5 1.5 0 012.5 18V9.5A1.5 1.5 0 014 8z"/><circle cx="12" cy="13.5" r="3.8"/>',web:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',home:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 8l4 2.3v4.4L12 17l-4-2.3v-4.4z"/>',browser:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',files:'<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V17a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',world:'<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-24 12 12)"/>',identity:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.2c.7-1.6 2-2.3 3.2-2.3s2.5.7 3.2 2.3M14.5 10h4M14.5 13.5h3"/>',creator:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9"/>',market:'<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 016 0V8"/>',store:'<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 13.5v7M13.5 17h7"/>',settings:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>',calc:'<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>',notes:'<path d="M6 3h9l4 4v12a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M8 11h8M8 15h6"/>',drawer:'<circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="8.2" stroke-opacity=".35" stroke-dasharray="1.4 3"/><g class="orbit"><circle cx="12" cy="3.8" r="2.2" fill="currentColor" stroke="none"/></g>',tv:'<rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M8 21h8M12 17v4M10.5 9.5l4 2-4 2z"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',timer:'<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5M12 3v3"/>',convert:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',todo:'<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 9l1.6 1.6L12.5 7.5M8 15l1.6 1.6 2.9-3.1M15 9h2M15 15h2"/>'},ou={phone:["#34d399","#0b7a55"],msg:["#a7f3d0","#10b981"],camera:["#3d5f52","#14322a"],web:["#f5c542","#b8860b"],home:["#34d399","#0e9f6e"],browser:["#2dd4bf","#0f8f6e"],files:["#f5c542","#c98a10"],search:["#6ee7b7","#10b981"],world:["#34d399","#0a7a5a"],identity:["#fbd96b","#d69e1a"],creator:["#f5c542","#b9770e"],market:["#4ade80","#15803d"],store:["#a3e635","#3f9b2a"],settings:["#7fb8a2","#3e6b5a"],about:["#5eead4","#0d9488"],calc:["#fcd34d","#d97706"],drawer:["#3d5f52","#14322a"],notes:["#fde68a","#e0a82e"],clock:["#6ee7b7","#059669"],timer:["#fbbf24","#b45309"],convert:["#2dd4bf","#0f766e"],todo:["#86efac","#16a34a"],tv:["#e8c15a","#9a6b0a"]};function Jp(n){return`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ru[n]||ru.home}</svg>`}function Gt(n,t=""){let e=ou[n]||ou.home;return`<span class="itile ${t}" style="--g1:${e[0]};--g2:${e[1]}">${Jp(n)}</span>`}jt();function au(){try{if(new URL(location.href).searchParams.get("tv")==="1")return!0;let t=window.OmniNative;if(t&&typeof t.isTv=="function"&&t.isTv())return!0;let e=navigator.userAgent||"";if(/Android TV|SMART-?TV|SmartTV|Tizen|Web0S|WebOS|AFTM|BRAVIA|GoogleTV|HbbTV|CrKey|MiTV|\bTV\b/i.test(e))return!0;let i=s=>window.matchMedia&&window.matchMedia(s).matches;if(innerWidth>=1200&&innerWidth/innerHeight>1.6&&i("(hover: none)")&&!navigator.maxTouchPoints)return!0}catch{}return!1}function Ka(){let n=r=>{let o=document.getElementById(r);return o&&!o.hidden&&o.offsetParent!==null?o:null},t=document.getElementById("shade");if(t&&t.classList.contains("open"))return t;let e=n("lang-modal");if(e)return e;let i=n("start-menu");if(i)return i;let s=[...document.querySelectorAll(".window")].filter(r=>!r.classList.contains("min")).pop();return s||document.querySelector(".home")||document.getElementById("screen")}function Za(n){return[...n.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(t=>!t.disabled&&t.offsetParent!==null&&t.getClientRects().length)}function jp(n){let t=Ka();if(!t)return!1;let e=Za(t);if(!e.length)return!1;let i=document.activeElement;if(!i||!t.contains(i)||i===document.body)return e[0].focus(),!0;let s=i.getBoundingClientRect(),r=s.left+s.width/2,o=s.top+s.height/2,a=null,l=1/0;for(let c of e){if(c===i)continue;let d=c.getBoundingClientRect(),u=d.left+d.width/2,h=d.top+d.height/2,p=u-r,f=h-o,y,m;if(n==="right"?(y=p,m=Math.abs(f)):n==="left"?(y=-p,m=Math.abs(f)):n==="down"?(y=f,m=Math.abs(p)):(y=-f,m=Math.abs(p)),y<=4)continue;let v=y+m*2.2;v<l&&(l=v,a=c)}return a?(a.focus(),a.scrollIntoView({block:"nearest",inline:"nearest",behavior:"smooth"}),!0):!1}function lu(){document.addEventListener("keydown",n=>{if(!document.body.classList.contains("tv"))return;let t=(n.target.tagName||"").toLowerCase(),e={ArrowRight:"right",ArrowLeft:"left",ArrowDown:"down",ArrowUp:"up"};if(e[n.key]){if((t==="input"||t==="textarea")&&(n.key==="ArrowLeft"||n.key==="ArrowRight")||t==="select"||t==="input"&&n.target.type==="range"&&(n.key==="ArrowLeft"||n.key==="ArrowRight"))return;n.preventDefault(),jp(e[n.key])}else(n.key==="Escape"||n.key==="BrowserBack"||n.key==="GoBack")&&(n.preventDefault(),Qp())}),document.addEventListener("omni:ui",()=>setTimeout(()=>{if(document.body.classList.contains("tv")){let n=Ka(),t=n&&Za(n)[0];t&&t.focus()}},300))}function us(){let n=Ka(),t=n&&Za(n)[0];t&&t.focus()}function Qp(){let n=document.getElementById("shade");if(n&&n.classList.contains("open"))return document.getElementById("sh-close").click();let t=document.querySelector(".tv-dialog");if(t)return t.remove(),us();let e=document.getElementById("lang-modal");if(e&&!e.hidden){e.hidden=!0;return}let i=document.getElementById("start-menu");if(i&&!i.hidden)return i.hidden=!0,us();ye().length&&(tr(),setTimeout(us,250))}var cu=(()=>{try{return new URL(location.href).searchParams.get("desktop")}catch{return null}})(),Ja=["orbit","lanes","deck","mosaic","carousel","panels","classic"].includes(cu)?cu:null;if(Ja)try{localStorage.setItem("omni.deskMode",JSON.stringify(Ja))}catch{}function du(){return D.get("deskMode","classic")}function uu(){if(Ja)return"desktop";let n=D.get("uiMode","auto");return n==="desktop"||n==="phone"||n==="tv"?n:au()?"tv":window.innerWidth>760&&window.innerHeight>=460?"desktop":"phone"}function er(){return uu()==="desktop"}function Vr(){let n=uu();document.body.dataset.ui=n,n==="desktop"&&du()!=="classic"?document.body.dataset.desk=du():delete document.body.dataset.desk,document.body.dataset.dock=D.get("dockPos","bottom"),document.body.classList.toggle("tv",n==="tv")}var De=new Map,pu=10,hu=0,ti=[],Qa=()=>{for(let n=ti.length-1;n>=0;n--){let t=De.get(ti[n]);if(t&&!t.el.classList.contains("min"))return t}return null};function mu(){let n=Qa();for(let t of De.values())t.el.classList.toggle("under",!!n&&t!==n)}var nr=()=>{let n=window.__omniDesk;return n&&n.active()?n:null};function tm(){return document.getElementById("taskbar")}function tl(){let n=tm(),t=[...De.values()];if(n.hidden=t.length===0&&!er(),n.innerHTML="",er()){let i=document.createElement("button");i.className="start-btn",i.id="start-btn",i.innerHTML=Gt("home","mini")+"<span>"+g("Start")+"</span>",i.onclick=()=>em(),n.appendChild(i)}for(let i of t){let s=document.createElement("button");s.className="task-item"+(i.el.classList.contains("min")?" min":""),s.innerHTML=`${Gt(i.appId,"mini")}<span>${g(i.titleKey)}</span>`,s.onclick=()=>{i.el.classList.contains("min")?(i.el.classList.remove("min"),Ti(i)):i.el.classList.contains("focus")?(i.el.classList.add("min"),tl()):Ti(i)},n.appendChild(s)}let e=nr();e&&e.sync()}function Ti(n){n.el.style.zIndex=++pu;let t=ti.indexOf(n.id);t>=0&&ti.splice(t,1),ti.push(n.id);for(let e of De.values())e.el.classList.remove("focus");n.el.classList.add("focus"),mu(),tl()}function gu(){let n=Qa();if(n){for(let t of De.values())t.el.classList.remove("focus");n.el.classList.add("focus")}mu(),tl()}function ye(){return[...De.values()]}function $e(n){let t=De.get(n);t&&(t.el.classList.remove("min"),Ti(t))}function vu(){let n=[...De.values()];if(n.length<2)return;let t=n.findIndex(e=>e.el.classList.contains("focus"));$e(n[(t+1)%n.length].id)}function tr(){let n=Qa();n&&ei(n.id)}function em(){document.dispatchEvent(new CustomEvent("omni:start"))}function vn(){for(let n of[...De.values()])ei(n.id)}function ei(n){let t=De.get(n);if(!t)return;t.el.remove(),De.delete(n);let e=ti.indexOf(n);e>=0&&ti.splice(e,1),gu()}function fu(n,t,e,i,s){let r=t&&t.getBoundingClientRect&&t.getBoundingClientRect()||{left:0,top:0,width:window.innerWidth,height:window.innerHeight},o=Math.min(r.width||window.innerWidth,window.innerWidth),a=Math.min(r.height||window.innerHeight,window.innerHeight),l=t&&t.id==="screen"?52:8,c=t&&t.id==="screen"?48:8,d=8,u=Math.max(240,o-d*2),h=Math.max(200,a-l-c),p=Math.min(e,u),f=Math.min(i,h);n.style.width=p+"px",n.style.height=f+"px",t&&t.id==="screen"&&(n.style.left=d+Math.min(s%5*36,u-p)+"px",n.style.top=l+Math.min(s%4*30,h-f)+"px")}function ja(){for(let n of De.values()){let t=n.el;if(t.classList.contains("sheet")||t.classList.contains("max"))continue;let i=t.parentElement.getBoundingClientRect(),s=Math.min(i.width,window.innerWidth),r=Math.min(i.height,window.innerHeight),o=Math.min(t.offsetWidth,Math.max(240,s-16)),a=Math.min(t.offsetHeight,Math.max(200,r-60));t.style.width=o+"px",t.style.height=a+"px";let l=parseFloat(t.style.left),c=parseFloat(t.style.top);isNaN(l)||(t.style.left=Math.max(0,Math.min(l,s-o-8))+"px"),isNaN(c)||(t.style.top=Math.max(0,Math.min(c,r-a-48))+"px")}}window.addEventListener("resize",()=>{clearTimeout(ja._t),ja._t=setTimeout(ja,120)});function Ot(n,t={}){let{APPS:e}=window.__omni,i=e[n];if(!i)return;try{let p=JSON.parse(localStorage.getItem("omni.recentApps")||"[]").filter(f=>f.id!=="app:"+n);p.unshift({id:"app:"+n,kind:"app",ref:n,t:Date.now()}),localStorage.setItem("omni.recentApps",JSON.stringify(p.slice(0,8)))}catch{}for(let p of De.values())if(p.appId===n&&!t.multi){p.el.classList.remove("min"),t.params&&p.refresh&&p.refresh(t.params),Ti(p);return}let s="win"+ ++hu,r=document.createElement("div");r.className="window focus",r.style.zIndex=++pu;let o=er(),a=o?nr():null;a?fu(r,a.host(),760,520,0):o?fu(r,document.getElementById("screen"),880,600,hu):r.classList.add("sheet"),r.innerHTML=`
    <div class="titlebar">
      <span class="w-icon">${Gt(n,"mini")}</span>
      <span class="w-title">${g(i.nameKey)}</span>
      <span class="w-badge">${g("LOCAL")}</span>
      <span class="w-actions">
        <button class="w-min" title="${g("Minimize")}">\u2013</button>
        <button class="w-max" title="${g("Maximize")}">\u25A2</button>
        <button class="w-close" title="${g("Close")}">\u2715</button>
      </span>
    </div>
    <div class="w-body"></div>
    <div class="w-resize"></div>`,(a?a.host():document.getElementById("screen")).appendChild(r);let l=r.querySelector(".w-body"),c={id:s,appId:n,el:r,icon:i.icon,titleKey:i.nameKey,refresh:null};c.refresh=i.render(l,t.params||{},{close:()=>ei(s),openApp:Ot,setBadge:p=>{r.querySelector(".w-badge").textContent=p}}),De.set(s,c),ti.push(s),a&&(a.onOpen(c),Ti(c)),r.querySelector(".w-close").onclick=()=>ei(s),r.querySelector(".w-min").onclick=()=>{r.classList.add("min"),r.classList.remove("focus"),gu()};let d=()=>{let p=nr();p&&p.onMax?p.onMax(c):r.classList.toggle("max")};r.querySelector(".titlebar").ondblclick=p=>{!p.target.closest("button")&&er()&&d()},r.querySelector(".w-max").onclick=d,r.addEventListener("pointerdown",()=>Ti(De.get(s)||c),!0),r.querySelector(".titlebar").addEventListener("pointerdown",p=>{if(r.classList.contains("sheet")||r.classList.contains("max")||p.target.closest("button"))return;let f=nr();if(f&&f.noDrag)return;let y=f&&f.scale&&f.scale()||1,m=p.clientX,v=p.clientY,b=r.offsetLeft,M=r.offsetTop,S=E=>{r.style.left=(f&&f.scale?b+(E.clientX-m)/y:Math.max(0,b+E.clientX-m))+"px",r.style.top=(f&&f.scale?M+(E.clientY-v)/y:Math.max(44,M+E.clientY-v))+"px",f&&f.onMoved&&f.onMoved()},C=()=>{window.removeEventListener("pointermove",S),window.removeEventListener("pointerup",C)};window.addEventListener("pointermove",S),window.addEventListener("pointerup",C)}),r.querySelector(".w-resize").addEventListener("pointerdown",p=>{p.preventDefault();let f=nr();if(f&&f.noDrag)return;let y=f&&f.scale&&f.scale()||1,m=r.offsetWidth,v=r.offsetHeight,b=p.clientX,M=p.clientY,S=E=>{r.style.width=Math.max(320,m+(E.clientX-b)/y)+"px",r.style.height=Math.max(220,v+(E.clientY-M)/y)+"px",f&&f.onMoved&&f.onMoved()},C=()=>{window.removeEventListener("pointermove",S),window.removeEventListener("pointerup",C)};window.addEventListener("pointermove",S),window.addEventListener("pointerup",C)}),Ti(c)}Wt();jt();Wt();jt();var nm="Google|google.com;YouTube|youtube.com;Facebook|facebook.com;Instagram|instagram.com;WhatsApp Web|web.whatsapp.com;X Twitter|x.com;TikTok|tiktok.com;Wikipedia|wikipedia.org;Reddit|reddit.com;Amazon|amazon.com;Netflix|netflix.com;LinkedIn|linkedin.com;GitHub|github.com;Gmail|mail.google.com;Google Maps|maps.google.com;Google Drive|drive.google.com;Google Translate|translate.google.com;Bing|bing.com;DuckDuckGo|duckduckgo.com;Yahoo|yahoo.com;Twitch|twitch.tv;Discord|discord.com;Telegram|web.telegram.org;Snapchat|snapchat.com;Pinterest|pinterest.com;Spotify|spotify.com;SoundCloud|soundcloud.com;Apple|apple.com;Microsoft|microsoft.com;Outlook|outlook.com;Office|office.com;Zoom|zoom.us;Dropbox|dropbox.com;Notion|notion.so;Stack Overflow|stackoverflow.com;MDN Web Docs|developer.mozilla.org;npm|npmjs.com;Cloudflare|cloudflare.com;ChatGPT|chatgpt.com;Claude|claude.ai;Gemini|gemini.google.com;Perplexity|perplexity.ai;Hugging Face|huggingface.co;Medium|medium.com;Quora|quora.com;Wikipedia Arabic|ar.wikipedia.org;Aljazeera|aljazeera.com;Al Jazeera Arabic|aljazeera.net;BBC|bbc.com;CNN|cnn.com;Reuters|reuters.com;The Guardian|theguardian.com;New York Times|nytimes.com;Youm7|youm7.com;Masrawy|masrawy.com;Al Ahram|ahram.org.eg;Filgoal|filgoal.com;Kooora|kooora.com;Yallakora|yallakora.com;Shahid|shahid.mbc.net;Watch It|watchit.com;Anghami|anghami.com;Noon|noon.com;Jumia|jumia.com.eg;OLX Egypt|olx.com.eg;Souq|souq.com;AliExpress|aliexpress.com;eBay|ebay.com;Etsy|etsy.com;Shopify|shopify.com;PayPal|paypal.com;Booking|booking.com;Airbnb|airbnb.com;Uber|uber.com;Google Scholar|scholar.google.com;Khan Academy|khanacademy.org;Coursera|coursera.org;Udemy|udemy.com;edX|edx.org;Duolingo|duolingo.com;Canva|canva.com;Figma|figma.com;Pexels|pexels.com;Unsplash|unsplash.com;Archive|archive.org;Weather|weather.com;Open Meteo|open-meteo.com;Google News|news.google.com;Steam|store.steampowered.com;Epic Games|epicgames.com;Roblox|roblox.com;Minecraft|minecraft.net;IMDb|imdb.com;Goodreads|goodreads.com;Aladhan|aladhan.com;Islamweb|islamweb.net;Quran|quran.com;Sunnah|sunnah.com;Wolfram Alpha|wolframalpha.com;Desmos|desmos.com;GeoGebra|geogebra.org;Replit|replit.com;CodePen|codepen.io;Vercel|vercel.com;Pages Cloudflare|pages.dev;Python|python.org;Node.js|nodejs.org;Android|android.com;Chrome Web Store|chromewebstore.google.com;Mozilla|mozilla.org",im=nm.split(";").map(n=>{let[t,e]=n.split("|");return{name:t,host:e,url:"https://"+e}});function xu(n){if(!/^https?:\/\//.test(n))return;let t=(D.get("webHist",[])||[]).filter(e=>e.url!==n);t.unshift({url:n,t:Date.now()}),D.set("webHist",t.slice(0,40))}var yu=n=>{try{return new URL(n).host.replace(/^www\./,"")}catch{return n}};function _u(n,t=7){if(n=(n||"").trim().toLowerCase(),!n||n.startsWith("omni:"))return[];let e=[],i=new Set,s=l=>{i.has(l.address)||(i.add(l.address),e.push(l))};/^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(n)&&s({type:"site",title:n.replace(/^https?:\/\//,""),icon:"\u{1F310}",address:/^https?:/.test(n)?n:"https://"+n,sub:n});let o=(l,c)=>{let d=l.toLowerCase(),u=c.toLowerCase();return d.startsWith(n)||u.startsWith(n)||u.replace(/^www\./,"").startsWith(n)?0:d.split(" ").some(h=>h.startsWith(n))?1:n.length>=2&&(d.includes(n)||u.includes(n))?2:9};return[...(D.get("webHist",[])||[]).map(l=>({name:yu(l.url),host:yu(l.url),url:l.url,hist:!0})),...im].map(l=>({s:l,k:o(l.name,l.host)})).filter(l=>l.k<9).sort((l,c)=>l.k-c.k).forEach(({s:l})=>s({type:"site",title:l.name===l.host?l.host:l.name+"  \xB7  "+l.host,icon:l.hist?"\u{1F558}":"\u{1F310}",address:l.url})),e.slice(0,t)}function wu(n){return n=(n||"").trim(),!n||n.startsWith("omni:")?null:{type:"web",title:g("Search the web for")+" "+n,icon:"\u{1F50E}",address:"https://duckduckgo.com/?q="+encodeURIComponent(n)}}jt();Wt();jt();hs();var sm="https://omniverse-api.aethongroup.workers.dev",rm={"&":"\uFF06","<":"\u2039",">":"\u203A",'"':"\u201D","'":"\u2019","`":"\u02CB"};function el(n){if(typeof n=="string")return n.replace(/[&<>"'`]/g,t=>rm[t]);if(Array.isArray(n))return n.map(el);if(n&&typeof n=="object"){let t={};for(let e in n)t[e]=e==="key"?n[e]:el(n[e]);return t}return n}function sn(n){return String(n??"").replace(/[&<>"'`]/g,t=>"&#"+t.charCodeAt(0)+";")}async function Ri(n,t={}){try{let i=await(await fetch(sm+n,{method:t.method||"GET",headers:t.body?{"Content-Type":"application/json"}:void 0,body:t.body?JSON.stringify(t.body).replace(/cortex:\/\//g,"omni://"):void 0})).json();return el(JSON.parse(JSON.stringify(i).replace(/omni:\/\//g,"cortex://")))}catch{return{ok:!1,error:"offline"}}}function Ve(){return D.get("netkey",null)}async function nl(n,t){let e=await Ri("/identity/register",{method:"POST",body:{name:n,handle:t}});return e.ok&&e.key?(D.set("netkey",{handle:e.identity.handle,key:e.key}),ni({app:"Network",icon:"\u{1FAAA}",titleKey:"Identity registered",bodyKey:"Your handle now resolves on the Network."})):e.error==="handle_taken"&&ni({app:"Network",icon:"\u{1FAAA}",titleKey:"Handle already taken",bodyKey:"This handle is registered on the network; your identity stays local."}),e}var Gr=new Map;async function yn(n){let t=Ve();if(!t)return{ok:!1,error:"no_network_identity"};let e=n.address||"";if(Gr.has(e))return Gr.get(e);let i=e.split("/").pop(),s=(async()=>{let r=await Ri("/worlds/publish",{method:"POST",body:{handle:t.handle,key:t.key,world:{name:n.name,slug:i,kind:n.kind||"community",desc:n.desc||""}}});return r.ok?ni({app:"Network",icon:"\u{1F30D}",titleKey:"Space published",bodyKey:"Your space is listed in the shared Network directory."}):ni({app:"Network",icon:"\u{1F30D}",titleKey:"Publish pending",bodyKey:"Saved on this device; the network was unreachable. It will retry on the next edit."}),r})();return Gr.set(e,s),s.finally(()=>setTimeout(()=>Gr.delete(e),3e3)),s}async function rr(n){let t=Ve();if(!t)return{ok:!1,error:"no_network_identity"};let e=await Ri("/worlds/delete",{method:"POST",body:{handle:t.handle,key:t.key,address:n}});return e.ok&&ni({app:"Network",icon:"\u{1F5D1}",titleKey:"Space removed",bodyKey:"Your space was removed from the shared directory."}),e}async function fs(){let n=await Ri("/worlds");return n.ok?n.worlds:null}async function Au(n,t){let e=await Ri(`/worlds/${n}/${t}`);return e.ok?e.world:null}async function Tu(n){let t=await Ri(`/identity/${n}`);return t.ok?t:null}async function Cu(n){let t=await Ri("/worlds/visit",{method:"POST",body:{address:n}});return t.ok?t.visits:null}var om=[{id:"plaza",name:"Genesis Plaza",kind:"community",address:"cortex://world/aethon/genesis-plaza",descKey:"The first public square of CORTEX. A starting point for explorers.",demo:!0},{id:"campus",name:"AETHON Campus",kind:"education",address:"cortex://world/aethon/campus",descKey:"Education world demo: lecture halls and labs will live here.",demo:!0},{id:"souk",name:"Digital Souk",kind:"commerce",address:"cortex://world/aethon/digital-souk",descKey:"Commerce world demo: storefronts and market stalls. Trading is not enabled.",demo:!0}];function ii(){return[...om,...D.get("worlds",[])]}function am(n){return(n||"world").toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/gi,"-").replace(/^-+|-+$/g,"").slice(0,40)||"world"}function qr({name:n,template:t,desc:e}){let i=D.get("identity",null),s=i?i.handle:"guest",r=D.get("worlds",[]),o={id:"w"+Date.now().toString(36),name:n,template:t,kind:t,desc:e||"",address:`cortex://world/${s}/${am(n)}`,created:Date.now(),local:!0,layout:[]};return r.push(o),D.set("worlds",r),i&&yn(o),o}function Ru(n){let t=D.get("worlds",[]).find(e=>e.id===n);D.set("worlds",D.get("worlds",[]).filter(e=>e.id!==n)),D.set("recentWorlds",D.get("recentWorlds",[]).filter(e=>e!==n)),t&&rr(t.address)}function il(n){return ii().find(t=>t.id===n)||null}function sl(n,t){let e=D.get("worlds",[]),i=e.findIndex(s=>s.id===n);return i===-1?null:(e[i]={...e[i],...t},D.set("worlds",e),D.get("identity",null)&&yn(e[i]),e[i])}function Lu(){let n=D.get("recentWorlds",[]),t=ii();return n.map(e=>t.find(i=>i.id===e)).filter(Boolean).slice(0,6)}function Xr(n){let t=D.get("recentWorlds",[]).filter(i=>i!==n);t.unshift(n),D.set("recentWorlds",t.slice(0,10));let e=il(n);if(e){let i=D.get("visits",{});i[e.address]=(i[e.address]||0)+1,D.set("visits",i)}}function Pu(n){return(D.get("visits",{})||{})[n]||0}function or(n){if(n&&(n=n.replace(/^omni:\/\//,"cortex://")),!n||!n.startsWith("cortex://"))return null;let e=n.slice(9).split("/").filter(Boolean);if(!e.length||e[0]==="home"||e[0]==="start")return{type:"home"};if(e[0]==="app"&&e[1])return{type:"app",app:e[1]};if(e[0]==="world"){let i=ii().find(s=>s.address===n);return i?{type:"world",world:i}:{type:"missing",address:n}}if(e[0]==="user"){let i=D.get("identity",null);return i&&e[1]===i.handle?{type:"user",user:i}:{type:"user-missing",address:n}}return{type:"missing",address:n}}function rn(n){if(n=(n||"").trim().toLowerCase(),!n)return[];let t=[],{APPS:e}=window.__omni||{};if(e)for(let[r,o]of Object.entries(e)){let a=g(o.nameKey);(a.toLowerCase().includes(n)||o.nameKey.toLowerCase().includes(n))&&t.push({type:"app",id:r,title:a,icon:o.icon,address:`cortex://app/${r}`})}for(let r of ii())(r.name.toLowerCase().includes(n)||r.address.includes(n))&&t.push({type:"world",id:r.id,title:r.name,icon:"\u{1F30D}",address:r.address});for(let r of D.get("files",[])||[])(r.name.toLowerCase().includes(n)||(r.content||"").toLowerCase().includes(n))&&t.push({type:"file",id:r.id,title:r.name,icon:r.folder?"\u{1F4C1}":"\u{1F4C4}",address:"cortex://app/files"});if("cortex://".startsWith(n)||n.startsWith("omni:")){let r=or(n.startsWith("cortex://")?n:null);r&&r.type!=="missing"&&t.unshift({type:"address",title:n,icon:"\u{1F517}",address:n})}let i=_u(n,6),s=wu(n);return[...t.filter(r=>r.type==="address"),...t.filter(r=>r.type!=="address").slice(0,10),...i,...s?[s]:[]].slice(0,22)}Wt();jt();var si=[],Iu=!1;function Re(){let n=window.OmniNative;return!!(n&&typeof n.listApps=="function")}function Du(n){return n?/^(data:|https?:|blob:)/.test(n)?n:"data:image/png;base64,"+n:""}async function Nu(){if(!Re())return si=[],Iu=!0,si;try{let n=window.OmniNative.listApps();n&&typeof n.then=="function"&&(n=await n),typeof n=="string"&&(n=JSON.parse(n)),si=(Array.isArray(n)?n:[]).map(t=>({pkg:String(t&&(t.package||t.pkg)||""),label:String(t&&t.label||t&&(t.package||t.pkg)||""),icon:Du(t&&t.icon),system:!!(t&&t.system)})).filter(t=>t.pkg&&t.pkg!=="com.aethon.omniverse").sort((t,e)=>t.label.localeCompare(e.label))}catch{si=[]}return Iu=!0,si}function On(){return si}function on(n){try{let t=JSON.parse(localStorage.getItem("omni.recentApps")||"[]").filter(e=>e.id!=="pkg:"+n);t.unshift({id:"pkg:"+n,kind:"pkg",ref:n,t:Date.now()}),localStorage.setItem("omni.recentApps",JSON.stringify(t.slice(0,8)))}catch{}try{window.OmniNative.launch(n)}catch{}}var Kr=new Map;function lm(n){if(Kr.has(n))return Kr.get(n);let t="";try{t=Du(window.OmniNative.getIcon(n,128))}catch{}return Kr.set(n,t),t}function cm(n){try{window.OmniNative.uninstall(n)}catch{}}function lr(){try{return window.OmniNative.openHomeSettings()}catch{return!1}}function Zr(){try{return!!window.OmniNative.isLauncher()}catch{return!1}}function ku(n){try{window.OmniNative.appInfo(n)}catch{}}function Jr(n){let t=n.trim().toLowerCase();return t?si.filter(e=>e.label.toLowerCase().includes(t)||e.pkg.toLowerCase().includes(t)).slice(0,12):[]}function ar(){try{let n=JSON.parse(localStorage.getItem("omni:pinned")||"[]");return Array.isArray(n)?n:[]}catch{return[]}}function dm(n){try{localStorage.setItem("omni:pinned",JSON.stringify(n))}catch{}document.dispatchEvent(new CustomEvent("omni:pins"))}function Li(n){let t=`<span class="nt-fallback">${n.label.slice(0,1).toUpperCase().replace(/[<>&"]/g,"")}</span>`;return`<button class="app-icon native" data-pkg="${n.pkg}"><span class="itile nt">${t}</span><span class="ai-name"></span></button>`}var Yr=null;function um(n,t){let e=n.querySelector(".itile"),i=()=>{let s=t.icon||lm(t.pkg);s&&(e.innerHTML=`<img src="${s}" alt="" decoding="async">`)};if(t.icon||Kr.has(t.pkg)||!("IntersectionObserver"in window))return i();Yr||(Yr=new IntersectionObserver(s=>s.forEach(r=>{r.isIntersecting&&(Yr.unobserve(r.target),r.target.__apply&&r.target.__apply())}),{rootMargin:"200px"})),n.__apply=i,Yr.observe(n)}function ps(n,t,e){let i=e&&e.custom;n.querySelectorAll(".app-icon.native").forEach(s=>{let r=si.find(d=>d.pkg===s.dataset.pkg);if(!r||(s.querySelector(".ai-name").textContent=r.label,um(s,r),i&&s.closest(i)))return;let o=null,a=!1,l=()=>{a=!1,o=setTimeout(()=>{a=!0,rl(r,s)},550)},c=()=>clearTimeout(o);s.addEventListener("pointerdown",l),s.addEventListener("pointerup",c),s.addEventListener("pointerleave",c),s.addEventListener("pointercancel",c),s.addEventListener("contextmenu",d=>{d.preventDefault()}),s.addEventListener("click",()=>{a||on(r.pkg)})})}function rl(n,t){let{t:e}=window.__omni,{openIconMenu:i,openAppInfo:s,buildLabel:r}=window.__omni.iconMenu,o=ar().includes(n.pkg),a=n.label||n.pkg,l=`<span class="nt-fallback">${String(a).slice(0,1).toUpperCase().replace(/[<>&"]/g,"")}</span>`;i(t,[{a:"open",icon:"open",label:e("Open"),run:()=>on(n.pkg)},{a:"info",icon:"info",label:e("App info"),run:()=>s({name:a,iconHtml:l,kind:e("Phone app"),desc:"",rows:[[e("Package"),n.pkg],[e("Version"),r()]],actions:[{a:"open",label:e("Open"),kind:"cta",run:()=>on(n.pkg)},{a:"sysinfo",label:e("System app info"),run:()=>ku(n.pkg)}]})},{sep:!0},{a:"pin",icon:o?"hide":"show",label:e(o?"Remove from home":"Add to home"),run:()=>dm(o?ar().filter(c=>c!==n.pkg):[...ar(),n.pkg])},{sep:!0},{a:"sysinfo",icon:"info",label:e("System app info"),run:()=>ku(n.pkg)},{a:"un",icon:"trash",danger:!0,label:e("Uninstall"),run:()=>cm(n.pkg)}])}function cr(){let n=window.OmniNative;return!!(n&&typeof n.listDir=="function")}function jr(){try{return!!window.OmniNative.hasAllFilesAccess()}catch{return!1}}function dr(){try{return window.OmniNative.requestAllFilesAccess()}catch{return!1}}function Uu(){try{return window.OmniNative.storageRoot()||"/storage/emulated/0"}catch{return"/storage/emulated/0"}}function Ou(n){try{let t=window.OmniNative.listDir(n||"");if(!t)return null;let e=typeof t=="string"?JSON.parse(t):t;return Array.isArray(e)?e:null}catch{return null}}jt();jt();var hm="omni-walls",ol="photos",ri=new Map,Qr=null,fm=()=>new Promise((n,t)=>{if(Qr)return n(Qr);let e=indexedDB.open(hm,1);e.onupgradeneeded=()=>e.result.createObjectStore(ol,{keyPath:"id"}),e.onsuccess=()=>{Qr=e.result,n(Qr)},e.onerror=()=>t(e.error)}),to=async(n,t)=>{let e=await fm();return new Promise((i,s)=>{let r=e.transaction(ol,n),o=t(r.objectStore(ol));r.oncomplete=()=>i(o&&o.result),r.onerror=()=>s(r.error)})},Fu=n=>{ri.set(n.id,{...n,url:URL.createObjectURL(n.blob)})},Bu=n=>({id:n.id,blob:n.blob,fit:n.fit,zoom:n.zoom,x:n.x,y:n.y,w:n.w,h:n.h}),pm=async n=>(await fetch(n)).blob();async function zu(){try{(await to("readonly",e=>e.getAll())||[]).forEach(Fu);let t=D.get("myWalls",null);if(t&&t.length){let e={};for(let s=0;s<t.length;s++){let r=await pm(t[s]),o=await $u(r);e["my:"+s]="my:"+o.id}D.set("myWalls",[]);let i=D.get("wallpaper","");e[i]&&D.set("wallpaper",e[i])}}catch{}}var Pi=()=>[...ri.values()].sort((n,t)=>n.id-t.id),ur=n=>ri.get(+n);async function Hu(n,t=1600){let e=await(window.createImageBitmap?createImageBitmap(n).catch(()=>null):null),i,s,r;e?(i=e.width,s=e.height,r=e):(r=await new Promise((c,d)=>{let u=new Image,h=URL.createObjectURL(n);u.onload=()=>{URL.revokeObjectURL(h),c(u)},u.onerror=d,u.src=h}),i=r.naturalWidth,s=r.naturalHeight);let o=Math.min(1,t/Math.max(i,s)),a=document.createElement("canvas");return a.width=Math.max(1,Math.round(i*o)),a.height=Math.max(1,Math.round(s*o)),a.getContext("2d").drawImage(r,0,0,a.width,a.height),{blob:await new Promise(c=>a.toBlob(c,"image/jpeg",.85)),w:a.width,h:a.height}}async function $u(n,t){let e=t&&t.w,i=t&&t.h;if(!e){let o=await Hu(n);n=o.blob,e=o.w,i=o.h}let s=Pi().reduce((o,a)=>Math.max(o,a.id),0)+1,r={id:s,blob:n,fit:"cover",zoom:100,x:50,y:50,w:e,h:i};return await to("readwrite",o=>o.put(Bu(r))),Fu(r),ri.get(s)}async function Vu(n){let t=await Hu(n);return $u(t.blob,t)}async function al(n,t){let e=ri.get(+n);e&&(Object.assign(e,t),await to("readwrite",i=>i.put(Bu(e))))}async function ll(n){let t=ri.get(+n);if(!t)return;URL.revokeObjectURL(t.url),ri.delete(+n),await to("readwrite",s=>s.delete(+n));let e="my:"+n;D.get("wallpaper","")===e&&D.set("wallpaper","aurora");let i=D.get("pageWallMap",{})||{};Object.keys(i).forEach(s=>{i[s]===e&&delete i[s]}),D.set("pageWallMap",i)}async function Wu(){for(let n of Pi())await ll(n.id)}function eo(n,t,e){let i=ri.get(+n);if(!i)return"";t=t||window.innerWidth,e=e||window.innerHeight;let s=`${i.x}% ${i.y}%`;if(i.fit==="contain")return`url("${i.url}") ${s}/contain no-repeat, #05070f`;let r=Math.max(t/i.w,e/i.h)*(i.zoom/100);return`url("${i.url}") ${s}/${Math.round(i.w*r)}px ${Math.round(i.h*r)}px no-repeat, #05070f`}var xn=(n,t,e)=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${n} ${t}' preserveAspectRatio='xMidYMid slice'>${e}</svg>`)}") center/cover no-repeat`;function no(n){let t=n;return()=>(t=t*16807%2147483647)/2147483647}var oi=(n,t,e,i=0,s=1)=>`<linearGradient id='${n}' x1='0' y1='0' x2='${i}' y2='${s}'><stop offset='0' stop-color='${t}'/><stop offset='1' stop-color='${e}'/></linearGradient>`;function cl(n,t,e){let i=no(e),s=360,r=640,o=7,a=12,l=[];for(let d=0;d<=a;d++){l.push([]);for(let u=0;u<=o;u++)l[d].push([u*s/o+(u&&u<o?(i()-.5)*40:0),d*r/a+(d&&d<a?(i()-.5)*40:0)])}let c=`<defs>${oi("g",n,t,1,1)}</defs><rect width='${s}' height='${r}' fill='url(#g)'/>`;for(let d=0;d<a;d++)for(let u=0;u<o;u++){let h=l[d][u],p=l[d][u+1],f=l[d+1][u],y=l[d+1][u+1];c+=`<polygon points='${h} ${p} ${f}' fill='#fff' fill-opacity='${(i()*.14).toFixed(3)}'/><polygon points='${p} ${y} ${f}' fill='#000' fill-opacity='${(i()*.16).toFixed(3)}'/>`}return xn(s,r,c)}function Gu(n,t,e){let i=`<defs>${oi("g",n,t)}</defs><rect width='360' height='640' fill='url(#g)'/>`;for(let s=0;s<6;s++){let r=300+s*55;i+=`<path d='M0 ${r} C 90 ${r-50} 180 ${r+50} 270 ${r-10} S 340 ${r-30} 360 ${r} V640 H0Z' fill='${e}' fill-opacity='${(.12+s*.08).toFixed(2)}'/>`}return xn(360,640,i)}function dl(n,t,e,i){let s=`<defs>${oi("g",n,t)}</defs><rect width='360' height='640' fill='url(#g)'/><circle cx='250' cy='250' r='30' fill='${i}' fill-opacity='.75'/>`,r=[e[0],e[1],e[2]],o=no(7);return r.forEach((a,l)=>{let c=`M0 640 L0 ${380+l*70}`,d=0;for(;d<360;)d+=40+o()*40,c+=` L${d.toFixed(0)} ${(330+l*70+o()*90-40).toFixed(0)}`;c+=" L360 640Z",s+=`<path d='${c}' fill='${a}'/>`}),xn(360,640,s)}function qu(n,t,e,i){let s=no(11),r=`<defs>${oi("g",n,t)}</defs><rect width='360' height='640' fill='url(#g)'/>`;for(let a=0;a<40;a++)r+=`<circle cx='${s()*360}' cy='${s()*300}' r='${(s()*1.3).toFixed(1)}' fill='#fff' fill-opacity='${(.3+s()*.6).toFixed(2)}'/>`;let o=0;for(;o<360;){let a=22+s()*34,l=120+s()*260;r+=`<rect x='${o}' y='${640-l}' width='${a}' height='${l}' fill='${e}'/>`;for(let c=640-l+10;c<630;c+=14)for(let d=o+5;d<o+a-6;d+=9)s()>.55&&(r+=`<rect x='${d}' y='${c}' width='4' height='6' fill='${i}' fill-opacity='.85'/>`);o+=a+2}return xn(360,640,r)}function Xu(n,t,e){let i=`<defs>${oi("g",n,t,1,1)}</defs><rect width='360' height='640' fill='url(#g)'/>`,s=34,r=s*Math.sqrt(3);for(let o=-1;o<22;o++)for(let a=-1;a<9;a++){let l=a*s*1.5,d=o*r/2+(a%2?r/2:0)*0+(a%2?r/2:0);i+=`<polygon points='${[0,1,2,3,4,5].map(u=>(l+s*.92*Math.cos(u*Math.PI/3)).toFixed(1)+","+(d+o*r/2*0+s*.92*Math.sin(u*Math.PI/3)).toFixed(1)).join(" ")}' fill='none' stroke='${e}' stroke-opacity='.18'/>`}return xn(360,640,i)}function mm(){let n=`<defs>${oi("g","#0d5a2a","#063d1c")}<radialGradient id='f' cx='.5' cy='0' r='.9'><stop offset='0' stop-color='#fff' stop-opacity='.35'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;for(let t=0;t<12;t++)t%2&&(n+=`<rect y='${t*53.3}' width='360' height='53.3' fill='#fff' fill-opacity='.05'/>`);return n+="<g fill='none' stroke='#fff' stroke-opacity='.55' stroke-width='2'><rect x='24' y='40' width='312' height='560'/><path d='M24 320H336'/><circle cx='180' cy='320' r='54'/><rect x='95' y='40' width='170' height='70'/><rect x='95' y='530' width='170' height='70'/></g><rect width='360' height='640' fill='url(#f)'/>",xn(360,640,n)}function gm(){let n=`<defs>${oi("g","#12040a","#3a0a18")}<linearGradient id='b' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#ff2d55'/><stop offset='1' stop-color='#9b0f2b'/></linearGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;n+="<polygon points='0,120 360,0 360,140 0,260' fill='url(#b)' fill-opacity='.9'/><polygon points='0,300 360,180 360,230 0,350' fill='#fff' fill-opacity='.9'/><polygon points='0,380 360,260 360,420 0,540' fill='url(#b)' fill-opacity='.55'/>";for(let t=0;t<5;t++)n+=`<polygon points='${40+t*70},0 ${t*70},640 ${80+t*70},640' fill='#fff' fill-opacity='.03'/>`;return xn(360,640,n)}function Yu(n,t,e){let i=`<defs><radialGradient id='g' cx='.5' cy='.35' r='.9'><stop offset='0' stop-color='${n}'/><stop offset='1' stop-color='${t}'/></radialGradient></defs><rect width='360' height='640' fill='url(#g)'/>`;for(let s=0;s<18;s++){let r=s*Math.PI/9,o=r+.1;i+=`<polygon points='180,224 ${180+900*Math.cos(r)},${224+900*Math.sin(r)} ${180+900*Math.cos(o)},${224+900*Math.sin(o)}' fill='${e}' fill-opacity='.1'/>`}return xn(360,640,i)}function Ku(n,t){let e=no(5),i=`<defs><radialGradient id='n1' cx='.3' cy='.3' r='.6'><stop offset='0' stop-color='${n}' stop-opacity='.7'/><stop offset='1' stop-color='${n}' stop-opacity='0'/></radialGradient><radialGradient id='n2' cx='.75' cy='.7' r='.6'><stop offset='0' stop-color='${t}' stop-opacity='.6'/><stop offset='1' stop-color='${t}' stop-opacity='0'/></radialGradient></defs><rect width='360' height='640' fill='#05030f'/><rect width='360' height='640' fill='url(#n1)'/><rect width='360' height='640' fill='url(#n2)'/>`;for(let s=0;s<110;s++)i+=`<circle cx='${(e()*360).toFixed(0)}' cy='${(e()*640).toFixed(0)}' r='${(e()*1.4+.2).toFixed(1)}' fill='#fff' fill-opacity='${(.3+e()*.7).toFixed(2)}'/>`;return xn(360,640,i)}function vm(){let n=`<defs>${oi("g","#1a0638","#ff2e93")}</defs><rect width='360' height='640' fill='url(#g)'/><circle cx='180' cy='330' r='90' fill='#ffd25b' fill-opacity='.9'/><rect y='400' width='360' height='240' fill='#12031f'/>`;for(let t=0;t<14;t++)n+=`<path d='M${180+(t-7)*8} 400 L${180+(t-7)*90} 640' stroke='#ff5bd1' stroke-opacity='.7'/>`;for(let t=1;t<9;t++)n+=`<path d='M0 ${400+t*t*3.7} H360' stroke='#ff5bd1' stroke-opacity='.6'/>`;return xn(360,640,n)}var ms=(n,t,e,i)=>`radial-gradient(60% 45% at 15% 10%, ${n}, transparent 70%), radial-gradient(55% 40% at 90% 25%, ${t}, transparent 70%), radial-gradient(60% 45% at 20% 95%, ${e}, transparent 70%), radial-gradient(50% 40% at 95% 90%, ${i}, transparent 70%), #0a0a14`,Ii=[["mesh-sunrise","Sunrise mesh","Gradients",ms("#ff9a5b","#ff4f81","#6a3cff","#ffd25b")],["mesh-lagoon","Lagoon mesh","Gradients",ms("#00d4ff","#2a6bff","#00c9a7","#7a4bff")],["mesh-orchid","Orchid mesh","Gradients",ms("#c04bff","#ff6fa8","#3c3cff","#00d4ff")],["mesh-ember","Ember mesh","Gradients",ms("#ff3d00","#ffb300","#8e0e2c","#ff6f00")],["mesh-mint","Mint mesh","Gradients",ms("#2fe0b4","#9bff7a","#0b8fd6","#00b894")],["mesh-night","Night mesh","Gradients",ms("#1f2a7a","#5b2a86","#0b4d6b","#2a1a5e")],["poly-blue","Low poly blue","Geometric",cl("#0a3a8a","#14c8b4",3)],["poly-rose","Low poly rose","Geometric",cl("#8a0a4a","#ff7a45",9)],["poly-violet","Low poly violet","Geometric",cl("#2a0a6a","#c04bff",21)],["hex-cyan","Hex grid","Geometric",Xu("#04152e","#0a6cff","#7fdcff")],["hex-gold","Hex gold","Geometric",Xu("#1a1205","#8a5a00","#ffd25b")],["waves-blue","Waves","Geometric",Gu("#0a2a6a","#14c8b4","#fff")],["waves-sunset","Sunset waves","Geometric",Gu("#4a0a5a","#ff7a45","#fff")],["mount-dusk","Mountains dusk","Landscapes",dl("#2a1a5e","#ff7a8a",["#4a2a6a","#2a1a4a","#150a2a"],"#ffd9a0")],["mount-ice","Mountains ice","Landscapes",dl("#0a2a5a","#9fd8ff",["#5a86b8","#2e5a8a","#12304f"],"#fff")],["dunes","Desert","Landscapes",dl("#3a1a0a","#ffb347",["#c8742a","#8a4a1a","#4a2a0a"],"#fff2c0")],["city-night","City night","Landscapes",qu("#0a0a2a","#3a1a6a","#0a0a1a","#ffd25b")],["city-cyan","City neon","Landscapes",qu("#02121f","#0a4a6a","#03080f","#7fffff")],["pitch","Match night pitch","Sports",mm()],["arena","Arena (red and white)","Sports",gm()],["victory","Victory rays","Sports",Yu("#ffcf4d","#4a2a00","#fff")],["rays-blue","Blue rays","Sports",Yu("#4aa8ff","#031a3a","#fff")],["nebula","Nebula","Space",Ku("#7a4bff","#ff4f81")],["nebula-blue","Deep nebula","Space",Ku("#0a6cff","#00d4ff")],["galaxy","Galaxy","Space","conic-gradient(from 200deg at 50% 45%, #05030f, #3a1a8a, #ff4f81, #05030f 40%, #0a6cff, #05030f)"],["synth","Synthwave","Retro",vm()],["stripes","Diagonal stripes","Retro","repeating-linear-gradient(135deg, #14c8b4 0 40px, #0a6cff 40px 80px, #7a4bff 80px 120px)"]];function Zu(){return[...Ii.map(n=>n[0]),...Pi().map(n=>"my:"+n.id)]}function _n(n){if(typeof n=="string"&&n.startsWith("my:"))return eo(n.slice(3));let t=Ii.find(e=>e[0]===n);return t?t[3]:""}var Je={name:"Cairo",country:"Egypt",lat:30.0444,lon:31.2357},ym=n=>n===0?"Clear":n<=3?"Partly cloudy":n<=48?"Fog":n<=67?"Rain":n<=77?"Snow":n<=82?"Showers":"Storm";function ul(){try{return[ds()]}catch{return[]}}async function fl(n,t,e,i){try{let o=JSON.parse(localStorage.getItem(n)||"null");if(o&&Date.now()-o.t<t)return o.v}catch{}let s=await fetch(e);if(!s.ok)throw 0;let r=i(await s.json());try{localStorage.setItem(n,JSON.stringify({t:Date.now(),v:r}))}catch{}return r}var hl=[{k:"tv",g:"linear-gradient(120deg,#3b0a2a,#b51f66 60%,#ff5b7a)",h:"TV",s:"Play your own playlist and zap with the remote.",b:"Open TV",app:"tv"},{k:"world",g:"linear-gradient(120deg,#3a0f5c,#a3194b 60%,#ff7a45)",h:"Enter the 3D World",s:"Walk through shared spaces built by people.",b:"Open World",app:"world"},{k:"identity",g:"linear-gradient(120deg,#06214a,#0a6cff 65%,#00d4ff)",h:"Your CORTEX identity",s:"One handle that works across CORTEX.",b:"Open Identity",app:"identity"},{k:"creator",g:"linear-gradient(120deg,#0b3b2c,#1f8a5b 60%,#c6f56a)",h:"Create your own space",s:"Build and publish a world from this screen.",b:"Open Creator",app:"creator"}];function Ju(n){let{APPS:t}=window.__omni,e=new Date,i=["tv","browser","world","files","creator","market","identity","store","settings"].filter(f=>t[f]),s=[["prayer","Prayer times","moon"],["play",Re()?"Google Play":"Store","store"],["browser","Internet browser","browser"],["look","Appearance","settings"],["help","Help","about"]];n.innerHTML=`<div class="tvh">
    <div class="tv-top">
      <div class="tv-brand"><b>CORTEX</b><span class="by-aethon">by AETHON</span></div>
      <nav class="tv-nav">
        <button class="tv-pill cur" data-go="home">${g("Home")}</button>
        <button class="tv-pill" data-go="apps">${g("Apps")}</button>
        <button class="tv-pill" data-go="net">${g("Internet")}</button>
        <button class="tv-pill" data-go="settings">${g("Settings")}</button>
        <button class="tv-pill" data-go="lang"><b class="lang-glyph">A<small>\u6587</small></b></button>
      </nav>
      <div class="tv-clock"><div class="tv-time" id="tv-time">${e.toLocaleTimeString(ul(),{hour:"2-digit",minute:"2-digit"})}</div>
        <div class="tv-date">${e.toLocaleDateString(ul(),{weekday:"long",day:"numeric",month:"long"})}</div>
        <div class="tv-wx muted" id="tv-wx">${Je.name}</div></div>
    </div>
    <div class="tv-rail">${s.map(([f,y,m])=>`<button class="tv-short" data-sc="${f}">${Gt(m,"mini")}<span>${g(y)}</span></button>`).join("")}</div>
    <div class="tv-hero" id="tv-hero"></div>
    <div class="tv-side">
      <div class="tv-card" id="tv-prayer"><span class="wd-k">${g("Next prayer")}</span><b>\u2026</b><span class="muted small">${Je.name}</span></div>
      <div class="tv-card tv-recent"><span class="wd-k">${g("Recently used")}</span><div id="tv-recents"></div></div>
    </div>
    <div class="tv-apps-h"><span>${g("Apps")}</span><button class="tv-more" id="tv-all">${g("All apps")}</button></div>
    <div class="tv-apps" id="tv-apps">
      ${i.map(f=>`<button class="app-icon tv-app" data-app="${f}">${Gt(f)}<span class="ai-name">${g(t[f].nameKey)}</span></button>`).join("")}
      ${Re()?On().map(Li).join(""):""}
    </div>
  </div>`;let r=f=>n.querySelector(f),o=0,a=r("#tv-hero"),l=()=>{let f=hl[o],y=D.get("heroStyle","gradient");a.style.background=y!=="gradient"&&_n(y)?_n(y):f.g,a.classList.toggle("img",y!=="gradient"),a.innerHTML=`<div class="tv-hero-in"><h1>${g(f.h)}</h1><p>${g(f.s)}</p><button class="tv-cta" data-hero="${f.app}">${g(f.b)}</button><div class="tv-dots">${hl.map((m,v)=>`<i class="${v===o?"on":""}"></i>`).join("")}</div></div>`,a.querySelector("[data-hero]").onclick=()=>Ot(f.app)};l();let c=setInterval(()=>{if(!a.isConnected)return clearInterval(c);document.activeElement&&a.contains(document.activeElement)||(o=(o+1)%hl.length,l())},9e3);ps(n,null),n.querySelectorAll("[data-app]").forEach(f=>f.onclick=()=>Ot(f.dataset.app));let d=()=>document.dispatchEvent(new CustomEvent("omni:start"));r("#tv-all").onclick=d,n.querySelectorAll("[data-go]").forEach(f=>f.onclick=()=>{let y=f.dataset.go;y==="apps"?d():y==="net"?Ot("browser"):y==="settings"?Ot("settings"):y==="lang"&&(document.getElementById("lang-modal").hidden=!1)}),n.querySelectorAll("[data-sc]").forEach(f=>f.onclick=()=>{let y=f.dataset.sc;y==="prayer"?(r("#tv-prayer").scrollIntoView({block:"nearest"}),Ot("about",{params:{view:"apps"}})):y==="play"?Re()?on("com.android.vending"):Ot("store"):y==="browser"?Ot("browser"):y==="look"?Ot("settings"):Ot("about")}),n.querySelector("[data-sc=prayer]").onclick=()=>xm();let u=JSON.parse(localStorage.getItem("omni.recentApps")||"[]").slice(0,4),h=r("#tv-recents");u.length||(h.innerHTML=`<p class="muted small">${g("Apps you open appear here.")}</p>`),u.forEach(f=>{let y=document.createElement("button");if(y.className="tv-rec",f.kind==="app"&&t[f.ref])y.innerHTML=`${Gt(f.ref,"mini")}<span></span>`,y.querySelector("span").textContent=g(t[f.ref].nameKey),y.onclick=()=>Ot(f.ref);else if(f.kind==="pkg"){let m=On().find(v=>v.pkg===f.ref);if(!m)return;y.innerHTML='<span class="nt-mini"></span><span></span>',y.querySelector("span:last-child").textContent=m.label,y.onclick=()=>on(f.ref)}else return;h.appendChild(y)});let p=setInterval(()=>{let f=r("#tv-time");if(!f)return clearInterval(p);f.textContent=new Date().toLocaleTimeString(ul(),{hour:"2-digit",minute:"2-digit"})},15e3);fl("omni.tvwx",30*6e4,`https://api.open-meteo.com/v1/forecast?latitude=${Je.lat}&longitude=${Je.lon}&current=temperature_2m,weather_code`,f=>({c:Math.round(f.current.temperature_2m),w:f.current.weather_code})).then(f=>{let y=r("#tv-wx");y&&(y.textContent=`${Je.name} \xB7 ${f.c}\xB0C \xB7 ${g(ym(f.w))}`)}).catch(()=>{let f=r("#tv-wx");f&&(f.textContent=`${Je.name} \xB7 ${g("Weather needs internet")}`)}),pl().then(f=>{let y=r("#tv-prayer");if(!y)return;let m=new Date,v=["Fajr","Dhuhr","Asr","Maghrib","Isha"],b=null;for(let M of v){let[S,C]=f[M].split(":"),E=new Date;if(E.setHours(+S,+C,0,0),E>m){b=[M,f[M]];break}}b||(b=["Fajr",f.Fajr]),y.innerHTML=`<span class="wd-k">${g("Next prayer")}</span><b>${g(b[0])} ${b[1]}</b><span class="muted small">${Je.name}</span>`}).catch(()=>{let f=r("#tv-prayer");f&&(f.querySelector("b").textContent=g("Needs internet"))}),setTimeout(us,250)}function ju(){fl("omni.tvwx",30*6e4,`https://api.open-meteo.com/v1/forecast?latitude=${Je.lat}&longitude=${Je.lon}&current=temperature_2m,weather_code`,n=>({c:Math.round(n.current.temperature_2m),w:n.current.weather_code})).catch(()=>{}),pl().catch(()=>{})}function pl(){let n="omni.tvpray."+new Date().toISOString().slice(0,10);return fl(n,12*36e5,`https://api.aladhan.com/v1/timingsByCity?city=${Je.name}&country=${Je.country}&method=5`,t=>{let e=t.data.timings;return{Fajr:e.Fajr,Sunrise:e.Sunrise,Dhuhr:e.Dhuhr,Asr:e.Asr,Maghrib:e.Maghrib,Isha:e.Isha}})}function xm(){document.querySelector(".tv-dialog")?.remove();let n=document.createElement("div");n.className="tv-dialog glass",n.innerHTML=`<h2>${g("Prayer times")} \xB7 ${Je.name}</h2><div class="tv-pt"></div><button class="cta" id="tvd-x">${g("Close")}</button>`,document.getElementById("root").appendChild(n),n.querySelector("#tvd-x").onclick=()=>{n.remove(),us()},pl().then(t=>{n.querySelector(".tv-pt").innerHTML=Object.entries(t).map(([e,i])=>`<div><span>${g(e)}</span><b>${i}</b></div>`).join("")}).catch(()=>{n.querySelector(".tv-pt").textContent=g("Needs internet")}),setTimeout(()=>n.querySelector("#tvd-x").focus(),50)}jt();Wt();var wn=()=>D.get("pinSites",[])||[],eh=n=>{if(n=(n||"").trim(),!n)return"";if(!/^https?:\/\//i.test(n)){if(!/^[^\s/]+\.[a-z]{2,}/i.test(n))return"";n="https://"+n}try{return new URL(n).href}catch{return""}},ml=n=>{try{return new URL(n).host.replace(/^www\./,"")}catch{return n}};function ki(n,t){let e=eh(n);if(!e)return!1;let i=wn();return i.some(s=>s.url===e)||(i.push({url:e,name:(t||"").trim().slice(0,40)||ml(e)}),D.set("pinSites",i.slice(0,200)),document.dispatchEvent(new CustomEvent("omni:sitepins"))),!0}function Di(n){D.set("pinSites",wn().filter(t=>t.url!==n)),document.dispatchEvent(new CustomEvent("omni:sitepins"))}var gl=n=>wn().some(t=>t.url===eh(n));function vl(n){let t=0,e=/<a\s[^>]*href\s*=\s*"([^"]+)"[^>]*>([^<]*)<\/a>/gi,i,s=!1;for(;i=e.exec(n);)s=!0,/^https?:/i.test(i[1])&&ki(i[1],i[2].replace(/&amp;/g,"&"))&&t++;return s||n.split(/[\s,]+/).forEach(r=>{/^https?:\/\/|^[^\s/]+\.[a-z]{2,}/i.test(r)&&ki(r)&&t++}),t}var _m=n=>{let t=0;for(let e of n)t=(t*31+e.charCodeAt(0))%360;return t};function io(n,t){let e=_m(ml(n.url)),i=document.createElement("button");i.className="app-icon site-pin",i.dataset.site=n.url;let s=document.createElement("span");s.className="itile"+(t?" dock":""),s.style.cssText=`--g1:hsl(${e} 80% 62%);--g2:hsl(${(e+40)%360} 75% 42%);display:grid;place-items:center;font-weight:800;font-size:22px;color:#fff`,s.textContent=(n.name||ml(n.url))[0].toUpperCase();let r=document.createElement("span");return r.className="ai-name",r.textContent=n.name,i.append(s,r),i.onclick=()=>window.__omni.wm.openApp("browser",{params:{address:n.url}}),i}function Qu(n){let t=document.createElement("div");t.textContent=n,t.style.cssText="position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9999;padding:10px 18px;border-radius:99px;background:rgba(20,26,50,.92);border:1px solid rgba(255,255,255,.2);color:#fff;font-size:13px;max-width:86vw;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.5)",document.body.appendChild(t),setTimeout(()=>{t.style.transition="opacity .4s",t.style.opacity=0,setTimeout(()=>t.remove(),450)},2600)}function th(n){let t=n||{},e=t.url||"";if(!/^https?:\/\//i.test(e)){let i=String(t.text||"").match(/https?:\/\/[^\s]+/i);e=i?i[0]:""}if(!e||!ki(e,t.title&&t.title.length<40?t.title:"")){Qu(g("That share did not contain a link"));return}Qu(g("Pinned to your home screen"))}function nh(){if(window.addEventListener("omni-share",n=>th(n.detail)),window.__omniSharePending){let n=window.__omniSharePending;try{delete window.__omniSharePending}catch{window.__omniSharePending=null}setTimeout(()=>th(n),600)}}Wt();jt();var ih=[["slide","Slide"],["cube","Cube"],["fade","Fade"],["zoom","Zoom"],["cards","Cards"],["wave","Wave"]],so=null,ro=()=>document.documentElement.dir==="rtl";function hr(n,t){let e=document.getElementById("wp");if(!e)return;let i=document.getElementById("wp2");i||(i=document.createElement("div"),i.id="wp2",i.style.cssText="position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:0;transition:opacity .8s",e.after(i));let s=_n(n);if(s){if(document.body.classList.add("has-wp"),e.hidden=!1,t){e.style.background=s,i.style.opacity=0;return}i.style.background=s,i.style.opacity=1,setTimeout(()=>{e.style.background=s,i.style.opacity=0},850)}}function wm(){let n=document.getElementById("wp2");n&&n.remove(),document.dispatchEvent(new CustomEvent("omni:wallpaper"))}function sh(n){so&&(so(),so=null);let t=n.querySelector(".home.os");if(!t||D.get("homeScroll","vertical")!=="pages"||document.body.dataset.ui==="tv")return;let e=D.get("pageEffect","slide"),i=D.get("pageWall","same"),s=[...t.querySelectorAll(".os-grid .app-icon")].filter(F=>!F.closest(".os-dock")&&!F.closest("#home-pins")&&!F.closest("#home-native")),r=t.querySelector(".os-widgets"),o=[];t.querySelectorAll("#home-pins, #home-native").forEach(F=>{let P=F.previousElementSibling;P&&P.classList.contains("os-sec")&&o.push(P),o.push(F)});let a=F=>o.includes(F);[".os-sec",".os-worlds",".home-foot",".pins-empty",".os-grid"].forEach(F=>t.querySelectorAll(F).forEach(P=>{!P.closest(".os-dock")&&!a(P)&&P.remove()})),t.classList.add("pg-mode"),t.dataset.fx=e;let l=document.createElement("div");l.className="pg-wrap";let c=document.createElement("div");c.className="pg-track";let d=document.createElement("div");d.className="pg-dots",l.append(c,d);let u=t.querySelector(".os-dock");t.insertBefore(l,u),o.forEach(F=>t.insertBefore(F,u));let h=0,p=()=>h=l.clientHeight||420,f={s:[42,70,10],m:[56,90,11.5],l:[64,104,12]},y=Math.min(6,Math.max(3,+D.get("pgCols",4)||4)),m=f[D.get("pgSize","m")]||f.m;l.style.setProperty("--pcols",y),l.style.setProperty("--tile",m[0]+"px"),l.style.setProperty("--pitch",m[1]+"px"),l.style.setProperty("--pfont",m[2]+"px");let v=[];function b(){c.innerHTML="",v=[];let F=D.get("pgRows","auto"),P=p()-12,B=m[1];if(F!=="auto"){let j=Math.max(2,Math.min(10,+F||6));B=Math.max(56,Math.min(m[1],Math.floor(P/j)))}l.style.setProperty("--pitch",B+"px"),l.style.setProperty("--tile",Math.min(m[0],B-26)+"px");let G=j=>F==="auto"?Math.max(2,Math.min(10,Math.floor((P-j)/B))):Math.max(2,Math.min(10,Math.min(+F||6,Math.floor((P-j)/B)))),I=r?(r.offsetHeight||118)+10:0,J=0,Z=0;for(;J<s.length||Z===0;){let j=document.createElement("section");j.className="pg-page";let Y=document.createElement("div");Y.className="pg-in",j.appendChild(Y),Z===0&&r&&Y.appendChild(r);let ht=document.createElement("div");ht.className="app-grid os-grid";let W=y*G(Z===0?I:0);if(s.slice(J,J+W).forEach(et=>ht.appendChild(et)),J+=W,Y.appendChild(ht),c.appendChild(j),v.push(j),Z++,J>=s.length)break}d.classList.toggle("many",v.length>6),d.innerHTML=v.length>6?"<b></b>":v.map((j,Y)=>`<i data-k="${Y}"></i>`).join(""),d.querySelectorAll("i").forEach(j=>j.onclick=()=>{A=+j.dataset.k,c.scrollTo({left:(ro()?-1:1)*+j.dataset.k*c.clientWidth,behavior:"smooth"})}),E()}let M=()=>{let F=Zu();return F.length?F:Ii.map(P=>P[0])},S=0,C="";function E(){let F=c.clientWidth||1,B=Math.abs(c.scrollLeft)/F,G=ro()?-1:1;v.forEach((Z,j)=>{let Y=j-B,ht=Math.min(1,Math.abs(Y)),W=Z.firstChild.style;W.transform="",W.opacity="",W.zIndex="",W.transformOrigin="",e==="cube"?(W.transformOrigin=Y*G>0?"left center":"right center",W.transform=`perspective(900px) rotateY(${-Y*G*55}deg)`,W.opacity=1-ht*.4):e==="fade"?(W.transform=`translateX(${-Y*F*G}px)`,W.opacity=1-ht):e==="zoom"?(W.transform=`scale(${1-ht*.35})`,W.opacity=1-ht*.7):e==="cards"&&(Y<0?(W.transform=`translateX(${-Y*F*.55*G}px) scale(${1-ht*.12})`,W.opacity=1-ht,W.zIndex=1):W.zIndex=2),e==="wave"&&Z.querySelectorAll(".app-icon").forEach((et,lt)=>{let rt=lt%y,yt=Math.floor(lt/y);et.style.transform=ht>.001?`translateY(${Math.sin((rt+yt*.7)*.9+Y*3)*ht*46}px) rotate(${Math.sin(rt+Y*4)*ht*14}deg)`:""})});let I=Math.min(v.length-1,Math.round(B));d.querySelectorAll("i").forEach((Z,j)=>Z.classList.toggle("on",j===I));let J=d.querySelector("b");if(J&&(J.textContent=I+1+" / "+v.length),I!==S){if(S=I,i==="custom"){let Z=(D.get("pageWallMap",{})||{})[I]||D.get("wallpaper","aurora");Z!==C&&(C=Z,hr(Z))}else if(i==="perpage"){let Z=M(),j=Z[(D.get("pageWallOff",0)+I*3)%Z.length];j!==C&&(C=j,hr(j))}}}let A=0,_=!1,x=null;c.addEventListener("pointerdown",()=>{_=!0,A=Math.round(Math.abs(c.scrollLeft)/(c.clientWidth||1))},{passive:!0}),window.addEventListener("pointerup",()=>{_=!1},{passive:!0}),window.addEventListener("pointercancel",()=>{_=!1},{passive:!0}),c.addEventListener("scroll",()=>{l.isConnected&&(E(),clearTimeout(x),x=setTimeout(()=>{if(!l.isConnected)return;let F=c.clientWidth||1,P=Math.round(Math.abs(c.scrollLeft)/F);if(_||c.dataset.drag){A=P;return}let B=Math.max(A-1,Math.min(A+1,P));A=B,B!==P&&c.scrollTo({left:(ro()?-1:1)*B*F,behavior:"smooth"})},160))},{passive:!0});let w=()=>{if(!l.isConnected)return;let F=S;b(),c.scrollLeft=(ro()?-1:1)*F*c.clientWidth};window.addEventListener("resize",w);let L=null,U=M();if(i==="custom"&&(C=(D.get("pageWallMap",{})||{})[0]||D.get("wallpaper","aurora"),hr(C,!0)),i==="perpage"&&(C=U[D.get("pageWallOff",0)%U.length],hr(C,!0)),i==="auto"){let F=Math.max(0,U.indexOf(D.get("wallpaper","aurora")));L=setInterval(()=>{if(!l.isConnected)return O();F=(F+1)%M().length,hr(M()[F])},Math.max(5,D.get("pageWallSec",15))*1e3)}let O=()=>{clearInterval(L),window.removeEventListener("resize",w),i!=="same"&&wm()};so=O,requestAnimationFrame(b),setTimeout(()=>{l.isConnected&&Math.abs(l.clientHeight-h)>20&&w()},600)}Wt();jt();var Ml={};jd(Ml,{GLYPH:()=>yl,appLink:()=>oo,buildLabel:()=>wl,closeAppInfo:()=>fr,closeIconMenu:()=>Ni,hiddenApps:()=>Fn,hideApp:()=>ao,iconMenuOpen:()=>bm,isHidden:()=>Sl,openAppInfo:()=>_l,openIconMenu:()=>xl,shareLink:()=>pr,showOnHome:()=>mr,toast:()=>je});Wt();jt();var bn=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${n}</svg>`,yl={open:bn('<path d="M14 4h6v6"/><path d="M20 4l-8.5 8.5"/><path d="M18 14v4.5A1.5 1.5 0 0116.5 20h-11A1.5 1.5 0 014 18.5v-11A1.5 1.5 0 015.5 6H10"/>'),info:bn('<circle cx="12" cy="12" r="8.5"/><path d="M12 11.2v5.4"/><circle cx="12" cy="7.9" r=".95" fill="currentColor" stroke="none"/>'),share:bn('<circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.4 10.8l7.2-3.9M8.4 13.2l7.2 3.9"/>'),dock:bn('<rect x="3" y="14.5" width="18" height="6.5" rx="2"/><path d="M12 3.5v8M8.8 8.3L12 11.5l3.2-3.2"/>'),undock:bn('<rect x="3" y="14.5" width="18" height="6.5" rx="2"/><path d="M12 11.5v-8M8.8 6.7L12 3.5l3.2 3.2"/>'),hide:bn('<path d="M4 11.5L12 5l8 6.5"/><path d="M6.2 11v7.6h11.6V11"/><path d="M9.6 14.6h4.8"/>'),show:bn('<path d="M4 11.5L12 5l8 6.5"/><path d="M6.2 11v7.6h11.6V11"/><path d="M9.6 14.6h4.8M12 12.2v4.8"/>'),tidy:bn('<path d="M11 3.4l1.6 4.1 4.1 1.6-4.1 1.6L11 14.8 9.4 10.7 5.3 9.1l4.1-1.6z"/><path d="M17.4 14.6l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'),trash:bn('<path d="M4 7h16"/><path d="M9.2 7V4.8h5.6V7"/><path d="M6.6 7l.9 12.2h9L17.4 7"/><path d="M10.2 10.6v5.4M13.8 10.6v5.4"/>'),close:bn('<path d="M6 6l12 12M18 6L6 18"/>')};function je(n){let t=document.createElement("div");t.className="im-toast",t.textContent=n,document.body.appendChild(t),setTimeout(()=>{t.style.transition="opacity .4s",t.style.opacity=0,setTimeout(()=>t.remove(),450)},2400)}var Sn=null,Ui=null;function Ni(){document.querySelectorAll(".im-scrim, .icon-menu").forEach(n=>n.remove()),Sn&&(document.removeEventListener("keydown",Sn),Sn=null),Ui&&(window.removeEventListener("resize",Ui),window.removeEventListener("orientationchange",Ui),Ui=null)}var bm=()=>!!document.querySelector(".icon-menu");function xl(n,t){if(Ni(),!t||!t.length)return;let e=document.createElement("div");e.className="im-scrim";let i=document.createElement("div");i.className="icon-menu",i.setAttribute("role","menu");for(let u of t){if(!u)continue;if(u.sep){let f=document.createElement("div");f.className="im-sep",i.appendChild(f);continue}let h=document.createElement("button");h.type="button",h.setAttribute("role","menuitem"),h.dataset.a=u.a,h.className=u.danger?"danger":"",h.innerHTML=yl[u.icon]||yl.info;let p=document.createElement("span");p.textContent=u.label,h.appendChild(p),h.onclick=f=>{f.stopPropagation(),f.preventDefault(),Ni();try{u.run&&u.run()}catch{}},i.appendChild(h)}e.onclick=Ni,e.oncontextmenu=u=>{u.preventDefault(),Ni()},document.body.appendChild(e),document.body.appendChild(i);let s=n&&n.getBoundingClientRect?n.getBoundingClientRect():null,r=Math.min(236,window.innerWidth-24);i.style.width=r+"px";let o=i.getBoundingClientRect().height||240,a=document.documentElement.dir==="rtl",l=s?a?s.left:s.right-r:(window.innerWidth-r)/2;l=Math.max(12,Math.min(l,window.innerWidth-r-12));let c=s?s.top-o-10:(window.innerHeight-o)/2;(!s||c<12)&&(c=s?s.bottom+10:c),c=Math.max(12,Math.min(c,window.innerHeight-o-12)),i.style.left=Math.round(l)+"px",i.style.top=Math.round(c)+"px",Sn=u=>{u.key==="Escape"&&Ni()},document.addEventListener("keydown",Sn),Ui=()=>Ni(),window.addEventListener("resize",Ui),window.addEventListener("orientationchange",Ui);let d=i.querySelector("button");d&&d.focus&&d.focus({preventScroll:!0})}function _l(n){document.querySelectorAll(".ai-sheet").forEach(a=>a.remove());let t=document.createElement("div");t.className="im-scrim";let e=document.createElement("div");e.className="ai-sheet glass",e.setAttribute("role","dialog"),e.innerHTML=`<div class="ai-h"><span class="ai-ico"></span><div class="ai-ht"><b></b><span class="muted small"></span></div>
    <button class="ai-x" type="button" aria-label="${g("Close")}">\u2715</button></div>
    <p class="ai-desc muted small"></p><dl class="ai-rows"></dl><div class="row ai-acts"></div>`,n.iconHtml&&(e.querySelector(".ai-ico").innerHTML=n.iconHtml),e.querySelector(".ai-ht b").textContent=n.name||"",e.querySelector(".ai-ht span").textContent=n.kind||"";let i=e.querySelector(".ai-desc");n.desc?i.textContent=n.desc:i.remove();let s=e.querySelector(".ai-rows");for(let[a,l]of n.rows||[]){if(!l)continue;let c=document.createElement("dt");c.textContent=a;let d=document.createElement("dd");d.textContent=l,s.appendChild(c),s.appendChild(d)}s.children.length||s.remove();let r=e.querySelector(".ai-acts");for(let a of n.actions||[]){let l=document.createElement("button");l.type="button",l.className=(a.kind||"ghost")+" small",l.dataset.a=a.a,l.textContent=a.label,l.onclick=()=>{fr();try{a.run&&a.run()}catch{}},r.appendChild(l)}let o=e.querySelector(".ai-x");o.onclick=fr,t.onclick=fr,document.body.appendChild(t),document.body.appendChild(e),Sn=a=>{a.key==="Escape"&&fr()},document.addEventListener("keydown",Sn)}function fr(){document.querySelectorAll(".ai-sheet").forEach(n=>n.remove()),document.querySelectorAll(".im-scrim").forEach(n=>n.remove()),Sn&&(document.removeEventListener("keydown",Sn),Sn=null)}function oo(n){try{return location.origin+"/#/app/"+encodeURIComponent(n)}catch{return""}}function wl(){try{let n=[...document.querySelectorAll('script[src*="app.js?v="]')].pop(),t=n&&n.src.match(/[?&]v=(\d+)/);return t?"web v"+t[1]:""}catch{return""}}async function pr(n,t){let e=t?t+" \u2014 "+n:n,i=window.OmniNative;if(i&&typeof i.shareText=="function")try{if(i.shareText(e)!==!1)return je(g("Shared")),"shared"}catch{}if(navigator.share)try{return await navigator.share({title:t||"",text:e,url:n}),je(g("Shared")),"shared"}catch(s){if(s&&s.name==="AbortError")return"shared"}try{return await navigator.clipboard.writeText(e),je(g("Link copied")),"copied"}catch{}try{let s=document.createElement("textarea");s.value=e,s.style.cssText="position:fixed;top:-1000px;opacity:0",document.body.appendChild(s),s.select();let r=document.execCommand("copy");if(s.remove(),r)return je(g("Link copied")),"copied"}catch{}return je(g("Could not share the link")),"failed"}var bl="hiddenApps";function Fn(){let n=D.get(bl,[]);return Array.isArray(n)?n:[]}function Sl(n){return Fn().includes(n)}var rh=()=>document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}}));function ao(n){let t=Fn();t.includes(n)||(D.set(bl,[...t,n]),rh(),je(g("Removed from home")))}function mr(n){D.set(bl,Fn().filter(t=>t!==n)),rh(),je(g("Back on the home screen"))}var Oi=["sys:phone","sys:web","sys:msg","sys:camera"],oh=30,Sm=450,Mm=6,ah=14,lo=()=>document.documentElement.dir==="rtl",Bn=n=>{try{return n.getBoundingClientRect()}catch{return null}},lh=(n,t,e,i)=>!!e&&e.width>0&&n>=e.left-i&&n<=e.right+i&&t>=e.top-i&&t<=e.bottom+i,El=()=>{let n=window.innerWidth||360;return Math.max(4,Math.min(Mm,Math.floor((n-34)/64)))};function Al(n){return!n||!n.dataset?null:n.dataset.app?n.dataset.app:n.dataset.site?"site:"+n.dataset.site:n.dataset.sys?"sys:"+n.dataset.sys:null}function ch(n){let t=n.querySelector(".home.os");if(!t)return;let e=t.querySelector(".pg-track"),i=t.querySelector(".os-dock"),s=()=>document.dispatchEvent(new CustomEvent("omni:iconlayout")),r=".pg-track .app-icon[data-app], .pg-track .app-icon.site-pin, .home > .os-grid .app-icon[data-app], .home > .os-grid .app-icon.site-pin",o=()=>{let f=[...t.querySelectorAll(r)].map(Al).filter(Boolean),y=i?[...i.querySelectorAll(".app-icon")].map(Al).filter(Boolean):Oi;D.set("iconOrder",f),D.set("dockItems",y.length?y:Oi),s()};t.addEventListener("click",f=>{let y=f.target&&f.target.closest&&f.target.closest(".app-icon");y&&y.__suppress&&(f.stopPropagation(),f.preventDefault())},!0);let a=f=>f.querySelector(".ai-name")&&f.querySelector(".ai-name").textContent||f.getAttribute("aria-label")||"",l=f=>f.querySelector(".itile")&&f.querySelector(".itile").outerHTML||"",c=()=>window.__omni&&window.__omni.APPS||{},d=(f,y)=>{let m=a(f),v=l(f),b={a:"open",label:g("Open"),kind:"cta",run:()=>{f.__suppress=!1,f.click()}};if(y.startsWith("site:")){let S=y.slice(5);return{name:m,iconHtml:v,kind:g("Website shortcut"),desc:"",rows:[[g("Address"),S],[g("Data"),g("Stored on this device")]],actions:[b,{a:"share",label:g("Share"),run:()=>pr(S,m)},{a:"remove",label:g("Remove from home"),kind:"danger",run:()=>{Di(f.dataset.site),s()}}]}}if(y.startsWith("sys:")){let S=y.slice(4),C=S==="phone"?g("Opens the phone app."):S==="web"?g("Opens Browser."):S==="msg"?g("Opens your messages app."):S==="camera"?g("Opens the camera app."):"";return{name:m,iconHtml:v,kind:g("System shortcut"),desc:C,rows:[[g("Data"),g("Built into CORTEX")]],actions:[b]}}let M=c()[y]||{};return{name:m,iconHtml:v,kind:M.applet?g("CORTEX applet"):g("Built into CORTEX"),desc:M.descKey?g(M.descKey):"",rows:[[g("Version"),wl()],[g("Data"),g("Stored on this device")]],actions:[b,{a:"share",label:g("Share"),run:()=>pr(oo(y),m)},Sl(y)?{a:"show",label:g("Show on home screen"),run:()=>mr(y)}:{a:"hide",label:g("Remove from home"),kind:"danger",run:()=>ao(y)}]}},u=f=>{let y=Al(f);if(!y)return;let m=!!f.closest(".os-dock"),v=y.startsWith("site:"),b=y.startsWith("sys:"),M=a(f),S=()=>{let A=D.get("dockItems",Oi).filter(_=>_!==y);if(A.length>=El()){je(g("Dock is full"));return}D.set("dockItems",[...A,y]),s()},C=()=>{D.set("dockItems",D.get("dockItems",Oi).filter(A=>A!==y)),s()},E=[{a:"open",icon:"open",label:g("Open"),run:()=>{f.__suppress=!1,f.click()}},{a:"info",icon:"info",label:g("App info"),run:()=>_l(d(f,y))}];b||E.push({a:"share",icon:"share",label:g("Share"),run:()=>pr(v?y.slice(5):oo(y),M)}),E.push({sep:!0}),m?E.push({a:"undock",icon:"undock",label:g("Remove from dock"),run:C}):b||E.push({a:"dock",icon:"dock",label:g("Add to dock"),run:S}),v?E.push({a:"remove",icon:"trash",danger:!0,label:g("Remove from home"),run:()=>{Di(f.dataset.site),s()}}):b||E.push({a:"hide",icon:"hide",danger:!0,label:g("Remove from home"),run:()=>ao(y)}),E.push({sep:!0},{a:"tidy",icon:"tidy",label:g("Tidy up home"),run:()=>{D.remove("iconOrder"),D.set("dockItems",Oi),s(),je(g("Home screen tidied up"))}}),xl(f,E)},h=f=>{if(f.__im)return;f.__im=!0;let y=null,m=!1,v=!1,b=0,M=0,S=0,C=0,E=null,A=0,_=!1;f.addEventListener("contextmenu",I=>I.preventDefault());let x=(I,J)=>{if(!I)return;let Z=Bn(f);I.insertBefore(f,J);let j=Bn(f);Z&&j&&(b+=j.left-Z.left,M+=j.top-Z.top),f.style.transform=`translate(${S-b}px, ${C-M}px) scale(1.12)`},w=(I,J)=>{I&&(f.parentNode===I&&(f.nextSibling===J||J==null&&!f.nextSibling)||x(I,J))},L=()=>i?[...i.querySelectorAll(".app-icon")].filter(I=>I!==f):[],U=I=>{if(!i)return;let J=null;for(let Z of L()){let j=Bn(Z);if(!j)continue;let Y=j.left+j.width/2;if(lo()?I>Y:I<Y){J=Z;break}}w(i,J)},O=(I,J)=>{let Z=e?[...e.querySelectorAll(".pg-page")]:[],j=null;if(Z.length){for(let lt of Z){let rt=Bn(lt);if(rt&&I>=rt.left-2&&I<=rt.right+2){j=lt.querySelector(".os-grid");break}}if(!j){let lt=null,rt=1/0;for(let yt of Z){let gt=Bn(yt);if(!gt)continue;let Dt=Math.abs(gt.left+gt.width/2-I);Dt<rt&&(rt=Dt,lt=yt)}j=lt&&lt.querySelector(".os-grid")}}else j=t.querySelector(".os-grid");if(!j)return;let Y=null,ht=1/0;for(let lt of j.querySelectorAll(".app-icon")){if(lt===f)continue;let rt=Bn(lt);if(!rt)continue;let yt=rt.left+rt.width/2-I,gt=rt.top+rt.height/2-J,Dt=yt*yt+gt*gt;Dt<ht&&(ht=Dt,Y=lt)}if(!Y){w(j,null);return}let W=Bn(Y),et=lo()?I<W.left+W.width/2:I>W.left+W.width/2;w(j,et?Y.nextSibling:Y)},F=I=>{if(!e)return;let J=e.clientWidth||1,Z=e.querySelectorAll(".pg-page").length,j=Math.round(Math.abs(e.scrollLeft)/J),Y=Math.max(0,Math.min(Z-1,j+I*(lo()?-1:1)));Y!==j&&e.scrollTo({left:(lo()?-1:1)*Y*J,behavior:"smooth"})},P=I=>{clearTimeout(E),E=setTimeout(()=>{F(I),A===I&&P(I)},Sm)},B=I=>{if(!m)return;let J=I.clientX-b,Z=I.clientY-M;(Math.abs(J)>6||Math.abs(Z)>6)&&(v=!0),S=I.clientX,C=I.clientY,f.style.transform=`translate(${J}px, ${Z}px) scale(1.12)`;let j=i?Bn(i):null,Y=lh(I.clientX,I.clientY,j,ah),ht=!!f.closest(".os-dock");if(i&&i.classList.toggle("im-over",Y),Y?!ht&&L().length>=El()?_||(_=!0,je(g("Dock is full"))):U(I.clientX):O(I.clientX,I.clientY),e&&!Y){let W=I.clientX,et=W<oh?-1:W>window.innerWidth-oh?1:0;et!==0?A!==et&&(A=et,P(et)):(A=0,clearTimeout(E))}else A=0,clearTimeout(E)};f.addEventListener("pointerdown",I=>{b=I.clientX,M=I.clientY,S=b,C=M,v=!1,m=!1,_=!1,y=setTimeout(()=>{m=!0,f.classList.add("im-lift"),e&&(e.dataset.drag="1");try{navigator.vibrate&&navigator.vibrate(15)}catch{}window.addEventListener("pointermove",B),window.addEventListener("pointerup",G),window.addEventListener("pointercancel",G)},380)}),f.addEventListener("pointermove",I=>{!m&&(Math.abs(I.clientX-b)>8||Math.abs(I.clientY-M)>8)&&clearTimeout(y)});let G=I=>{if(clearTimeout(y),clearTimeout(E),A=0,window.removeEventListener("pointermove",B),window.removeEventListener("pointerup",G),window.removeEventListener("pointercancel",G),!!m){if(i&&i.classList.remove("im-over"),v&&i&&!f.closest(".os-dock")){let J=I&&typeof I.clientX=="number"&&(I.clientX||I.clientY)?{x:I.clientX,y:I.clientY}:{x:S,y:C};lh(J.x,J.y,Bn(i),ah)&&L().length<El()&&U(J.x)}m=!1,f.classList.remove("im-lift"),f.style.transform="",e&&delete e.dataset.drag,f.__suppress=!0,setTimeout(()=>{f.__suppress=!1},90),v?o():u(f)}};f.addEventListener("pointerup",G),f.addEventListener("pointercancel",G),f.addEventListener("touchmove",I=>{m&&I.preventDefault()},{passive:!1})},p=()=>t.querySelectorAll(r+", .os-dock .app-icon").forEach(h);e&&!e.querySelector(".app-icon")?requestAnimationFrame(()=>requestAnimationFrame(p)):p()}var Em=()=>D.get("homeSearch",!0)!==!1;function Qe(n,t){t||vn();let e=t?[...n.querySelectorAll(":scope > .window")]:[];if(e.forEach(P=>P.remove()),document.body.dataset.ui==="tv")return Ju(n);let{APPS:i}=window.__omni,s=D.get("favApps",["browser","world","files","creator","market","identity","store"]),r=Lu(),o=D.get("appsLayout","all"),a=D.get("identity",null),l=Object.keys(i).filter(P=>P!=="home"),c=wn(),d=D.get("iconOrder",[]),u=c.map(P=>"site:"+P.url),h=new Set,p=[];for(let P of d)(l.includes(P)||u.includes(P))&&!h.has(P)&&(h.add(P),p.push(P));for(let P of l)h.has(P)||(h.add(P),p.push(P));for(let P of u)h.has(P)||(h.add(P),p.push(P));let f={phone:"Phone",web:"Web browser",msg:"Messages",camera:"Camera"},y=(D.get("dockItems",null)||Oi).filter(P=>P.startsWith("sys:")?!!f[P.slice(4)]:P.startsWith("site:")?u.includes(P):!!i[P]),m=new Set(y),v=new Set(Fn()),b=p.filter(P=>!P.startsWith("site:")&&!m.has(P)&&!v.has(P)),M=y.filter(P=>!P.startsWith("site:")).map(P=>{if(P.startsWith("sys:")){let B=P.slice(4),G=f[B];return`<button class="app-icon dock-icon" data-sys="${B}" aria-label="${g(G)}" title="${g(G)}">${Gt(B,"dock")}</button>`}return`<button class="app-icon dock-icon" data-app="${P}" aria-label="${g(i[P].nameKey)}" title="${g(i[P].nameKey)}">${Gt(P,"dock")}</button>`}).join(""),S=new Date,C=Pm(S),E=S.toLocaleDateString(Tl(),{weekday:"long",day:"numeric",month:"long"});n.innerHTML=`
  <div class="home os">
    <div class="os-orbs"></div>
    <div class="os-status" id="os-status"><span class="os-clock"></span><span class="os-date"></span><span class="os-sp"></span><span class="os-net"></span><span class="os-bat"></span></div>
    ${Em()?`<div class="home-search os-search">
      <input id="hs-input" placeholder="${g("Search apps, worlds, files, or type a cortex:// address")}" autocomplete="off">
      <div class="hs-btns"><button class="hs-b" id="hs-apps" title="${g("All apps")}">\u229E</button><button class="hs-b" id="hs-notif" title="${g("Notifications")}">\u{1F514}</button><button class="hs-b" id="hs-lang" title="${g("Language")}"><b class="lang-glyph">A<small>\u6587</small></b></button></div>
      <div id="hs-results" hidden></div>
    </div>`:""}
    <div class="app-grid os-grid">
      ${b.map(P=>`<button class="app-icon" data-app="${P}">
        ${Gt(P)}<span class="ai-name">${g(i[P].nameKey)}</span>
      </button>`).join("")}
    </div>
    ${Re()?`<h3 class="os-sec">${g("My apps")}</h3>
      <div class="app-grid os-grid" id="home-pins">${ar().map(P=>On().find(B=>B.pkg===P)).filter(Boolean).map(Li).join("")||`<p class="muted small pins-empty">${g("Long-press a phone app and choose Add to home. Then hold it and drag to reorder.")}</p>`}</div>
      ${o==="all"?`<h3 class="os-sec">${g("Phone apps")}</h3>
      <div class="app-grid os-grid" id="home-native">${On().map(Li).join("")}</div>`:""}`:""}
    ${r.length?`<div class="world-row os-worlds" id="home-recents">${r.slice(0,4).map(P=>`
      <button class="world-card" data-address="${P.address}">
        <span class="wc-kind">${We(P.kind)}</span><b>${P.name}</b>
        ${P.demo?`<span class="badge demo">${g("DEMO")}</span>`:`<span class="badge local">${g("LOCAL")}</span>`}
      </button>`).join("")}</div>`:""}
    <div class="os-dock sys-dock">
      ${M}
    </div>
  </div>`;let A=n.querySelector(".os-dock");A&&y.some(P=>P.startsWith("site:"))&&(A.textContent="",y.forEach(P=>{if(P.startsWith("site:")){let B=c.find(G=>"site:"+G.url===P);if(B){let G=io(B,!0);G.classList.add("dock-icon"),A.appendChild(G)}return}if(P.startsWith("sys:")){let B=P.slice(4),G=f[B];A.insertAdjacentHTML("beforeend",`<button class="app-icon dock-icon" data-sys="${B}" aria-label="${g(G)}" title="${g(G)}">${Gt(B,"dock")}</button>`);return}A.insertAdjacentHTML("beforeend",`<button class="app-icon dock-icon" data-app="${P}" aria-label="${g(i[P].nameKey)}" title="${g(i[P].nameKey)}">${Gt(P,"dock")}</button>`)})),ps(n,null,{custom:"#home-pins"}),Rm(n.querySelector("#home-pins"));let _=()=>{if(!n.querySelector("#home-pins"))return document.removeEventListener("omni:pins",_);Qe(n)};document.addEventListener("omni:pins",_),n.querySelectorAll("[data-app]").forEach(P=>{P.onclick=()=>P.dataset.app==="__all"?Ot("about",{params:{view:"apps"}}):Ot(P.dataset.app)}),n.querySelectorAll("[data-address]").forEach(P=>{P.onclick=()=>window.__omni.openAddress(P.dataset.address)});{let G=function(){if(!P||!P.isConnected)return;let J=new Date,Z=Tl();P.querySelector(".os-clock").textContent=J.toLocaleTimeString(Z,{hour:"2-digit",minute:"2-digit"}),P.querySelector(".os-date").textContent=J.toLocaleDateString(Z,{weekday:"short",day:"numeric",month:"short"});let j=navigator.connection,Y=navigator.onLine;P.querySelector(".os-net").textContent=Y?j&&j.effectiveType?j.effectiveType.toUpperCase():g("Online"):g("Offline"),P.querySelector(".os-bat").textContent=B?Math.round(B.level*100)+"%"+(B.charging?" \u26A1":""):""},P=n.querySelector("#os-status"),B=null;try{navigator.getBattery&&navigator.getBattery().then(J=>{B=J,J.addEventListener("levelchange",G),J.addEventListener("chargingchange",G),G()}).catch(()=>{})}catch{}G();let I=setInterval(()=>{if(!P||!P.isConnected){clearInterval(I);return}G()},15e3);window.addEventListener("online",G),window.addEventListener("offline",G)}let x=n.querySelector("#hs-input")||document.createElement("input"),w=n.querySelector("#hs-results")||document.createElement("div");x.oninput=()=>{let P=x.value,B=rn(P),G=Jr(P);if(!P.trim()){w.hidden=!0;return}w.hidden=!1,w.innerHTML=G.map(I=>`<button class="sr native-sr" data-pkg2="${I.pkg}"><span class="nt-mini"></span><b></b><span class="sr-type">${g("Phone app")}</span></button>`).join("")+(B.length?B.map((I,J)=>`
      <button class="sr" data-i="${J}"><span>${I.icon}</span><b>${I.title}</b>
      <span class="sr-type">${g(Cm(I.type))}</span></button>`).join(""):G.length?"":`<div class="sr none">${g("No results.")}</div>`),w.querySelectorAll("[data-pkg2]").forEach((I,J)=>{let Z=G[J];I.querySelector("b").textContent=Z.label,I.onclick=()=>on(Z.pkg)}),w.querySelectorAll(".sr[data-i]").forEach(I=>{I.onclick=()=>co(B[+I.dataset.i])})},x.onkeydown=P=>{if(P.key==="Enter"){let B=rn(x.value);if(x.value.trim().startsWith("cortex://")){window.__omni.openAddress(x.value.trim());return}B.length&&co(B[0])}};let L=n.querySelector(".home.os .os-grid");if(L){let P=new Map;L.querySelectorAll(".app-icon[data-app]").forEach(B=>P.set(B.dataset.app,B)),c.forEach(B=>P.set("site:"+B.url,io(B))),p.forEach(B=>{if(m.has(B))return;let G=P.get(B);G&&L.appendChild(G)})}let U=()=>{let P=n.querySelector(".home.os");if(!P)return document.removeEventListener("omni:sitepins",U);if(P.classList.contains("pg-mode"))return;let B=P.querySelector(".os-grid");B&&(B.querySelectorAll(".site-pin").forEach(G=>G.remove()),wn().forEach(G=>{m.has("site:"+G.url)||B.appendChild(io(G))}))};document.addEventListener("omni:sitepins",U),n.querySelectorAll("[data-sys]").forEach(P=>P.onclick=()=>Tm(P.dataset.sys));let O=(P,B)=>{let G=n.querySelector(P);G&&(G.onclick=B)};O("#hs-apps",()=>document.dispatchEvent(new CustomEvent("omni:start"))),O("#hs-notif",()=>document.getElementById("tb-notif").click()),O("#hs-lang",()=>{document.getElementById("lang-modal").hidden=!1}),sh(n),ch(n);let F=()=>{if(!n.querySelector(".home.os"))return document.removeEventListener("omni:iconlayout",F);Qe(n)};document.addEventListener("omni:iconlayout",F),e.forEach(P=>n.appendChild(P))}var Am={phone:"phone",web:"browser",msg:"messages",camera:"camera"};function Tm(n){try{let e=window.OmniNative;if(e&&typeof e.openSystemApp=="function"&&e.openSystemApp(Am[n])!==!1)return}catch{}let t=e=>{let i=document.createElement("a");i.href=e,i.rel="noopener",document.body.appendChild(i),i.click(),i.remove()};if(n==="phone")t("tel:");else if(n==="msg")t("sms:");else if(n==="web")window.open("https://www.google.com/","_blank","noopener");else if(n==="camera"){let e=document.createElement("input");e.type="file",e.accept="image/*",e.setAttribute("capture","environment"),e.style.display="none",document.body.appendChild(e),e.onchange=()=>e.remove(),e.click()}}function co(n){n.type==="app"?Ot(n.id):n.address&&window.__omni.openAddress(n.address)}function Cm(n){return{app:"App",world:"World",file:"File",address:"Address",site:"Website",web:"Search the web"}[n]||n}function We(n){return{community:"\u{1F3DB}",education:"\u{1F393}",commerce:"\u{1F6CD}",entertainment:"\u{1F3AE}",science:"\u{1F52C}"}[n]||"\u{1F30D}"}function Tl(){try{return[ds()]}catch{return[]}}function Rm(n){n&&n.querySelectorAll(".app-icon.native").forEach(t=>{let e=t.dataset.pkg,i=null,s=!1,r=0,o=0,a=!1,l=()=>[...n.querySelectorAll(".app-icon.native")],c=u=>{s&&u.preventDefault()};t.addEventListener("contextmenu",u=>u.preventDefault()),t.addEventListener("pointerdown",u=>{r=u.clientX,o=u.clientY,a=!1,s=!1,i=setTimeout(()=>{s=!0,t.classList.add("lifted");try{navigator.vibrate&&navigator.vibrate(15)}catch{}try{t.setPointerCapture(u.pointerId)}catch{}},380)}),t.addEventListener("pointermove",u=>{let h=u.clientX-r,p=u.clientY-o;if(!s){(Math.abs(h)>8||Math.abs(p)>8)&&clearTimeout(i);return}(Math.abs(h)>6||Math.abs(p)>6)&&(a=!0),t.style.transform=`translate(${h}px, ${p}px) scale(1.12)`,t.style.pointerEvents="none";let f=document.elementFromPoint(u.clientX,u.clientY);t.style.pointerEvents="";let y=f&&f.closest&&f.closest("#home-pins .app-icon.native");if(y&&y!==t){let m=l(),v=m.indexOf(t),b=m.indexOf(y),M=t.getBoundingClientRect();n.insertBefore(t,b>v?y.nextSibling:y);let S=t.getBoundingClientRect();r+=S.left-M.left,o+=S.top-M.top,t.style.transform=`translate(${u.clientX-r}px, ${u.clientY-o}px) scale(1.12)`}});let d=()=>{clearTimeout(i),s&&(s=!1,t.classList.remove("lifted"),t.style.transform="",a?Lm(l().map(u=>u.dataset.pkg)):rl(On().find(u=>u.pkg===e),t),t.__suppress=!0,setTimeout(()=>{t.__suppress=!1},50))};t.addEventListener("pointerup",d),t.addEventListener("pointercancel",d),t.addEventListener("touchmove",c,{passive:!1}),t.addEventListener("click",u=>{t.__suppress||on(e)})})}function Lm(n){try{localStorage.setItem("omni:pinned",JSON.stringify(n))}catch{}}function Pm(n){try{let t=(Tl()[0]||"en")+"-u-nu-latn";return new Intl.DateTimeFormat(t,{hour:"2-digit",minute:"2-digit"}).formatToParts(n).map(i=>i.type==="dayPeriod"?`<small class="os-ap">${i.value}</small>`:i.value).join("").replace(/\s+(<small)/,"$1")}catch{return n.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}}Wt();jt();function dh(n,t={}){let e=t.address||"cortex://home",i=null,s=[{cur:e,hist:[e],idx:0}],r=0,o=()=>{let h=D.get("bookmarks",[]);return Array.isArray(h)?h:[]},a=h=>o().some(p=>p.url===h),l=h=>{let p=o(),f=p.findIndex(y=>y.url===h);f>=0?p.splice(f,1):p.unshift({url:h,t:Date.now()}),D.set("bookmarks",p.slice(0,200))},c=()=>{n.innerHTML=`
    <div class="browser">
      <div class="b-tabs" id="b-tabs">${s.map((x,w)=>`<span class="b-tab ${w===r?"cur":""}" data-tab="${w}"><span class="b-tt">${sn((x.cur||"").replace(/^https?:\/\//,"").replace(/^cortex:\/\//,"").slice(0,18)||g("New tab"))}</span>${s.length>1?`<button class="b-tx" data-tx="${w}" aria-label="${g("Close tab")}">\xD7</button>`:""}</span>`).join("")}<button class="b-tnew" id="b-tnew" aria-label="${g("New tab")}">+</button></div>
      <div class="b-bar">
        <button class="ghost small" id="b-back" title="${g("Back")}">\u2039</button><button class="ghost small" id="b-fwd" title="${g("Forward")}">\u203A</button><button class="ghost small" id="b-rel" title="${g("Reload")}">\u27F3</button>
        <button class="ghost small" id="b-home" title="${g("Start page")}">\u25EE</button>
        <input id="b-addr" value="${e}" spellcheck="false" autocomplete="off">
        <button class="ghost small" id="b-bm" title="${g("Bookmark")}">\u{1F516}</button><button class="ghost small" id="b-list" title="${g("Bookmarks and history")}">\u2630</button>
        <button class="ghost small" id="b-pin" title="${g("Pin to home screen")}">\u2606</button>
        <button class="cta small" id="b-go">${g("Go")}</button>
      </div>
      <div id="b-page" class="b-page"></div>
    </div>`;let h=n.querySelector("#b-addr"),p=()=>d(h.value.trim());n.querySelector("#b-go").onclick=p;let f=n.querySelector("#b-pin"),y=()=>{let x=/^https?:/.test(e);f.hidden=!x,f.textContent=gl(e)?"\u2605":"\u2606"};f.onclick=()=>{gl(e)?Di(e):ki(e),y()},n.querySelector("#b-home").onclick=()=>d("cortex://home");let m=()=>s[r],v=x=>{let w=m(),L=w.idx+x;L<0||L>=w.hist.length||(w.idx=L,d(w.hist[L],!0))};n.querySelector("#b-back").onclick=()=>v(-1),n.querySelector("#b-fwd").onclick=()=>v(1),n.querySelector("#b-rel").onclick=()=>d(e,!0);let b=n.querySelector("#b-bm"),M=()=>{b.textContent=a(e)?"\u{1F516}\u2713":"\u{1F516}"};b.onclick=()=>{l(e),M()},M(),window.__bmSync=M,n.querySelector("#b-tnew").onclick=()=>{s.push({cur:"cortex://home",hist:["cortex://home"],idx:0}),r=s.length-1,e="cortex://home",c()},n.querySelectorAll("[data-tab]").forEach(x=>x.onclick=w=>{w.target.closest("[data-tx]")||(r=+x.dataset.tab,e=s[r].cur,c())}),n.querySelectorAll("[data-tx]").forEach(x=>x.onclick=()=>{let w=+x.dataset.tx;s.splice(w,1),r=Math.min(r,s.length-1),e=s[r].cur,c()}),n.querySelector("#b-list").onclick=()=>{let x=n.querySelector("#b-page"),w=[];try{w=(D.get("webHist",[])||[]).slice(0,30)}catch{}let L=o();x.innerHTML=`<div class="pad"><h3>${g("Bookmarks")}</h3>${L.length?L.map((U,O)=>`<div class="f-line"><button class="f-row" data-go="${sn(U.url)}"><span>\u{1F516}</span><span class="f-meta"><b>${sn(U.url)}</b></span></button><button class="ghost small" data-bx="${O}" aria-label="${g("Delete")}">\u{1F5D1}</button></div>`).join(""):`<p class="muted">${g("No bookmarks yet. Tap the bookmark button on any page.")}</p>`}<h3>${g("History")}</h3>${w.length?w.map(U=>{let O=typeof U=="string"?U:U.url||"";return`<button class="f-row" data-go="${sn(O)}"><span>\u{1F558}</span><span class="f-meta"><b>${sn(O)}</b></span></button>`}).join(""):`<p class="muted">${g("No history yet.")}</p>`}</div>`,x.querySelectorAll("[data-go]").forEach(U=>U.onclick=()=>d(U.dataset.go)),x.querySelectorAll("[data-bx]").forEach(U=>U.onclick=()=>{let O=o();O.splice(+U.dataset.bx,1),D.set("bookmarks",O),n.querySelector("#b-list").onclick(),M()})};let S=document.createElement("div");S.className="b-sug glass",S.hidden=!0,n.querySelector(".b-bar").appendChild(S);let C=[],E=-1,A=x=>{S.hidden=!0,d(x.address)},_=()=>{let x=h.value.trim();if(!x||x===e){S.hidden=!0;return}C=rn(x).filter(w=>w.type!=="file").slice(0,9),E=-1,S.hidden=!C.length,S.innerHTML=C.map((w,L)=>`<button class="sr" data-i="${L}"><span>${w.icon}</span><b></b><span class="sr-type">${g(w.type==="site"?"Website":w.type==="web"?"Search the web":w.type==="app"?"App":w.type==="world"?"World":"Address")}</span></button>`).join(""),S.querySelectorAll(".sr").forEach((w,L)=>{w.querySelector("b").textContent=C[L].title,w.onmousedown=U=>{U.preventDefault(),A(C[L])}})};h.oninput=_,h.onfocus=()=>{h.select()},h.onblur=()=>setTimeout(()=>{S.hidden=!0},120),h.onkeydown=x=>{if(x.key==="ArrowDown"||x.key==="ArrowUp"){if(S.hidden)return;x.preventDefault(),E=(E+(x.key==="ArrowDown"?1:-1)+C.length)%C.length,S.querySelectorAll(".sr").forEach((w,L)=>w.classList.toggle("sel",L===E));return}if(x.key==="Escape"){S.hidden=!0;return}x.key==="Enter"&&(!S.hidden&&E>=0?A(C[E]):(S.hidden=!0,p()))},i=d,window.__pinSync=y,u(e),y()},d=(h,p)=>{if(h){h=h.replace(/^omni:\/\//,"cortex://"),/^(cortex|https?):\/\//.test(h)||(h.includes(".")&&!h.includes(" ")?h="https://"+h:h.includes(" ")?h="https://duckduckgo.com/?q="+encodeURIComponent(h):h="cortex://"+h.replace(/^\/+/,"")),e=h;{let f=s[r];f.cur=h,!p&&f.hist[f.idx]!==h&&(f.hist=f.hist.slice(0,f.idx+1),f.hist.push(h),f.idx++)}xu(h);{let f=n.querySelector(".b-tab.cur .b-tt");f&&(f.textContent=h.replace(/^https?:\/\//,"").replace(/^cortex:\/\//,"").slice(0,18)),window.__bmSync&&window.__bmSync()}window.__pinSync&&setTimeout(window.__pinSync,0),n.querySelector("#b-addr").value=h,u(h)}},u=h=>{let p=n.querySelector("#b-page");h.startsWith("cortex://")?km(p,h,d):Im(p,h)};return c(),h=>{h&&h.address&&i&&i(h.address)}}function Im(n,t){let e;try{if(e=new URL(t),e.protocol!=="http:"&&e.protocol!=="https:")throw 0}catch{n.textContent="";let l=document.createElement("div");l.className="pad center",l.textContent=g("Address not found"),n.appendChild(l);return}let i=!!window.OmniNative,s=document.createElement("div");s.className="web-note";let r=document.createElement("span");r.className="badge ext",r.textContent=g("EXTERNAL WEB");let o=document.createElement("p");o.className="muted small",o.textContent=i?g("This page is outside CORTEX. For your safety it opens in your browser, not inside the app."):g("This page is outside CORTEX. Some sites refuse to open inside a frame; if the page below stays blank, open it externally.");let a=document.createElement("a");if(a.className="ghost small",a.href=e.href,a.target="_blank",a.rel="noopener",a.textContent=g("Open externally")+" \u2197",s.append(r,o,a),n.textContent="",n.appendChild(s),!i){let l=document.createElement("iframe");l.className="web-frame",l.setAttribute("sandbox","allow-scripts allow-same-origin allow-forms allow-popups"),l.src=e.href,n.appendChild(l)}}function km(n,t,e){let i=or(t);if(i&&i.type==="missing"&&t.startsWith("cortex://world/"))return Nm(n,t,e);if(!i||i.type==="missing"){n.innerHTML=`<div class="pad center">
      <h2>\u{1F6F0} ${g("Address not found")}</h2>
      <p class="mono">${sn(t)}</p>
      <p class="muted">${g("No world, app or identity is registered at this address on this device.")}</p>
    </div>`;return}if(i.type==="home"){let s=ii();n.innerHTML=`<div class="pad">
      <h1 class="b-logo">\u25EE <b>CORTEX</b><span class="by-aethon">by AETHON</span></h1>
      <p class="muted">${g("The start page of the cortex:// network.")}</p>
      <h3>${g("Apps")}</h3>
      <div class="link-grid">${["browser","world","files","creator","market","identity","search","settings"].map(r=>`<button class="link-card" data-nav="cortex://app/${r}">${window.__omni.APPS[r].icon} ${g(window.__omni.APPS[r].nameKey)}</button>`).join("")}</div>
      <h3>${g("Registered worlds")}</h3>
      <div class="link-grid">${s.map(r=>`
        <button class="link-card" data-nav="${r.address}">${We(r.kind)} ${r.name}
        ${r.demo?`<span class="badge demo">${g("DEMO")}</span>`:`<span class="badge local">${g("LOCAL")}</span>`}</button>`).join("")}</div>
      <h3>${g("Network directory")}</h3>
      <div class="link-grid" id="net-dir"><p class="muted small">${g("Loading the shared directory...")}</p></div>
      <p class="muted small">${g("The cortex:// network is live: worlds people publish appear in the shared directory. Yours publish automatically once you create an identity.")}</p>
    </div>`,Dm(n,e)}else if(i.type==="app"){window.__omni.openAddress(t),n.innerHTML=`<div class="pad center"><p class="muted">${g("Opening app\u2026")}</p></div>`;return}else if(i.type==="world"){Xr(i.world.id);let s=i.world;n.innerHTML=`<div class="pad">
      <div class="wp-head"><span class="wp-icon">${We(s.kind)}</span>
        <div><h2>${s.name}</h2><p class="mono small">${s.address}</p></div>
        ${s.demo?`<span class="badge demo">${g("DEMO WORLD")}</span>`:`<span class="badge local">${g("LOCAL \u2014 created on this device")}</span>`}
      </div>
      <p>${s.desc?s.desc:g(s.descKey||"A space in CORTEX.")}</p>
      <p class="muted small">${Pu(s.address)} ${g("visits on this device")}</p>
      <div class="wp-stage">
        <div class="wp-scene" data-kind="${s.kind}"></div>
        <p class="muted small">${g("Preview scene. The full 3D version of this world arrives with World milestones.")}</p>
      </div>
      ${s.demo?`<p class="muted small">${g("Demo world: content is a sample, not a live service.")}</p>`:""}
      <div class="row">
        <button class="cta small" id="wp-open3d">\u{1F30D} ${g("Open in 3D")}</button>
        ${s.demo?"":`<button class="ghost small" id="wp-edit">\u{1F6E0} ${g("Edit in Visual Studio")}</button>`}
      </div>
    </div>`;let r=n.querySelector("#wp-open3d");r&&(r.onclick=()=>{let{openApp:a}=window.__omni.wm;a("world",{params:{world:s.id}})});let o=n.querySelector("#wp-edit");o&&(o.onclick=()=>{let{openApp:a}=window.__omni.wm;a("creator",{params:{edit:s.id}})})}else if(i.type==="user"){let s=i.user;n.innerHTML=`<div class="pad center">
      <div class="id-card">
        <div class="id-avatar">${(s.name||"?")[0].toUpperCase()}</div>
        <h2>${s.name}</h2>
        <p class="mono small">${s.address||t}</p>
        ${(D.get("netkey",null)||{}).handle===s.handle?`<span class="badge net">${g("NETWORK IDENTITY - listed in the CORTEX directory")}</span>
          <p class="muted small">${g("Your handle is registered in the early Network directory. Sign-in across devices comes later.")}</p>`:`<span class="badge local">${g("LOCAL IDENTITY - this device")}</span>
          <p class="muted small">${g("Global identity and presence arrive with Network.")}</p>`}
        <button class="ghost small" id="wp-id">\u{1FAAA} ${g("Open CORTEX ID")}</button>
      </div>
    </div>`,n.querySelector("#wp-id").onclick=()=>window.__omni.wm.openApp("identity")}else if(i.type==="user-missing")return Um(n,t,e);n.querySelectorAll("[data-nav]").forEach(s=>s.onclick=()=>e(s.dataset.nav))}function Dm(n,t){let e=n.querySelector("#net-dir");e&&fs().then(i=>{if(e.isConnected){if(!i){e.innerHTML=`<p class="muted small">${g("The Network is unreachable right now. Local worlds keep working.")}</p>`;return}if(!i.length){e.innerHTML=`<p class="muted small">${g("No published worlds yet. Create an identity and a space to be the first.")}</p>`;return}e.innerHTML=i.map(s=>`
      <button class="link-card" data-nav="${s.address}">${We(s.kind)} ${s.name}
      <span class="badge net">${g("NETWORK")}</span>${s.visits?`<span class="np-time">${s.visits} ${g("visits")}</span>`:""}</button>`).join(""),e.querySelectorAll("[data-nav]").forEach(s=>s.onclick=()=>t(s.dataset.nav))}})}function Nm(n,t,e){let i=t.slice(15).split("/").filter(Boolean);n.innerHTML=`<div class="pad center"><p class="muted">${g("Searching the Network...")}</p><p class="mono small">${sn(t)}</p></div>`,Au(i[0]||"",i[1]||"").then(async s=>{if(!n.isConnected)return;if(!s){n.innerHTML=`<div class="pad center">
        <h2>\u{1F6F0} ${g("Address not found")}</h2>
        <p class="mono">${sn(t)}</p>
        <p class="muted">${g("No world is registered at this address on this device or on the Network.")}</p>
      </div>`;return}let r=await Cu(t);n.isConnected&&(n.innerHTML=`<div class="pad">
      <div class="wp-head"><span class="wp-icon">${We(s.kind)}</span>
        <div><h2>${s.name}</h2><p class="mono small">${s.address}</p></div>
        <span class="badge net">${g("NETWORK WORLD")}</span>
      </div>
      <p>${s.desc||g("A space in CORTEX.")}</p>
      <div class="wp-stage">
        <div class="wp-scene" data-kind="${s.kind}"></div>
        <p class="muted small">${g("Preview scene. The full 3D version of this world arrives with World milestones.")}</p>
      </div>
      <p class="muted small">${g("Published by")} <b>@${s.owner}</b> \xB7 ${r===null?"":r+" "+g("network visits")+" \xB7 "}${g("Read-only in this build: visiting inside shared 3D spaces comes with World milestones.")}</p>
    </div>`)})}function Um(n,t,e){let i=t.slice(14).split("/").filter(Boolean)[0]||"";n.innerHTML=`<div class="pad center"><p class="muted">${g("Searching the Network...")}</p><p class="mono small">${sn(t)}</p></div>`,Tu(i).then(s=>{if(!n.isConnected)return;if(!s){n.innerHTML=`<div class="pad center">
        <h2>\u{1FAAA} ${g("No identity at this address")}</h2>
        <p class="mono">${sn(t)}</p>
        <p class="muted">${g("This handle is not registered on the Network yet.")}</p>
        <button class="cta small" id="mk-id">${g("Create your CORTEX identity")}</button>
      </div>`;let o=n.querySelector("#mk-id");o&&(o.onclick=()=>window.__omni.wm.openApp("identity"));return}let r=s.identity;n.innerHTML=`<div class="pad center">
      <div class="id-card">
        <div class="id-avatar">${(r.name||"?")[0].toUpperCase()}</div>
        <h2>${r.name}</h2>
        <p class="mono small">${r.address}</p>
        <span class="badge net">${g("NETWORK IDENTITY")}</span>
      </div>
      ${s.worlds&&s.worlds.length?`<h3>${g("Published worlds")}</h3>
      <div class="link-grid">${s.worlds.map(o=>`
        <button class="link-card" data-nav="${o.address}">${We(o.kind)} ${o.name}</button>`).join("")}</div>`:""}
    </div>`,n.querySelectorAll("[data-nav]").forEach(o=>o.onclick=()=>e(o.dataset.nav))})}Wt();jt();Wt();var Om='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.85 1.85 0 01-2.6-2.6l7.9-7.9"/></svg>',Fm='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';function Fi({id:n,label:t,accept:e="",multiple:i=!1,icon:s="clip",cls:r="",title:o=""}){let a=s==="plus"?Fm:Om;return`<label class="at-btn ${r}"${o?` title="${o}"`:""}>${a}<span>${t}</span><input type="file" id="${n}"${e?` accept="${e}"`:""}${i?" multiple":""}></label>`}var uh={jpg:"IMG",jpeg:"IMG",png:"IMG",webp:"IMG",gif:"IMG",heic:"IMG",svg:"IMG",bmp:"IMG",pdf:"PDF",txt:"TXT",md:"TXT",json:"JSON",csv:"CSV",html:"HTML",htm:"HTML",m3u:"M3U",m3u8:"M3U",mp3:"AUD",wav:"AUD",m4a:"AUD",ogg:"AUD",mp4:"VID",mkv:"VID",webm:"VID",mov:"VID",zip:"ZIP",apk:"APK",doc:"DOC",docx:"DOC",xls:"XLS",xlsx:"XLS",ppt:"PPT",pptx:"PPT"};function Bm(n="",t=""){let e=(String(n).split(".").pop()||"").toLowerCase();return uh[e]?uh[e]:/^image\//.test(t)?"IMG":/^audio\//.test(t)?"AUD":/^video\//.test(t)?"VID":(e||"FILE").toUpperCase().slice(0,4)}function zm(n){return n==null||!isFinite(n)?"":n<1024?n+" B":n<1048576?(n/1024).toFixed(n<10240?1:0)+" KB":(n/1048576).toFixed(1)+" MB"}var Hm=n=>String(n).replace(/[&<>"]/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[t]);function Bi(n,t,e={}){if(!n)return;let i=[...t||[]].filter(Boolean);if(!i.length)return;hh(n);let s=[];n.innerHTML=i.slice(0,6).map(r=>{let o=r.__url||"";if(!o&&/^image\//.test(r.type||""))try{o=URL.createObjectURL(r),s.push(o)}catch{}return`<span class="at-chip">${o?`<img class="at-th" src="${o}" alt="">`:`<span class="at-th">${Bm(r.name,r.type)}</span>`}<b>${Hm(r.name||"")}</b>${r.size?`<i>${zm(r.size)}</i>`:""}</span>`}).join("")+(i.length>6?`<span class="at-chip"><b>+${i.length-6}</b></span>`:""),n.__urls=s,n.classList.remove("at-out"),clearTimeout(n.__t),n.__t=setTimeout(()=>{n.classList.add("at-out"),hh(n,e.ms||6e3)},e.ms||6e3)}function hh(n,t=0){let e=n&&n.__urls;if(!e||!e.length)return;n.__urls=[];let i=()=>e.forEach(s=>{try{URL.revokeObjectURL(s)}catch{}});t?setTimeout(i,t):i()}var he="/",gs="omni",zn="",Mn=n=>String(n??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),Le=null,uo="",Cl=null;function $m(){return D.get("files",[{id:"root",name:"/",folder:!0,parent:null}])}function vs(n){D.set("files",n)}function fh(n,t){return n.filter(e=>e.parent===t)}function ph(){return cr()?`<div class="row f-tabs"><button class="chip ${gs==="omni"?"cur":""}" data-mode="omni">${g("CORTEX files")}</button><button class="chip ${gs==="device"?"cur":""}" data-mode="device">${g("Device storage")}</button></div>`:""}function Vm(n){return n==null?"":n<1024?n+" B":n<1048576?(n/1024).toFixed(0)+" KB":(n/1048576).toFixed(1)+" MB"}function Wm(n,t){let e=Uu(),i=jr(),s=null;i&&(s=Ou(zn));let r=zn||e,o=zn?zn.split("/").filter(Boolean):[];n.innerHTML=`<div class="files">
    <div class="f-bar">${ph()}</div>
    ${i?`<div class="f-bar"><span class="f-crumbs mono small"></span></div>
      <div class="f-list">${zn?'<button class="f-row" id="f-up">\u21A9 ..</button>':""}
        ${s?s.map((d,u)=>`<button class="f-row" data-i="${u}"><span class="f-ico">${d.dir?"\u25B8":"\xB7"}</span><b></b><span class="muted small f-size"></span></button>`).join("")||`<p class="muted pad">${g("Empty folder.")}</p>`:`<p class="muted pad">${g("Could not read this folder.")}</p>`}
      </div>
      <p class="muted small pad">${g("Read-only browser of device storage. Opening, copying and editing files comes in a later build.")}</p>`:`<div class="pad"><h3>${g("Access to all files")}</h3>
      <p class="muted">${g("To browse your phone storage, CORTEX needs the Android All files access permission. You grant it in Android settings, and you can remove it there at any time.")}</p>
      <button class="cta" id="f-grant">${g("Allow access to all files")}</button></div>`}
  </div>`,n.querySelectorAll("[data-mode]").forEach(d=>d.onclick=()=>{gs=d.dataset.mode,t()});let a=n.querySelector("#f-grant");a&&(a.onclick=()=>dr());let l=n.querySelector(".f-crumbs");l&&(l.textContent=r),s&&n.querySelectorAll(".f-row[data-i]").forEach(d=>{let u=s[+d.dataset.i];d.querySelector("b").textContent=u.name,d.querySelector(".f-size").textContent=u.dir?"":Vm(u.size),d.onclick=()=>{u.dir&&(zn=(zn||e).replace(/\/$/,"")+"/"+u.name,t())}});let c=n.querySelector("#f-up");c&&(c.onclick=()=>{let d=zn.split("/").filter(Boolean);d.pop();let u="/"+d.join("/");zn=u.length<=e.length?"":u,t()})}function mh(n){let t=()=>{if(gs==="device"&&cr())return Wm(n,t);let i=$m(),s=fh(i,he).filter(d=>!uo||d.name.toLowerCase().includes(uo.toLowerCase())).sort((d,u)=>(u.folder?1:0)-(d.folder?1:0)||d.name.localeCompare(u.name)),r=he==="/"?["/"]:["/",...he.split("/").filter(Boolean)];n.innerHTML=`
    <div class="files">
      ${ph()}
      <div class="f-bar">
        <span class="f-crumbs">${r.map((d,u)=>`<button class="crumb" data-i="${u}">${d==="/"?"\u{1F3E0} "+g("Home"):Mn(d)}</button>`).join(" <i>\u203A</i> ")}</span>
        <span class="f-actions">
          <button class="ghost small" id="f-new-folder">\u{1F4C1} ${g("New folder")}</button>
          <button class="ghost small" id="f-new-note">\u{1F4C4} ${g("New note")}</button>
          ${Fi({id:"f-import",label:g("Import"),accept:"",title:g("Import")})}
        </span>
      </div>
      <div class="at-chips" id="f-chips"></div>
      ${Le?`<div class="row f-ask"><input id="f-ask" maxlength="60" placeholder="${Le.kind==="folder"?g("Folder name"):Le.kind==="note"?g("Note name"):g("New name")}" value="${Mn(Le.value||"")}"><button class="cta small" id="f-ask-ok">${g("Save")}</button><button class="ghost small" id="f-ask-x">${g("Cancel")}</button></div>`:""}
      ${fh(i,he).length>4?`<input id="f-q" class="note-q" value="${Mn(uo)}" placeholder="${g("Search files")}">`:""}
      <div class="f-list">
        ${he!=="/"?'<button class="f-row" id="f-up">\u21A9 ..</button>':""}
        ${s.map(d=>`<div class="f-line"><button class="f-row" data-id="${d.id}">
          <span>${d.folder?"\u{1F4C1}":d.bin?"\u{1F4CE}":"\u{1F4C4}"}</span><span class="f-meta" dir="auto"><b>${Mn(d.name)}</b>
          <span class="muted small">${d.folder?"":d.bin?Mn(d.mime||""):Mn((d.content||"").slice(0,40))}</span></span>
        </button><button class="ghost small" data-ren="${d.id}" title="${g("Rename")}">\u270E</button><button class="ghost small" data-rm="${d.id}" title="${g("Delete")}">\u{1F5D1}</button></div>`).join("")||`<p class="muted pad">${g("Empty folder.")}</p>`}
      </div>
      <p class="muted small pad">${g("Stored locally in this browser. CORTEX CLOUD sync is a later milestone.")}</p>
    </div>`,n.querySelectorAll("[data-mode]").forEach(d=>d.onclick=()=>{gs=d.dataset.mode,t()}),n.querySelectorAll(".crumb").forEach(d=>d.onclick=()=>{let u=+d.dataset.i;he=u===0?"/":"/"+r.slice(1,u+1).join("/"),t()}),Le=Le;let o=n.querySelector("#f-up");o&&(o.onclick=()=>{let d=he.split("/").filter(Boolean);d.pop(),he=d.length?"/"+d.join("/"):"/",t()});let a=d=>!i.some(u=>u.parent===he&&u.name.toLowerCase()===d.toLowerCase());n.querySelector("#f-new-folder").onclick=()=>{Le={kind:"folder"},t()},n.querySelector("#f-new-note").onclick=()=>{Le={kind:"note"},t()};let l=n.querySelector("#f-ask");if(l){l.focus();let d=()=>{let u=l.value.trim().replace(/[\/]/g,"-");if(u){if(Le.kind==="folder"){if(!a(u)){l.style.outline="2px solid #ff5b7a";return}i.push({id:"f"+Date.now().toString(36),name:u,folder:!0,parent:he})}else if(Le.kind==="note"){if(u=u.endsWith(".txt")?u:u+".txt",!a(u)){l.style.outline="2px solid #ff5b7a";return}i.push({id:"f"+Date.now().toString(36),name:u,folder:!1,parent:he,content:""})}else{let h=i.find(p=>p.id===Le.id);if(!h)return Le=null,t();if(u!==h.name&&!a(u)){l.style.outline="2px solid #ff5b7a";return}if(h.folder){let p=he==="/"?"/"+h.name:he+"/"+h.name,f=he==="/"?"/"+u:he+"/"+u;i.forEach(y=>{y.parent===p?y.parent=f:y.parent&&y.parent.startsWith(p+"/")&&(y.parent=f+y.parent.slice(p.length))})}h.name=u}Le=null,vs(i),t()}};l.onkeydown=u=>{u.key==="Enter"?d():u.key==="Escape"&&(Le=null,t())},n.querySelector("#f-ask-ok").onclick=d,n.querySelector("#f-ask-x").onclick=()=>{Le=null,t()}}let c=n.querySelector("#f-q");c&&(c.oninput=()=>{uo=c.value;let d=c.selectionStart;t();let u=n.querySelector("#f-q");u.focus(),u.setSelectionRange(d,d)}),n.querySelectorAll("[data-ren]").forEach(d=>d.onclick=()=>{let u=i.find(h=>h.id===d.dataset.ren);Le={kind:"rename",id:u.id,value:u.name},t()}),n.querySelectorAll("[data-rm]").forEach(d=>d.onclick=()=>{let u=i.find(p=>p.id===d.dataset.rm);if(!u)return;if(Cl!==u.id){Cl=u.id,d.textContent=g("Sure?"),d.classList.add("danger");return}Cl=null;let h=he==="/"?"/"+u.name:he+"/"+u.name;vs(i.filter(p=>p.id!==u.id&&(!u.folder||p.parent!==h&&!(p.parent||"").startsWith(h+"/")))),t()}),n.querySelector("#f-import").onchange=d=>{let u=d.target.files[0];if(!u)return;let h=/^text\//.test(u.type)||/\.(txt|md|json|csv|html?|js|css|m3u8?|xml|log)$/i.test(u.name),p=new FileReader;if(!h&&u.size>1048576){alert(g("This file is larger than 1 MB, which is the most that can be stored here."));return}p.onload=()=>{let f={id:"f"+Date.now().toString(36),name:u.name,folder:!1,parent:he};h?f.content=String(p.result).slice(0,2e5):(f.bin=!0,f.mime=u.type||"application/octet-stream",f.data=String(p.result),f.size=u.size),i.push(f);try{vs(i)}catch{i.pop(),alert(g("Not enough storage space to keep this file."));return}t(),Bi(n.querySelector("#f-chips"),[u])},h?p.readAsText(u):p.readAsDataURL(u)},n.querySelectorAll(".f-row[data-id]").forEach(d=>d.onclick=()=>{let u=i.find(h=>h.id===d.dataset.id);u.folder?(he=he==="/"?"/"+u.name:he+"/"+u.name,t()):Gm(u,i,t,n)})};t();let e=()=>{gs==="device"&&n.isConnected&&t()};return document.addEventListener("visibilitychange",()=>{document.hidden||e()}),window.addEventListener("focus",e),t}function Gm(n,t,e,i){if(n.bin){let s=n.mime||"",r=/^image\//.test(s)?`<img class="f-prev" alt="" src="${n.data}">`:/^audio\//.test(s)?`<audio controls src="${n.data}"></audio>`:/^video\//.test(s)?`<video controls playsinline class="f-prev" src="${n.data}"></video>`:`<p class="muted pad">${g("No preview for this file type. You can download it.")}</p>`;i.innerHTML=`<div class="files"><div class="f-bar"><b>\u{1F4CE} ${Mn(n.name)}</b><span class="f-actions"><button class="ghost small" id="n-dl">${g("Download")}</button><button class="danger small" id="n-del">${g("Delete")}</button><button class="ghost small" id="n-back">${g("Back")}</button></span></div><div class="pad center">${r}<p class="muted small">${Mn(s)} \xB7 ${Math.round((n.size||0)/1024)} KB</p></div></div>`,i.querySelector("#n-back").onclick=e,i.querySelector("#n-dl").onclick=()=>{let o=document.createElement("a");o.href=n.data,o.download=n.name,o.click()},i.querySelector("#n-del").onclick=()=>{vs(t.filter(o=>o.id!==n.id)),e()};return}i.innerHTML=`
  <div class="files">
    <div class="f-bar">
      <b>\u{1F4C4} ${Mn(n.name)}</b>
      <span class="f-actions">
        <button class="ghost small" id="n-save">${g("Save")}</button>
        <button class="ghost small" id="n-dl">${g("Download")}</button>
        <button class="danger small" id="n-del">${g("Delete")}</button>
        <button class="ghost small" id="n-back">${g("Back")}</button>
      </span>
    </div>
    <textarea id="n-text" class="n-text" placeholder="${g("Write here")}">${Mn(n.content||"")}</textarea>
  </div>`,i.querySelector("#n-back").onclick=e,i.querySelector("#n-save").onclick=()=>{n.content=i.querySelector("#n-text").value,vs(t),i.querySelector("#n-save").textContent=g("Saved")},i.querySelector("#n-dl").onclick=()=>{let s=new Blob([i.querySelector("#n-text").value],{type:"text/plain"}),r=document.createElement("a");r.href=URL.createObjectURL(s),r.download=n.name,r.click()},i.querySelector("#n-del").onclick=()=>{vs(t.filter(s=>s.id!==n.id)),e()}}Wt();jt();var zi=n=>String(n??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),ho={time:0,list:null};async function qm(){if(Date.now()-ho.time<6e4&&ho.list)return ho.list;let n=await fs();return ho={time:Date.now(),list:n},n}function gh(n){n.innerHTML=`
  <div class="pad">
    <div class="home-search wide">
      <input id="os-input" placeholder="${g("Search this device and the Network")}" autocomplete="off">
    </div>
    <div id="os-recent" class="sr-recent"></div>
    <div id="os-results"></div>
    <div id="os-data"></div>
    <div id="os-net"></div>
    <p class="muted small">${g("Local results come from this device; NETWORK results come from the shared directory.")}</p>
  </div>`;let t=n.querySelector("#os-input"),e=n.querySelector("#os-results"),i=n.querySelector("#os-net"),s=0,r=n.querySelector("#os-recent"),o=n.querySelector("#os-data"),a=()=>{let d=D.get("searchRecent",[]);r.innerHTML=!t.value.trim()&&d.length?`<div class="muted small">${g("Recent searches")} <button class="ghost small" id="sr-clr">${g("Clear")}</button></div><div class="sr-chips">${d.map((h,p)=>`<button class="ghost small" data-r="${p}">${zi(h)}</button>`).join("")}</div>`:"",r.querySelectorAll("[data-r]").forEach(h=>h.onclick=()=>{t.value=d[+h.dataset.r],c()});let u=r.querySelector("#sr-clr");u&&(u.onclick=()=>{D.set("searchRecent",[]),a()})},l=d=>{if(d=d.trim(),d.length<2)return;let u=[d,...D.get("searchRecent",[]).filter(h=>h!==d)].slice(0,6);D.set("searchRecent",u)},c=()=>{let d=t.value.trim().toLowerCase(),u=++s,h=rn(t.value);e.innerHTML=h.map((y,m)=>`
      <button class="sr block" data-i="${m}"><span>${y.icon}</span><b>${zi(y.title)}</b>
      <span class="mono small">${zi(y.address)}</span></button>`).join("")||(d?`<p class="muted">${g("No local results.")}</p>`:""),e.querySelectorAll("[data-i]").forEach(y=>y.onclick=()=>co(h[+y.dataset.i])),i.innerHTML="",a();let p=t.value.trim().toLowerCase(),f=[];p.length>=2&&(D.get("notes",[]).forEach(y=>{String(y.text).toLowerCase().includes(p)&&f.push({app:"notes",icon:"\u{1F4DD}",text:y.text})}),D.get("todos",[]).forEach(y=>{String(y.text).toLowerCase().includes(p)&&f.push({app:"todo",icon:"\u2705",text:y.text})})),o.innerHTML=f.length?`<h3>${g("In your notes and tasks")}</h3>`+f.slice(0,8).map((y,m)=>`<button class="sr block" data-da="${y.app}"><span>${y.icon}</span><b>${zi(String(y.text).slice(0,80))}</b></button>`).join(""):"",o.querySelectorAll("[data-da]").forEach(y=>y.onclick=()=>{l(t.value),Ot(y.dataset.da)}),d.length>=2&&qm().then(y=>{if(u!==s||!y)return;let m=y.filter(v=>v.name.toLowerCase().includes(d)||v.address.includes(d)||(v.desc||"").toLowerCase().includes(d)).slice(0,10);m.length&&(i.innerHTML=`<h3>${g("On the Network")}</h3>`+m.map(v=>`
          <button class="sr block" data-nav="${zi(v.address)}"><span>${We(v.kind)}</span><b>${zi(v.name)}</b>
          <span class="badge net">${g("NETWORK")}</span>
          <span class="mono small">${zi(v.address)}</span></button>`).join(""),i.querySelectorAll("[data-nav]").forEach(v=>v.onclick=()=>window.__omni.openAddress(v.dataset.nav)))})};t.oninput=c,t.onkeydown=d=>{if(d.key==="Enter")if(l(t.value),t.value.trim().startsWith("cortex://"))window.__omni.openAddress(t.value.trim());else{let u=e.querySelector("[data-i]");u&&u.click()}},a(),setTimeout(()=>t.focus(),50)}Wt();var _d="166";var Xm=0,vh=1,Ym=2;var Af=1,Km=2,qn=3,vi=0,Be=1,dn=2,pi=0,Hs=1,yh=2,xh=3,_h=4,Zm=5,Yi=100,Jm=101,jm=102,Qm=103,tg=104,eg=200,ng=201,ig=202,sg=203,oc=204,ac=205,rg=206,og=207,ag=208,lg=209,cg=210,dg=211,ug=212,hg=213,fg=214,pg=0,mg=1,gg=2,Yo=3,vg=4,yg=5,xg=6,_g=7,Tf=0,wg=1,bg=2,mi=0,Sg=1,Mg=2,Eg=3,Ag=4,Tg=5,Cg=6,Rg=7;var Cf=300,Gs=301,qs=302,lc=303,cc=304,Ca=306,dc=1e3,Zi=1001,uc=1002,en=1003,Lg=1004;var fo=1005;var un=1006,Rl=1007;var Ji=1008;var Zn=1009,Rf=1010,Lf=1011,Ar=1012,wd=1013,Qi=1014,Yn=1015,Nr=1016,bd=1017,Sd=1018,Xs=1020,Pf=35902,If=1021,kf=1022,hn=1023,Df=1024,Nf=1025,$s=1026,Ys=1027,Uf=1028,Md=1029,Of=1030,Ed=1031;var Ad=1033,Vo=33776,Wo=33777,Go=33778,qo=33779,hc=35840,fc=35841,pc=35842,mc=35843,gc=36196,vc=37492,yc=37496,xc=37808,_c=37809,wc=37810,bc=37811,Sc=37812,Mc=37813,Ec=37814,Ac=37815,Tc=37816,Cc=37817,Rc=37818,Lc=37819,Pc=37820,Ic=37821,Xo=36492,kc=36494,Dc=36495,Ff=36283,Nc=36284,Uc=36285,Oc=36286;var Ko=2300,Fc=2301,Ll=2302,wh=2400,bh=2401,Sh=2402;var Pg=3200,Ig=3201,Bf=0,kg=1,fi="",En="srgb",_i="srgb-linear",Td="display-p3",Ra="display-p3-linear",Zo="linear",ie="srgb",Jo="rec709",jo="p3";var ys=7680;var Mh=519,Dg=512,Ng=513,Ug=514,zf=515,Og=516,Fg=517,Bg=518,zg=519,Bc=35044;var Eh="300 es",Kn=2e3,Qo=2001,yi=class{addEventListener(t,e){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[t]===void 0&&(i[t]=[]),i[t].indexOf(e)===-1&&i[t].push(e)}hasEventListener(t,e){if(this._listeners===void 0)return!1;let i=this._listeners;return i[t]!==void 0&&i[t].indexOf(e)!==-1}removeEventListener(t,e){if(this._listeners===void 0)return;let s=this._listeners[t];if(s!==void 0){let r=s.indexOf(e);r!==-1&&s.splice(r,1)}}dispatchEvent(t){if(this._listeners===void 0)return;let i=this._listeners[t.type];if(i!==void 0){t.target=this;let s=i.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,t);t.target=null}}},Pe=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"];var Pl=Math.PI/180,zc=180/Math.PI;function gi(){let n=Math.random()*4294967295|0,t=Math.random()*4294967295|0,e=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(Pe[n&255]+Pe[n>>8&255]+Pe[n>>16&255]+Pe[n>>24&255]+"-"+Pe[t&255]+Pe[t>>8&255]+"-"+Pe[t>>16&15|64]+Pe[t>>24&255]+"-"+Pe[e&63|128]+Pe[e>>8&255]+"-"+Pe[e>>16&255]+Pe[e>>24&255]+Pe[i&255]+Pe[i>>8&255]+Pe[i>>16&255]+Pe[i>>24&255]).toLowerCase()}function Fe(n,t,e){return Math.max(t,Math.min(e,n))}function Hg(n,t){return(n%t+t)%t}function Il(n,t,e){return(1-e)*n+e*t}function Tn(n,t){switch(t.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function ne(n,t){switch(t.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}var Pt=class n{constructor(t=0,e=0){n.prototype.isVector2=!0,this.x=t,this.y=e}get width(){return this.x}set width(t){this.x=t}get height(){return this.y}set height(t){this.y=t}set(t,e){return this.x=t,this.y=e,this}setScalar(t){return this.x=t,this.y=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;default:throw new Error("index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y)}copy(t){return this.x=t.x,this.y=t.y,this}add(t){return this.x+=t.x,this.y+=t.y,this}addScalar(t){return this.x+=t,this.y+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this}subScalar(t){return this.x-=t,this.y-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this}multiply(t){return this.x*=t.x,this.y*=t.y,this}multiplyScalar(t){return this.x*=t,this.y*=t,this}divide(t){return this.x/=t.x,this.y/=t.y,this}divideScalar(t){return this.multiplyScalar(1/t)}applyMatrix3(t){let e=this.x,i=this.y,s=t.elements;return this.x=s[0]*e+s[3]*i+s[6],this.y=s[1]*e+s[4]*i+s[7],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this}clamp(t,e){return this.x=Math.max(t.x,Math.min(e.x,this.x)),this.y=Math.max(t.y,Math.min(e.y,this.y)),this}clampScalar(t,e){return this.x=Math.max(t,Math.min(e,this.x)),this.y=Math.max(t,Math.min(e,this.y)),this}clampLength(t,e){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(t,Math.min(e,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(t){return this.x*t.x+this.y*t.y}cross(t){return this.x*t.y-this.y*t.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let i=this.dot(t)/e;return Math.acos(Fe(i,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,i=this.y-t.y;return e*e+i*i}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this}lerpVectors(t,e,i){return this.x=t.x+(e.x-t.x)*i,this.y=t.y+(e.y-t.y)*i,this}equals(t){return t.x===this.x&&t.y===this.y}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this}rotateAround(t,e){let i=Math.cos(e),s=Math.sin(e),r=this.x-t.x,o=this.y-t.y;return this.x=r*i-o*s+t.x,this.y=r*s+o*i+t.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}},Bt=class n{constructor(t,e,i,s,r,o,a,l,c){n.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],t!==void 0&&this.set(t,e,i,s,r,o,a,l,c)}set(t,e,i,s,r,o,a,l,c){let d=this.elements;return d[0]=t,d[1]=s,d[2]=a,d[3]=e,d[4]=r,d[5]=l,d[6]=i,d[7]=o,d[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(t){let e=this.elements,i=t.elements;return e[0]=i[0],e[1]=i[1],e[2]=i[2],e[3]=i[3],e[4]=i[4],e[5]=i[5],e[6]=i[6],e[7]=i[7],e[8]=i[8],this}extractBasis(t,e,i){return t.setFromMatrix3Column(this,0),e.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(t){let e=t.elements;return this.set(e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]),this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let i=t.elements,s=e.elements,r=this.elements,o=i[0],a=i[3],l=i[6],c=i[1],d=i[4],u=i[7],h=i[2],p=i[5],f=i[8],y=s[0],m=s[3],v=s[6],b=s[1],M=s[4],S=s[7],C=s[2],E=s[5],A=s[8];return r[0]=o*y+a*b+l*C,r[3]=o*m+a*M+l*E,r[6]=o*v+a*S+l*A,r[1]=c*y+d*b+u*C,r[4]=c*m+d*M+u*E,r[7]=c*v+d*S+u*A,r[2]=h*y+p*b+f*C,r[5]=h*m+p*M+f*E,r[8]=h*v+p*S+f*A,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[3]*=t,e[6]*=t,e[1]*=t,e[4]*=t,e[7]*=t,e[2]*=t,e[5]*=t,e[8]*=t,this}determinant(){let t=this.elements,e=t[0],i=t[1],s=t[2],r=t[3],o=t[4],a=t[5],l=t[6],c=t[7],d=t[8];return e*o*d-e*a*c-i*r*d+i*a*l+s*r*c-s*o*l}invert(){let t=this.elements,e=t[0],i=t[1],s=t[2],r=t[3],o=t[4],a=t[5],l=t[6],c=t[7],d=t[8],u=d*o-a*c,h=a*l-d*r,p=c*r-o*l,f=e*u+i*h+s*p;if(f===0)return this.set(0,0,0,0,0,0,0,0,0);let y=1/f;return t[0]=u*y,t[1]=(s*c-d*i)*y,t[2]=(a*i-s*o)*y,t[3]=h*y,t[4]=(d*e-s*l)*y,t[5]=(s*r-a*e)*y,t[6]=p*y,t[7]=(i*l-c*e)*y,t[8]=(o*e-i*r)*y,this}transpose(){let t,e=this.elements;return t=e[1],e[1]=e[3],e[3]=t,t=e[2],e[2]=e[6],e[6]=t,t=e[5],e[5]=e[7],e[7]=t,this}getNormalMatrix(t){return this.setFromMatrix4(t).invert().transpose()}transposeIntoArray(t){let e=this.elements;return t[0]=e[0],t[1]=e[3],t[2]=e[6],t[3]=e[1],t[4]=e[4],t[5]=e[7],t[6]=e[2],t[7]=e[5],t[8]=e[8],this}setUvTransform(t,e,i,s,r,o,a){let l=Math.cos(r),c=Math.sin(r);return this.set(i*l,i*c,-i*(l*o+c*a)+o+t,-s*c,s*l,-s*(-c*o+l*a)+a+e,0,0,1),this}scale(t,e){return this.premultiply(kl.makeScale(t,e)),this}rotate(t){return this.premultiply(kl.makeRotation(-t)),this}translate(t,e){return this.premultiply(kl.makeTranslation(t,e)),this}makeTranslation(t,e){return t.isVector2?this.set(1,0,t.x,0,1,t.y,0,0,1):this.set(1,0,t,0,1,e,0,0,1),this}makeRotation(t){let e=Math.cos(t),i=Math.sin(t);return this.set(e,-i,0,i,e,0,0,0,1),this}makeScale(t,e){return this.set(t,0,0,0,e,0,0,0,1),this}equals(t){let e=this.elements,i=t.elements;for(let s=0;s<9;s++)if(e[s]!==i[s])return!1;return!0}fromArray(t,e=0){for(let i=0;i<9;i++)this.elements[i]=t[i+e];return this}toArray(t=[],e=0){let i=this.elements;return t[e]=i[0],t[e+1]=i[1],t[e+2]=i[2],t[e+3]=i[3],t[e+4]=i[4],t[e+5]=i[5],t[e+6]=i[6],t[e+7]=i[7],t[e+8]=i[8],t}clone(){return new this.constructor().fromArray(this.elements)}},kl=new Bt;function Hf(n){for(let t=n.length-1;t>=0;--t)if(n[t]>=65535)return!0;return!1}function ta(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function $g(){let n=ta("canvas");return n.style.display="block",n}var Ah={};function Cd(n){n in Ah||(Ah[n]=!0,console.warn(n))}function Vg(n,t,e){return new Promise(function(i,s){function r(){switch(n.clientWaitSync(t,n.SYNC_FLUSH_COMMANDS_BIT,0)){case n.WAIT_FAILED:s();break;case n.TIMEOUT_EXPIRED:setTimeout(r,e);break;default:i()}}setTimeout(r,e)})}var Th=new Bt().set(.8224621,.177538,0,.0331941,.9668058,0,.0170827,.0723974,.9105199),Ch=new Bt().set(1.2249401,-.2249404,0,-.0420569,1.0420571,0,-.0196376,-.0786361,1.0982735),po={[_i]:{transfer:Zo,primaries:Jo,toReference:n=>n,fromReference:n=>n},[En]:{transfer:ie,primaries:Jo,toReference:n=>n.convertSRGBToLinear(),fromReference:n=>n.convertLinearToSRGB()},[Ra]:{transfer:Zo,primaries:jo,toReference:n=>n.applyMatrix3(Ch),fromReference:n=>n.applyMatrix3(Th)},[Td]:{transfer:ie,primaries:jo,toReference:n=>n.convertSRGBToLinear().applyMatrix3(Ch),fromReference:n=>n.applyMatrix3(Th).convertLinearToSRGB()}},Wg=new Set([_i,Ra]),Qt={enabled:!0,_workingColorSpace:_i,get workingColorSpace(){return this._workingColorSpace},set workingColorSpace(n){if(!Wg.has(n))throw new Error(`Unsupported working color space, "${n}".`);this._workingColorSpace=n},convert:function(n,t,e){if(this.enabled===!1||t===e||!t||!e)return n;let i=po[t].toReference,s=po[e].fromReference;return s(i(n))},fromWorkingColorSpace:function(n,t){return this.convert(n,this._workingColorSpace,t)},toWorkingColorSpace:function(n,t){return this.convert(n,t,this._workingColorSpace)},getPrimaries:function(n){return po[n].primaries},getTransfer:function(n){return n===fi?Zo:po[n].transfer}};function Vs(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function Dl(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var xs,Hc=class{static getDataURL(t){if(/^data:/i.test(t.src)||typeof HTMLCanvasElement>"u")return t.src;let e;if(t instanceof HTMLCanvasElement)e=t;else{xs===void 0&&(xs=ta("canvas")),xs.width=t.width,xs.height=t.height;let i=xs.getContext("2d");t instanceof ImageData?i.putImageData(t,0,0):i.drawImage(t,0,0,t.width,t.height),e=xs}return e.width>2048||e.height>2048?(console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons",t),e.toDataURL("image/jpeg",.6)):e.toDataURL("image/png")}static sRGBToLinear(t){if(typeof HTMLImageElement<"u"&&t instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&t instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&t instanceof ImageBitmap){let e=ta("canvas");e.width=t.width,e.height=t.height;let i=e.getContext("2d");i.drawImage(t,0,0,t.width,t.height);let s=i.getImageData(0,0,t.width,t.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=Vs(r[o]/255)*255;return i.putImageData(s,0,0),e}else if(t.data){let e=t.data.slice(0);for(let i=0;i<e.length;i++)e instanceof Uint8Array||e instanceof Uint8ClampedArray?e[i]=Math.floor(Vs(e[i]/255)*255):e[i]=Vs(e[i]);return{data:e,width:t.width,height:t.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),t}},Gg=0,ea=class{constructor(t=null){this.isSource=!0,Object.defineProperty(this,"id",{value:Gg++}),this.uuid=gi(),this.data=t,this.dataReady=!0,this.version=0}set needsUpdate(t){t===!0&&this.version++}toJSON(t){let e=t===void 0||typeof t=="string";if(!e&&t.images[this.uuid]!==void 0)return t.images[this.uuid];let i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,a=s.length;o<a;o++)s[o].isDataTexture?r.push(Nl(s[o].image)):r.push(Nl(s[o]))}else r=Nl(s);i.url=r}return e||(t.images[this.uuid]=i),i}};function Nl(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?Hc.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}var qg=0,Ye=class n extends yi{constructor(t=n.DEFAULT_IMAGE,e=n.DEFAULT_MAPPING,i=Zi,s=Zi,r=un,o=Ji,a=hn,l=Zn,c=n.DEFAULT_ANISOTROPY,d=fi){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:qg++}),this.uuid=gi(),this.name="",this.source=new ea(t),this.mipmaps=[],this.mapping=e,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=c,this.format=a,this.internalFormat=null,this.type=l,this.offset=new Pt(0,0),this.repeat=new Pt(1,1),this.center=new Pt(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new Bt,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=d,this.userData={},this.version=0,this.onUpdate=null,this.isRenderTargetTexture=!1,this.pmremVersion=0}get image(){return this.source.data}set image(t=null){this.source.data=t}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(t){return this.name=t.name,this.source=t.source,this.mipmaps=t.mipmaps.slice(0),this.mapping=t.mapping,this.channel=t.channel,this.wrapS=t.wrapS,this.wrapT=t.wrapT,this.magFilter=t.magFilter,this.minFilter=t.minFilter,this.anisotropy=t.anisotropy,this.format=t.format,this.internalFormat=t.internalFormat,this.type=t.type,this.offset.copy(t.offset),this.repeat.copy(t.repeat),this.center.copy(t.center),this.rotation=t.rotation,this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrix.copy(t.matrix),this.generateMipmaps=t.generateMipmaps,this.premultiplyAlpha=t.premultiplyAlpha,this.flipY=t.flipY,this.unpackAlignment=t.unpackAlignment,this.colorSpace=t.colorSpace,this.userData=JSON.parse(JSON.stringify(t.userData)),this.needsUpdate=!0,this}toJSON(t){let e=t===void 0||typeof t=="string";if(!e&&t.textures[this.uuid]!==void 0)return t.textures[this.uuid];let i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(t).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),e||(t.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(t){if(this.mapping!==Cf)return t;if(t.applyMatrix3(this.matrix),t.x<0||t.x>1)switch(this.wrapS){case dc:t.x=t.x-Math.floor(t.x);break;case Zi:t.x=t.x<0?0:1;break;case uc:Math.abs(Math.floor(t.x)%2)===1?t.x=Math.ceil(t.x)-t.x:t.x=t.x-Math.floor(t.x);break}if(t.y<0||t.y>1)switch(this.wrapT){case dc:t.y=t.y-Math.floor(t.y);break;case Zi:t.y=t.y<0?0:1;break;case uc:Math.abs(Math.floor(t.y)%2)===1?t.y=Math.ceil(t.y)-t.y:t.y=t.y-Math.floor(t.y);break}return this.flipY&&(t.y=1-t.y),t}set needsUpdate(t){t===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(t){t===!0&&this.pmremVersion++}};Ye.DEFAULT_IMAGE=null;Ye.DEFAULT_MAPPING=Cf;Ye.DEFAULT_ANISOTROPY=1;var we=class n{constructor(t=0,e=0,i=0,s=1){n.prototype.isVector4=!0,this.x=t,this.y=e,this.z=i,this.w=s}get width(){return this.z}set width(t){this.z=t}get height(){return this.w}set height(t){this.w=t}set(t,e,i,s){return this.x=t,this.y=e,this.z=i,this.w=s,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this.w=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setW(t){return this.w=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;case 3:this.w=e;break;default:throw new Error("index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this.w=t.w!==void 0?t.w:1,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this.w+=t.w,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this.w+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this.w=t.w+e.w,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this.w+=t.w*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this.w-=t.w,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this.w-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this.w=t.w-e.w,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this.w*=t.w,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this.w*=t,this}applyMatrix4(t){let e=this.x,i=this.y,s=this.z,r=this.w,o=t.elements;return this.x=o[0]*e+o[4]*i+o[8]*s+o[12]*r,this.y=o[1]*e+o[5]*i+o[9]*s+o[13]*r,this.z=o[2]*e+o[6]*i+o[10]*s+o[14]*r,this.w=o[3]*e+o[7]*i+o[11]*s+o[15]*r,this}divideScalar(t){return this.multiplyScalar(1/t)}setAxisAngleFromQuaternion(t){this.w=2*Math.acos(t.w);let e=Math.sqrt(1-t.w*t.w);return e<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=t.x/e,this.y=t.y/e,this.z=t.z/e),this}setAxisAngleFromRotationMatrix(t){let e,i,s,r,l=t.elements,c=l[0],d=l[4],u=l[8],h=l[1],p=l[5],f=l[9],y=l[2],m=l[6],v=l[10];if(Math.abs(d-h)<.01&&Math.abs(u-y)<.01&&Math.abs(f-m)<.01){if(Math.abs(d+h)<.1&&Math.abs(u+y)<.1&&Math.abs(f+m)<.1&&Math.abs(c+p+v-3)<.1)return this.set(1,0,0,0),this;e=Math.PI;let M=(c+1)/2,S=(p+1)/2,C=(v+1)/2,E=(d+h)/4,A=(u+y)/4,_=(f+m)/4;return M>S&&M>C?M<.01?(i=0,s=.707106781,r=.707106781):(i=Math.sqrt(M),s=E/i,r=A/i):S>C?S<.01?(i=.707106781,s=0,r=.707106781):(s=Math.sqrt(S),i=E/s,r=_/s):C<.01?(i=.707106781,s=.707106781,r=0):(r=Math.sqrt(C),i=A/r,s=_/r),this.set(i,s,r,e),this}let b=Math.sqrt((m-f)*(m-f)+(u-y)*(u-y)+(h-d)*(h-d));return Math.abs(b)<.001&&(b=1),this.x=(m-f)/b,this.y=(u-y)/b,this.z=(h-d)/b,this.w=Math.acos((c+p+v-1)/2),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this.w=e[15],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this.w=Math.min(this.w,t.w),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this.w=Math.max(this.w,t.w),this}clamp(t,e){return this.x=Math.max(t.x,Math.min(e.x,this.x)),this.y=Math.max(t.y,Math.min(e.y,this.y)),this.z=Math.max(t.z,Math.min(e.z,this.z)),this.w=Math.max(t.w,Math.min(e.w,this.w)),this}clampScalar(t,e){return this.x=Math.max(t,Math.min(e,this.x)),this.y=Math.max(t,Math.min(e,this.y)),this.z=Math.max(t,Math.min(e,this.z)),this.w=Math.max(t,Math.min(e,this.w)),this}clampLength(t,e){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(t,Math.min(e,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z+this.w*t.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this.w+=(t.w-this.w)*e,this}lerpVectors(t,e,i){return this.x=t.x+(e.x-t.x)*i,this.y=t.y+(e.y-t.y)*i,this.z=t.z+(e.z-t.z)*i,this.w=t.w+(e.w-t.w)*i,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z&&t.w===this.w}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this.w=t[e+3],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t[e+3]=this.w,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this.w=t.getW(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}},$c=class extends yi{constructor(t=1,e=1,i={}){super(),this.isRenderTarget=!0,this.width=t,this.height=e,this.depth=1,this.scissor=new we(0,0,t,e),this.scissorTest=!1,this.viewport=new we(0,0,t,e);let s={width:t,height:e,depth:1};i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:un,depthBuffer:!0,stencilBuffer:!1,resolveDepthBuffer:!0,resolveStencilBuffer:!0,depthTexture:null,samples:0,count:1},i);let r=new Ye(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace);r.flipY=!1,r.generateMipmaps=i.generateMipmaps,r.internalFormat=i.internalFormat,this.textures=[];let o=i.count;for(let a=0;a<o;a++)this.textures[a]=r.clone(),this.textures[a].isRenderTargetTexture=!0;this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.resolveDepthBuffer=i.resolveDepthBuffer,this.resolveStencilBuffer=i.resolveStencilBuffer,this.depthTexture=i.depthTexture,this.samples=i.samples}get texture(){return this.textures[0]}set texture(t){this.textures[0]=t}setSize(t,e,i=1){if(this.width!==t||this.height!==e||this.depth!==i){this.width=t,this.height=e,this.depth=i;for(let s=0,r=this.textures.length;s<r;s++)this.textures[s].image.width=t,this.textures[s].image.height=e,this.textures[s].image.depth=i;this.dispose()}this.viewport.set(0,0,t,e),this.scissor.set(0,0,t,e)}clone(){return new this.constructor().copy(this)}copy(t){this.width=t.width,this.height=t.height,this.depth=t.depth,this.scissor.copy(t.scissor),this.scissorTest=t.scissorTest,this.viewport.copy(t.viewport),this.textures.length=0;for(let i=0,s=t.textures.length;i<s;i++)this.textures[i]=t.textures[i].clone(),this.textures[i].isRenderTargetTexture=!0;let e=Object.assign({},t.texture.image);return this.texture.source=new ea(e),this.depthBuffer=t.depthBuffer,this.stencilBuffer=t.stencilBuffer,this.resolveDepthBuffer=t.resolveDepthBuffer,this.resolveStencilBuffer=t.resolveStencilBuffer,t.depthTexture!==null&&(this.depthTexture=t.depthTexture.clone()),this.samples=t.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}},Jn=class extends $c{constructor(t=1,e=1,i={}){super(t,e,i),this.isWebGLRenderTarget=!0}},na=class extends Ye{constructor(t=null,e=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:t,width:e,height:i,depth:s},this.magFilter=en,this.minFilter=en,this.wrapR=Zi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}addLayerUpdate(t){this.layerUpdates.add(t)}clearLayerUpdates(){this.layerUpdates.clear()}};var Vc=class extends Ye{constructor(t=null,e=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:t,width:e,height:i,depth:s},this.magFilter=en,this.minFilter=en,this.wrapR=Zi,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var xi=class{constructor(t=0,e=0,i=0,s=1){this.isQuaternion=!0,this._x=t,this._y=e,this._z=i,this._w=s}static slerpFlat(t,e,i,s,r,o,a){let l=i[s+0],c=i[s+1],d=i[s+2],u=i[s+3],h=r[o+0],p=r[o+1],f=r[o+2],y=r[o+3];if(a===0){t[e+0]=l,t[e+1]=c,t[e+2]=d,t[e+3]=u;return}if(a===1){t[e+0]=h,t[e+1]=p,t[e+2]=f,t[e+3]=y;return}if(u!==y||l!==h||c!==p||d!==f){let m=1-a,v=l*h+c*p+d*f+u*y,b=v>=0?1:-1,M=1-v*v;if(M>Number.EPSILON){let C=Math.sqrt(M),E=Math.atan2(C,v*b);m=Math.sin(m*E)/C,a=Math.sin(a*E)/C}let S=a*b;if(l=l*m+h*S,c=c*m+p*S,d=d*m+f*S,u=u*m+y*S,m===1-a){let C=1/Math.sqrt(l*l+c*c+d*d+u*u);l*=C,c*=C,d*=C,u*=C}}t[e]=l,t[e+1]=c,t[e+2]=d,t[e+3]=u}static multiplyQuaternionsFlat(t,e,i,s,r,o){let a=i[s],l=i[s+1],c=i[s+2],d=i[s+3],u=r[o],h=r[o+1],p=r[o+2],f=r[o+3];return t[e]=a*f+d*u+l*p-c*h,t[e+1]=l*f+d*h+c*u-a*p,t[e+2]=c*f+d*p+a*h-l*u,t[e+3]=d*f-a*u-l*h-c*p,t}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get w(){return this._w}set w(t){this._w=t,this._onChangeCallback()}set(t,e,i,s){return this._x=t,this._y=e,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(t){return this._x=t.x,this._y=t.y,this._z=t.z,this._w=t.w,this._onChangeCallback(),this}setFromEuler(t,e=!0){let i=t._x,s=t._y,r=t._z,o=t._order,a=Math.cos,l=Math.sin,c=a(i/2),d=a(s/2),u=a(r/2),h=l(i/2),p=l(s/2),f=l(r/2);switch(o){case"XYZ":this._x=h*d*u+c*p*f,this._y=c*p*u-h*d*f,this._z=c*d*f+h*p*u,this._w=c*d*u-h*p*f;break;case"YXZ":this._x=h*d*u+c*p*f,this._y=c*p*u-h*d*f,this._z=c*d*f-h*p*u,this._w=c*d*u+h*p*f;break;case"ZXY":this._x=h*d*u-c*p*f,this._y=c*p*u+h*d*f,this._z=c*d*f+h*p*u,this._w=c*d*u-h*p*f;break;case"ZYX":this._x=h*d*u-c*p*f,this._y=c*p*u+h*d*f,this._z=c*d*f-h*p*u,this._w=c*d*u+h*p*f;break;case"YZX":this._x=h*d*u+c*p*f,this._y=c*p*u+h*d*f,this._z=c*d*f-h*p*u,this._w=c*d*u-h*p*f;break;case"XZY":this._x=h*d*u-c*p*f,this._y=c*p*u-h*d*f,this._z=c*d*f+h*p*u,this._w=c*d*u+h*p*f;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+o)}return e===!0&&this._onChangeCallback(),this}setFromAxisAngle(t,e){let i=e/2,s=Math.sin(i);return this._x=t.x*s,this._y=t.y*s,this._z=t.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(t){let e=t.elements,i=e[0],s=e[4],r=e[8],o=e[1],a=e[5],l=e[9],c=e[2],d=e[6],u=e[10],h=i+a+u;if(h>0){let p=.5/Math.sqrt(h+1);this._w=.25/p,this._x=(d-l)*p,this._y=(r-c)*p,this._z=(o-s)*p}else if(i>a&&i>u){let p=2*Math.sqrt(1+i-a-u);this._w=(d-l)/p,this._x=.25*p,this._y=(s+o)/p,this._z=(r+c)/p}else if(a>u){let p=2*Math.sqrt(1+a-i-u);this._w=(r-c)/p,this._x=(s+o)/p,this._y=.25*p,this._z=(l+d)/p}else{let p=2*Math.sqrt(1+u-i-a);this._w=(o-s)/p,this._x=(r+c)/p,this._y=(l+d)/p,this._z=.25*p}return this._onChangeCallback(),this}setFromUnitVectors(t,e){let i=t.dot(e)+1;return i<Number.EPSILON?(i=0,Math.abs(t.x)>Math.abs(t.z)?(this._x=-t.y,this._y=t.x,this._z=0,this._w=i):(this._x=0,this._y=-t.z,this._z=t.y,this._w=i)):(this._x=t.y*e.z-t.z*e.y,this._y=t.z*e.x-t.x*e.z,this._z=t.x*e.y-t.y*e.x,this._w=i),this.normalize()}angleTo(t){return 2*Math.acos(Math.abs(Fe(this.dot(t),-1,1)))}rotateTowards(t,e){let i=this.angleTo(t);if(i===0)return this;let s=Math.min(1,e/i);return this.slerp(t,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(t){return this._x*t._x+this._y*t._y+this._z*t._z+this._w*t._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let t=this.length();return t===0?(this._x=0,this._y=0,this._z=0,this._w=1):(t=1/t,this._x=this._x*t,this._y=this._y*t,this._z=this._z*t,this._w=this._w*t),this._onChangeCallback(),this}multiply(t){return this.multiplyQuaternions(this,t)}premultiply(t){return this.multiplyQuaternions(t,this)}multiplyQuaternions(t,e){let i=t._x,s=t._y,r=t._z,o=t._w,a=e._x,l=e._y,c=e._z,d=e._w;return this._x=i*d+o*a+s*c-r*l,this._y=s*d+o*l+r*a-i*c,this._z=r*d+o*c+i*l-s*a,this._w=o*d-i*a-s*l-r*c,this._onChangeCallback(),this}slerp(t,e){if(e===0)return this;if(e===1)return this.copy(t);let i=this._x,s=this._y,r=this._z,o=this._w,a=o*t._w+i*t._x+s*t._y+r*t._z;if(a<0?(this._w=-t._w,this._x=-t._x,this._y=-t._y,this._z=-t._z,a=-a):this.copy(t),a>=1)return this._w=o,this._x=i,this._y=s,this._z=r,this;let l=1-a*a;if(l<=Number.EPSILON){let p=1-e;return this._w=p*o+e*this._w,this._x=p*i+e*this._x,this._y=p*s+e*this._y,this._z=p*r+e*this._z,this.normalize(),this}let c=Math.sqrt(l),d=Math.atan2(c,a),u=Math.sin((1-e)*d)/c,h=Math.sin(e*d)/c;return this._w=o*u+this._w*h,this._x=i*u+this._x*h,this._y=s*u+this._y*h,this._z=r*u+this._z*h,this._onChangeCallback(),this}slerpQuaternions(t,e,i){return this.copy(t).slerp(e,i)}random(){let t=2*Math.PI*Math.random(),e=2*Math.PI*Math.random(),i=Math.random(),s=Math.sqrt(1-i),r=Math.sqrt(i);return this.set(s*Math.sin(t),s*Math.cos(t),r*Math.sin(e),r*Math.cos(e))}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._w===this._w}fromArray(t,e=0){return this._x=t[e],this._y=t[e+1],this._z=t[e+2],this._w=t[e+3],this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._w,t}fromBufferAttribute(t,e){return this._x=t.getX(e),this._y=t.getY(e),this._z=t.getZ(e),this._w=t.getW(e),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},$=class n{constructor(t=0,e=0,i=0){n.prototype.isVector3=!0,this.x=t,this.y=e,this.z=i}set(t,e,i){return i===void 0&&(i=this.z),this.x=t,this.y=e,this.z=i,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;default:throw new Error("index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this}multiplyVectors(t,e){return this.x=t.x*e.x,this.y=t.y*e.y,this.z=t.z*e.z,this}applyEuler(t){return this.applyQuaternion(Rh.setFromEuler(t))}applyAxisAngle(t,e){return this.applyQuaternion(Rh.setFromAxisAngle(t,e))}applyMatrix3(t){let e=this.x,i=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[3]*i+r[6]*s,this.y=r[1]*e+r[4]*i+r[7]*s,this.z=r[2]*e+r[5]*i+r[8]*s,this}applyNormalMatrix(t){return this.applyMatrix3(t).normalize()}applyMatrix4(t){let e=this.x,i=this.y,s=this.z,r=t.elements,o=1/(r[3]*e+r[7]*i+r[11]*s+r[15]);return this.x=(r[0]*e+r[4]*i+r[8]*s+r[12])*o,this.y=(r[1]*e+r[5]*i+r[9]*s+r[13])*o,this.z=(r[2]*e+r[6]*i+r[10]*s+r[14])*o,this}applyQuaternion(t){let e=this.x,i=this.y,s=this.z,r=t.x,o=t.y,a=t.z,l=t.w,c=2*(o*s-a*i),d=2*(a*e-r*s),u=2*(r*i-o*e);return this.x=e+l*c+o*u-a*d,this.y=i+l*d+a*c-r*u,this.z=s+l*u+r*d-o*c,this}project(t){return this.applyMatrix4(t.matrixWorldInverse).applyMatrix4(t.projectionMatrix)}unproject(t){return this.applyMatrix4(t.projectionMatrixInverse).applyMatrix4(t.matrixWorld)}transformDirection(t){let e=this.x,i=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[4]*i+r[8]*s,this.y=r[1]*e+r[5]*i+r[9]*s,this.z=r[2]*e+r[6]*i+r[10]*s,this.normalize()}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this}divideScalar(t){return this.multiplyScalar(1/t)}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this}clamp(t,e){return this.x=Math.max(t.x,Math.min(e.x,this.x)),this.y=Math.max(t.y,Math.min(e.y,this.y)),this.z=Math.max(t.z,Math.min(e.z,this.z)),this}clampScalar(t,e){return this.x=Math.max(t,Math.min(e,this.x)),this.y=Math.max(t,Math.min(e,this.y)),this.z=Math.max(t,Math.min(e,this.z)),this}clampLength(t,e){let i=this.length();return this.divideScalar(i||1).multiplyScalar(Math.max(t,Math.min(e,i)))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this}lerpVectors(t,e,i){return this.x=t.x+(e.x-t.x)*i,this.y=t.y+(e.y-t.y)*i,this.z=t.z+(e.z-t.z)*i,this}cross(t){return this.crossVectors(this,t)}crossVectors(t,e){let i=t.x,s=t.y,r=t.z,o=e.x,a=e.y,l=e.z;return this.x=s*l-r*a,this.y=r*o-i*l,this.z=i*a-s*o,this}projectOnVector(t){let e=t.lengthSq();if(e===0)return this.set(0,0,0);let i=t.dot(this)/e;return this.copy(t).multiplyScalar(i)}projectOnPlane(t){return Ul.copy(this).projectOnVector(t),this.sub(Ul)}reflect(t){return this.sub(Ul.copy(t).multiplyScalar(2*this.dot(t)))}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let i=this.dot(t)/e;return Math.acos(Fe(i,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,i=this.y-t.y,s=this.z-t.z;return e*e+i*i+s*s}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)+Math.abs(this.z-t.z)}setFromSpherical(t){return this.setFromSphericalCoords(t.radius,t.phi,t.theta)}setFromSphericalCoords(t,e,i){let s=Math.sin(e)*t;return this.x=s*Math.sin(i),this.y=Math.cos(e)*t,this.z=s*Math.cos(i),this}setFromCylindrical(t){return this.setFromCylindricalCoords(t.radius,t.theta,t.y)}setFromCylindricalCoords(t,e,i){return this.x=t*Math.sin(e),this.y=i,this.z=t*Math.cos(e),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this}setFromMatrixScale(t){let e=this.setFromMatrixColumn(t,0).length(),i=this.setFromMatrixColumn(t,1).length(),s=this.setFromMatrixColumn(t,2).length();return this.x=e,this.y=i,this.z=s,this}setFromMatrixColumn(t,e){return this.fromArray(t.elements,e*4)}setFromMatrix3Column(t,e){return this.fromArray(t.elements,e*3)}setFromEuler(t){return this.x=t._x,this.y=t._y,this.z=t._z,this}setFromColor(t){return this.x=t.r,this.y=t.g,this.z=t.b,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let t=Math.random()*Math.PI*2,e=Math.random()*2-1,i=Math.sqrt(1-e*e);return this.x=i*Math.cos(t),this.y=e,this.z=i*Math.sin(t),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}},Ul=new $,Rh=new xi,ts=class{constructor(t=new $(1/0,1/0,1/0),e=new $(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=t,this.max=e}set(t,e){return this.min.copy(t),this.max.copy(e),this}setFromArray(t){this.makeEmpty();for(let e=0,i=t.length;e<i;e+=3)this.expandByPoint(an.fromArray(t,e));return this}setFromBufferAttribute(t){this.makeEmpty();for(let e=0,i=t.count;e<i;e++)this.expandByPoint(an.fromBufferAttribute(t,e));return this}setFromPoints(t){this.makeEmpty();for(let e=0,i=t.length;e<i;e++)this.expandByPoint(t[e]);return this}setFromCenterAndSize(t,e){let i=an.copy(e).multiplyScalar(.5);return this.min.copy(t).sub(i),this.max.copy(t).add(i),this}setFromObject(t,e=!1){return this.makeEmpty(),this.expandByObject(t,e)}clone(){return new this.constructor().copy(this)}copy(t){return this.min.copy(t.min),this.max.copy(t.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(t){return this.isEmpty()?t.set(0,0,0):t.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(t){return this.isEmpty()?t.set(0,0,0):t.subVectors(this.max,this.min)}expandByPoint(t){return this.min.min(t),this.max.max(t),this}expandByVector(t){return this.min.sub(t),this.max.add(t),this}expandByScalar(t){return this.min.addScalar(-t),this.max.addScalar(t),this}expandByObject(t,e=!1){t.updateWorldMatrix(!1,!1);let i=t.geometry;if(i!==void 0){let r=i.getAttribute("position");if(e===!0&&r!==void 0&&t.isInstancedMesh!==!0)for(let o=0,a=r.count;o<a;o++)t.isMesh===!0?t.getVertexPosition(o,an):an.fromBufferAttribute(r,o),an.applyMatrix4(t.matrixWorld),this.expandByPoint(an);else t.boundingBox!==void 0?(t.boundingBox===null&&t.computeBoundingBox(),mo.copy(t.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),mo.copy(i.boundingBox)),mo.applyMatrix4(t.matrixWorld),this.union(mo)}let s=t.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],e);return this}containsPoint(t){return!(t.x<this.min.x||t.x>this.max.x||t.y<this.min.y||t.y>this.max.y||t.z<this.min.z||t.z>this.max.z)}containsBox(t){return this.min.x<=t.min.x&&t.max.x<=this.max.x&&this.min.y<=t.min.y&&t.max.y<=this.max.y&&this.min.z<=t.min.z&&t.max.z<=this.max.z}getParameter(t,e){return e.set((t.x-this.min.x)/(this.max.x-this.min.x),(t.y-this.min.y)/(this.max.y-this.min.y),(t.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(t){return!(t.max.x<this.min.x||t.min.x>this.max.x||t.max.y<this.min.y||t.min.y>this.max.y||t.max.z<this.min.z||t.min.z>this.max.z)}intersectsSphere(t){return this.clampPoint(t.center,an),an.distanceToSquared(t.center)<=t.radius*t.radius}intersectsPlane(t){let e,i;return t.normal.x>0?(e=t.normal.x*this.min.x,i=t.normal.x*this.max.x):(e=t.normal.x*this.max.x,i=t.normal.x*this.min.x),t.normal.y>0?(e+=t.normal.y*this.min.y,i+=t.normal.y*this.max.y):(e+=t.normal.y*this.max.y,i+=t.normal.y*this.min.y),t.normal.z>0?(e+=t.normal.z*this.min.z,i+=t.normal.z*this.max.z):(e+=t.normal.z*this.max.z,i+=t.normal.z*this.min.z),e<=-t.constant&&i>=-t.constant}intersectsTriangle(t){if(this.isEmpty())return!1;this.getCenter(gr),go.subVectors(this.max,gr),_s.subVectors(t.a,gr),ws.subVectors(t.b,gr),bs.subVectors(t.c,gr),ai.subVectors(ws,_s),li.subVectors(bs,ws),Hi.subVectors(_s,bs);let e=[0,-ai.z,ai.y,0,-li.z,li.y,0,-Hi.z,Hi.y,ai.z,0,-ai.x,li.z,0,-li.x,Hi.z,0,-Hi.x,-ai.y,ai.x,0,-li.y,li.x,0,-Hi.y,Hi.x,0];return!Ol(e,_s,ws,bs,go)||(e=[1,0,0,0,1,0,0,0,1],!Ol(e,_s,ws,bs,go))?!1:(vo.crossVectors(ai,li),e=[vo.x,vo.y,vo.z],Ol(e,_s,ws,bs,go))}clampPoint(t,e){return e.copy(t).clamp(this.min,this.max)}distanceToPoint(t){return this.clampPoint(t,an).distanceTo(t)}getBoundingSphere(t){return this.isEmpty()?t.makeEmpty():(this.getCenter(t.center),t.radius=this.getSize(an).length()*.5),t}intersect(t){return this.min.max(t.min),this.max.min(t.max),this.isEmpty()&&this.makeEmpty(),this}union(t){return this.min.min(t.min),this.max.max(t.max),this}applyMatrix4(t){return this.isEmpty()?this:(Hn[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(t),Hn[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(t),Hn[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(t),Hn[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(t),Hn[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(t),Hn[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(t),Hn[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(t),Hn[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(t),this.setFromPoints(Hn),this)}translate(t){return this.min.add(t),this.max.add(t),this}equals(t){return t.min.equals(this.min)&&t.max.equals(this.max)}},Hn=[new $,new $,new $,new $,new $,new $,new $,new $],an=new $,mo=new ts,_s=new $,ws=new $,bs=new $,ai=new $,li=new $,Hi=new $,gr=new $,go=new $,vo=new $,$i=new $;function Ol(n,t,e,i,s){for(let r=0,o=n.length-3;r<=o;r+=3){$i.fromArray(n,r);let a=s.x*Math.abs($i.x)+s.y*Math.abs($i.y)+s.z*Math.abs($i.z),l=t.dot($i),c=e.dot($i),d=i.dot($i);if(Math.max(-Math.max(l,c,d),Math.min(l,c,d))>a)return!1}return!0}var Xg=new ts,vr=new $,Fl=new $,es=class{constructor(t=new $,e=-1){this.isSphere=!0,this.center=t,this.radius=e}set(t,e){return this.center.copy(t),this.radius=e,this}setFromPoints(t,e){let i=this.center;e!==void 0?i.copy(e):Xg.setFromPoints(t).getCenter(i);let s=0;for(let r=0,o=t.length;r<o;r++)s=Math.max(s,i.distanceToSquared(t[r]));return this.radius=Math.sqrt(s),this}copy(t){return this.center.copy(t.center),this.radius=t.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(t){return t.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(t){return t.distanceTo(this.center)-this.radius}intersectsSphere(t){let e=this.radius+t.radius;return t.center.distanceToSquared(this.center)<=e*e}intersectsBox(t){return t.intersectsSphere(this)}intersectsPlane(t){return Math.abs(t.distanceToPoint(this.center))<=this.radius}clampPoint(t,e){let i=this.center.distanceToSquared(t);return e.copy(t),i>this.radius*this.radius&&(e.sub(this.center).normalize(),e.multiplyScalar(this.radius).add(this.center)),e}getBoundingBox(t){return this.isEmpty()?(t.makeEmpty(),t):(t.set(this.center,this.center),t.expandByScalar(this.radius),t)}applyMatrix4(t){return this.center.applyMatrix4(t),this.radius=this.radius*t.getMaxScaleOnAxis(),this}translate(t){return this.center.add(t),this}expandByPoint(t){if(this.isEmpty())return this.center.copy(t),this.radius=0,this;vr.subVectors(t,this.center);let e=vr.lengthSq();if(e>this.radius*this.radius){let i=Math.sqrt(e),s=(i-this.radius)*.5;this.center.addScaledVector(vr,s/i),this.radius+=s}return this}union(t){return t.isEmpty()?this:this.isEmpty()?(this.copy(t),this):(this.center.equals(t.center)===!0?this.radius=Math.max(this.radius,t.radius):(Fl.subVectors(t.center,this.center).setLength(t.radius),this.expandByPoint(vr.copy(t.center).add(Fl)),this.expandByPoint(vr.copy(t.center).sub(Fl))),this)}equals(t){return t.center.equals(this.center)&&t.radius===this.radius}clone(){return new this.constructor().copy(this)}},$n=new $,Bl=new $,yo=new $,ci=new $,zl=new $,xo=new $,Hl=new $,Tr=class{constructor(t=new $,e=new $(0,0,-1)){this.origin=t,this.direction=e}set(t,e){return this.origin.copy(t),this.direction.copy(e),this}copy(t){return this.origin.copy(t.origin),this.direction.copy(t.direction),this}at(t,e){return e.copy(this.origin).addScaledVector(this.direction,t)}lookAt(t){return this.direction.copy(t).sub(this.origin).normalize(),this}recast(t){return this.origin.copy(this.at(t,$n)),this}closestPointToPoint(t,e){e.subVectors(t,this.origin);let i=e.dot(this.direction);return i<0?e.copy(this.origin):e.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(t){return Math.sqrt(this.distanceSqToPoint(t))}distanceSqToPoint(t){let e=$n.subVectors(t,this.origin).dot(this.direction);return e<0?this.origin.distanceToSquared(t):($n.copy(this.origin).addScaledVector(this.direction,e),$n.distanceToSquared(t))}distanceSqToSegment(t,e,i,s){Bl.copy(t).add(e).multiplyScalar(.5),yo.copy(e).sub(t).normalize(),ci.copy(this.origin).sub(Bl);let r=t.distanceTo(e)*.5,o=-this.direction.dot(yo),a=ci.dot(this.direction),l=-ci.dot(yo),c=ci.lengthSq(),d=Math.abs(1-o*o),u,h,p,f;if(d>0)if(u=o*l-a,h=o*a-l,f=r*d,u>=0)if(h>=-f)if(h<=f){let y=1/d;u*=y,h*=y,p=u*(u+o*h+2*a)+h*(o*u+h+2*l)+c}else h=r,u=Math.max(0,-(o*h+a)),p=-u*u+h*(h+2*l)+c;else h=-r,u=Math.max(0,-(o*h+a)),p=-u*u+h*(h+2*l)+c;else h<=-f?(u=Math.max(0,-(-o*r+a)),h=u>0?-r:Math.min(Math.max(-r,-l),r),p=-u*u+h*(h+2*l)+c):h<=f?(u=0,h=Math.min(Math.max(-r,-l),r),p=h*(h+2*l)+c):(u=Math.max(0,-(o*r+a)),h=u>0?r:Math.min(Math.max(-r,-l),r),p=-u*u+h*(h+2*l)+c);else h=o>0?-r:r,u=Math.max(0,-(o*h+a)),p=-u*u+h*(h+2*l)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,u),s&&s.copy(Bl).addScaledVector(yo,h),p}intersectSphere(t,e){$n.subVectors(t.center,this.origin);let i=$n.dot(this.direction),s=$n.dot($n)-i*i,r=t.radius*t.radius;if(s>r)return null;let o=Math.sqrt(r-s),a=i-o,l=i+o;return l<0?null:a<0?this.at(l,e):this.at(a,e)}intersectsSphere(t){return this.distanceSqToPoint(t.center)<=t.radius*t.radius}distanceToPlane(t){let e=t.normal.dot(this.direction);if(e===0)return t.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(t.normal)+t.constant)/e;return i>=0?i:null}intersectPlane(t,e){let i=this.distanceToPlane(t);return i===null?null:this.at(i,e)}intersectsPlane(t){let e=t.distanceToPoint(this.origin);return e===0||t.normal.dot(this.direction)*e<0}intersectBox(t,e){let i,s,r,o,a,l,c=1/this.direction.x,d=1/this.direction.y,u=1/this.direction.z,h=this.origin;return c>=0?(i=(t.min.x-h.x)*c,s=(t.max.x-h.x)*c):(i=(t.max.x-h.x)*c,s=(t.min.x-h.x)*c),d>=0?(r=(t.min.y-h.y)*d,o=(t.max.y-h.y)*d):(r=(t.max.y-h.y)*d,o=(t.min.y-h.y)*d),i>o||r>s||((r>i||isNaN(i))&&(i=r),(o<s||isNaN(s))&&(s=o),u>=0?(a=(t.min.z-h.z)*u,l=(t.max.z-h.z)*u):(a=(t.max.z-h.z)*u,l=(t.min.z-h.z)*u),i>l||a>s)||((a>i||i!==i)&&(i=a),(l<s||s!==s)&&(s=l),s<0)?null:this.at(i>=0?i:s,e)}intersectsBox(t){return this.intersectBox(t,$n)!==null}intersectTriangle(t,e,i,s,r){zl.subVectors(e,t),xo.subVectors(i,t),Hl.crossVectors(zl,xo);let o=this.direction.dot(Hl),a;if(o>0){if(s)return null;a=1}else if(o<0)a=-1,o=-o;else return null;ci.subVectors(this.origin,t);let l=a*this.direction.dot(xo.crossVectors(ci,xo));if(l<0)return null;let c=a*this.direction.dot(zl.cross(ci));if(c<0||l+c>o)return null;let d=-a*ci.dot(Hl);return d<0?null:this.at(d/o,r)}applyMatrix4(t){return this.origin.applyMatrix4(t),this.direction.transformDirection(t),this}equals(t){return t.origin.equals(this.origin)&&t.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},ae=class n{constructor(t,e,i,s,r,o,a,l,c,d,u,h,p,f,y,m){n.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],t!==void 0&&this.set(t,e,i,s,r,o,a,l,c,d,u,h,p,f,y,m)}set(t,e,i,s,r,o,a,l,c,d,u,h,p,f,y,m){let v=this.elements;return v[0]=t,v[4]=e,v[8]=i,v[12]=s,v[1]=r,v[5]=o,v[9]=a,v[13]=l,v[2]=c,v[6]=d,v[10]=u,v[14]=h,v[3]=p,v[7]=f,v[11]=y,v[15]=m,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new n().fromArray(this.elements)}copy(t){let e=this.elements,i=t.elements;return e[0]=i[0],e[1]=i[1],e[2]=i[2],e[3]=i[3],e[4]=i[4],e[5]=i[5],e[6]=i[6],e[7]=i[7],e[8]=i[8],e[9]=i[9],e[10]=i[10],e[11]=i[11],e[12]=i[12],e[13]=i[13],e[14]=i[14],e[15]=i[15],this}copyPosition(t){let e=this.elements,i=t.elements;return e[12]=i[12],e[13]=i[13],e[14]=i[14],this}setFromMatrix3(t){let e=t.elements;return this.set(e[0],e[3],e[6],0,e[1],e[4],e[7],0,e[2],e[5],e[8],0,0,0,0,1),this}extractBasis(t,e,i){return t.setFromMatrixColumn(this,0),e.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(t,e,i){return this.set(t.x,e.x,i.x,0,t.y,e.y,i.y,0,t.z,e.z,i.z,0,0,0,0,1),this}extractRotation(t){let e=this.elements,i=t.elements,s=1/Ss.setFromMatrixColumn(t,0).length(),r=1/Ss.setFromMatrixColumn(t,1).length(),o=1/Ss.setFromMatrixColumn(t,2).length();return e[0]=i[0]*s,e[1]=i[1]*s,e[2]=i[2]*s,e[3]=0,e[4]=i[4]*r,e[5]=i[5]*r,e[6]=i[6]*r,e[7]=0,e[8]=i[8]*o,e[9]=i[9]*o,e[10]=i[10]*o,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromEuler(t){let e=this.elements,i=t.x,s=t.y,r=t.z,o=Math.cos(i),a=Math.sin(i),l=Math.cos(s),c=Math.sin(s),d=Math.cos(r),u=Math.sin(r);if(t.order==="XYZ"){let h=o*d,p=o*u,f=a*d,y=a*u;e[0]=l*d,e[4]=-l*u,e[8]=c,e[1]=p+f*c,e[5]=h-y*c,e[9]=-a*l,e[2]=y-h*c,e[6]=f+p*c,e[10]=o*l}else if(t.order==="YXZ"){let h=l*d,p=l*u,f=c*d,y=c*u;e[0]=h+y*a,e[4]=f*a-p,e[8]=o*c,e[1]=o*u,e[5]=o*d,e[9]=-a,e[2]=p*a-f,e[6]=y+h*a,e[10]=o*l}else if(t.order==="ZXY"){let h=l*d,p=l*u,f=c*d,y=c*u;e[0]=h-y*a,e[4]=-o*u,e[8]=f+p*a,e[1]=p+f*a,e[5]=o*d,e[9]=y-h*a,e[2]=-o*c,e[6]=a,e[10]=o*l}else if(t.order==="ZYX"){let h=o*d,p=o*u,f=a*d,y=a*u;e[0]=l*d,e[4]=f*c-p,e[8]=h*c+y,e[1]=l*u,e[5]=y*c+h,e[9]=p*c-f,e[2]=-c,e[6]=a*l,e[10]=o*l}else if(t.order==="YZX"){let h=o*l,p=o*c,f=a*l,y=a*c;e[0]=l*d,e[4]=y-h*u,e[8]=f*u+p,e[1]=u,e[5]=o*d,e[9]=-a*d,e[2]=-c*d,e[6]=p*u+f,e[10]=h-y*u}else if(t.order==="XZY"){let h=o*l,p=o*c,f=a*l,y=a*c;e[0]=l*d,e[4]=-u,e[8]=c*d,e[1]=h*u+y,e[5]=o*d,e[9]=p*u-f,e[2]=f*u-p,e[6]=a*d,e[10]=y*u+h}return e[3]=0,e[7]=0,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromQuaternion(t){return this.compose(Yg,t,Kg)}lookAt(t,e,i){let s=this.elements;return Ge.subVectors(t,e),Ge.lengthSq()===0&&(Ge.z=1),Ge.normalize(),di.crossVectors(i,Ge),di.lengthSq()===0&&(Math.abs(i.z)===1?Ge.x+=1e-4:Ge.z+=1e-4,Ge.normalize(),di.crossVectors(i,Ge)),di.normalize(),_o.crossVectors(Ge,di),s[0]=di.x,s[4]=_o.x,s[8]=Ge.x,s[1]=di.y,s[5]=_o.y,s[9]=Ge.y,s[2]=di.z,s[6]=_o.z,s[10]=Ge.z,this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let i=t.elements,s=e.elements,r=this.elements,o=i[0],a=i[4],l=i[8],c=i[12],d=i[1],u=i[5],h=i[9],p=i[13],f=i[2],y=i[6],m=i[10],v=i[14],b=i[3],M=i[7],S=i[11],C=i[15],E=s[0],A=s[4],_=s[8],x=s[12],w=s[1],L=s[5],U=s[9],O=s[13],F=s[2],P=s[6],B=s[10],G=s[14],I=s[3],J=s[7],Z=s[11],j=s[15];return r[0]=o*E+a*w+l*F+c*I,r[4]=o*A+a*L+l*P+c*J,r[8]=o*_+a*U+l*B+c*Z,r[12]=o*x+a*O+l*G+c*j,r[1]=d*E+u*w+h*F+p*I,r[5]=d*A+u*L+h*P+p*J,r[9]=d*_+u*U+h*B+p*Z,r[13]=d*x+u*O+h*G+p*j,r[2]=f*E+y*w+m*F+v*I,r[6]=f*A+y*L+m*P+v*J,r[10]=f*_+y*U+m*B+v*Z,r[14]=f*x+y*O+m*G+v*j,r[3]=b*E+M*w+S*F+C*I,r[7]=b*A+M*L+S*P+C*J,r[11]=b*_+M*U+S*B+C*Z,r[15]=b*x+M*O+S*G+C*j,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[4]*=t,e[8]*=t,e[12]*=t,e[1]*=t,e[5]*=t,e[9]*=t,e[13]*=t,e[2]*=t,e[6]*=t,e[10]*=t,e[14]*=t,e[3]*=t,e[7]*=t,e[11]*=t,e[15]*=t,this}determinant(){let t=this.elements,e=t[0],i=t[4],s=t[8],r=t[12],o=t[1],a=t[5],l=t[9],c=t[13],d=t[2],u=t[6],h=t[10],p=t[14],f=t[3],y=t[7],m=t[11],v=t[15];return f*(+r*l*u-s*c*u-r*a*h+i*c*h+s*a*p-i*l*p)+y*(+e*l*p-e*c*h+r*o*h-s*o*p+s*c*d-r*l*d)+m*(+e*c*u-e*a*p-r*o*u+i*o*p+r*a*d-i*c*d)+v*(-s*a*d-e*l*u+e*a*h+s*o*u-i*o*h+i*l*d)}transpose(){let t=this.elements,e;return e=t[1],t[1]=t[4],t[4]=e,e=t[2],t[2]=t[8],t[8]=e,e=t[6],t[6]=t[9],t[9]=e,e=t[3],t[3]=t[12],t[12]=e,e=t[7],t[7]=t[13],t[13]=e,e=t[11],t[11]=t[14],t[14]=e,this}setPosition(t,e,i){let s=this.elements;return t.isVector3?(s[12]=t.x,s[13]=t.y,s[14]=t.z):(s[12]=t,s[13]=e,s[14]=i),this}invert(){let t=this.elements,e=t[0],i=t[1],s=t[2],r=t[3],o=t[4],a=t[5],l=t[6],c=t[7],d=t[8],u=t[9],h=t[10],p=t[11],f=t[12],y=t[13],m=t[14],v=t[15],b=u*m*c-y*h*c+y*l*p-a*m*p-u*l*v+a*h*v,M=f*h*c-d*m*c-f*l*p+o*m*p+d*l*v-o*h*v,S=d*y*c-f*u*c+f*a*p-o*y*p-d*a*v+o*u*v,C=f*u*l-d*y*l-f*a*h+o*y*h+d*a*m-o*u*m,E=e*b+i*M+s*S+r*C;if(E===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let A=1/E;return t[0]=b*A,t[1]=(y*h*r-u*m*r-y*s*p+i*m*p+u*s*v-i*h*v)*A,t[2]=(a*m*r-y*l*r+y*s*c-i*m*c-a*s*v+i*l*v)*A,t[3]=(u*l*r-a*h*r-u*s*c+i*h*c+a*s*p-i*l*p)*A,t[4]=M*A,t[5]=(d*m*r-f*h*r+f*s*p-e*m*p-d*s*v+e*h*v)*A,t[6]=(f*l*r-o*m*r-f*s*c+e*m*c+o*s*v-e*l*v)*A,t[7]=(o*h*r-d*l*r+d*s*c-e*h*c-o*s*p+e*l*p)*A,t[8]=S*A,t[9]=(f*u*r-d*y*r-f*i*p+e*y*p+d*i*v-e*u*v)*A,t[10]=(o*y*r-f*a*r+f*i*c-e*y*c-o*i*v+e*a*v)*A,t[11]=(d*a*r-o*u*r-d*i*c+e*u*c+o*i*p-e*a*p)*A,t[12]=C*A,t[13]=(d*y*s-f*u*s+f*i*h-e*y*h-d*i*m+e*u*m)*A,t[14]=(f*a*s-o*y*s-f*i*l+e*y*l+o*i*m-e*a*m)*A,t[15]=(o*u*s-d*a*s+d*i*l-e*u*l-o*i*h+e*a*h)*A,this}scale(t){let e=this.elements,i=t.x,s=t.y,r=t.z;return e[0]*=i,e[4]*=s,e[8]*=r,e[1]*=i,e[5]*=s,e[9]*=r,e[2]*=i,e[6]*=s,e[10]*=r,e[3]*=i,e[7]*=s,e[11]*=r,this}getMaxScaleOnAxis(){let t=this.elements,e=t[0]*t[0]+t[1]*t[1]+t[2]*t[2],i=t[4]*t[4]+t[5]*t[5]+t[6]*t[6],s=t[8]*t[8]+t[9]*t[9]+t[10]*t[10];return Math.sqrt(Math.max(e,i,s))}makeTranslation(t,e,i){return t.isVector3?this.set(1,0,0,t.x,0,1,0,t.y,0,0,1,t.z,0,0,0,1):this.set(1,0,0,t,0,1,0,e,0,0,1,i,0,0,0,1),this}makeRotationX(t){let e=Math.cos(t),i=Math.sin(t);return this.set(1,0,0,0,0,e,-i,0,0,i,e,0,0,0,0,1),this}makeRotationY(t){let e=Math.cos(t),i=Math.sin(t);return this.set(e,0,i,0,0,1,0,0,-i,0,e,0,0,0,0,1),this}makeRotationZ(t){let e=Math.cos(t),i=Math.sin(t);return this.set(e,-i,0,0,i,e,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(t,e){let i=Math.cos(e),s=Math.sin(e),r=1-i,o=t.x,a=t.y,l=t.z,c=r*o,d=r*a;return this.set(c*o+i,c*a-s*l,c*l+s*a,0,c*a+s*l,d*a+i,d*l-s*o,0,c*l-s*a,d*l+s*o,r*l*l+i,0,0,0,0,1),this}makeScale(t,e,i){return this.set(t,0,0,0,0,e,0,0,0,0,i,0,0,0,0,1),this}makeShear(t,e,i,s,r,o){return this.set(1,i,r,0,t,1,o,0,e,s,1,0,0,0,0,1),this}compose(t,e,i){let s=this.elements,r=e._x,o=e._y,a=e._z,l=e._w,c=r+r,d=o+o,u=a+a,h=r*c,p=r*d,f=r*u,y=o*d,m=o*u,v=a*u,b=l*c,M=l*d,S=l*u,C=i.x,E=i.y,A=i.z;return s[0]=(1-(y+v))*C,s[1]=(p+S)*C,s[2]=(f-M)*C,s[3]=0,s[4]=(p-S)*E,s[5]=(1-(h+v))*E,s[6]=(m+b)*E,s[7]=0,s[8]=(f+M)*A,s[9]=(m-b)*A,s[10]=(1-(h+y))*A,s[11]=0,s[12]=t.x,s[13]=t.y,s[14]=t.z,s[15]=1,this}decompose(t,e,i){let s=this.elements,r=Ss.set(s[0],s[1],s[2]).length(),o=Ss.set(s[4],s[5],s[6]).length(),a=Ss.set(s[8],s[9],s[10]).length();this.determinant()<0&&(r=-r),t.x=s[12],t.y=s[13],t.z=s[14],ln.copy(this);let c=1/r,d=1/o,u=1/a;return ln.elements[0]*=c,ln.elements[1]*=c,ln.elements[2]*=c,ln.elements[4]*=d,ln.elements[5]*=d,ln.elements[6]*=d,ln.elements[8]*=u,ln.elements[9]*=u,ln.elements[10]*=u,e.setFromRotationMatrix(ln),i.x=r,i.y=o,i.z=a,this}makePerspective(t,e,i,s,r,o,a=Kn){let l=this.elements,c=2*r/(e-t),d=2*r/(i-s),u=(e+t)/(e-t),h=(i+s)/(i-s),p,f;if(a===Kn)p=-(o+r)/(o-r),f=-2*o*r/(o-r);else if(a===Qo)p=-o/(o-r),f=-o*r/(o-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return l[0]=c,l[4]=0,l[8]=u,l[12]=0,l[1]=0,l[5]=d,l[9]=h,l[13]=0,l[2]=0,l[6]=0,l[10]=p,l[14]=f,l[3]=0,l[7]=0,l[11]=-1,l[15]=0,this}makeOrthographic(t,e,i,s,r,o,a=Kn){let l=this.elements,c=1/(e-t),d=1/(i-s),u=1/(o-r),h=(e+t)*c,p=(i+s)*d,f,y;if(a===Kn)f=(o+r)*u,y=-2*u;else if(a===Qo)f=r*u,y=-1*u;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return l[0]=2*c,l[4]=0,l[8]=0,l[12]=-h,l[1]=0,l[5]=2*d,l[9]=0,l[13]=-p,l[2]=0,l[6]=0,l[10]=y,l[14]=-f,l[3]=0,l[7]=0,l[11]=0,l[15]=1,this}equals(t){let e=this.elements,i=t.elements;for(let s=0;s<16;s++)if(e[s]!==i[s])return!1;return!0}fromArray(t,e=0){for(let i=0;i<16;i++)this.elements[i]=t[i+e];return this}toArray(t=[],e=0){let i=this.elements;return t[e]=i[0],t[e+1]=i[1],t[e+2]=i[2],t[e+3]=i[3],t[e+4]=i[4],t[e+5]=i[5],t[e+6]=i[6],t[e+7]=i[7],t[e+8]=i[8],t[e+9]=i[9],t[e+10]=i[10],t[e+11]=i[11],t[e+12]=i[12],t[e+13]=i[13],t[e+14]=i[14],t[e+15]=i[15],t}},Ss=new $,ln=new ae,Yg=new $(0,0,0),Kg=new $(1,1,1),di=new $,_o=new $,Ge=new $,Lh=new ae,Ph=new xi,Cn=class n{constructor(t=0,e=0,i=0,s=n.DEFAULT_ORDER){this.isEuler=!0,this._x=t,this._y=e,this._z=i,this._order=s}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get order(){return this._order}set order(t){this._order=t,this._onChangeCallback()}set(t,e,i,s=this._order){return this._x=t,this._y=e,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(t){return this._x=t._x,this._y=t._y,this._z=t._z,this._order=t._order,this._onChangeCallback(),this}setFromRotationMatrix(t,e=this._order,i=!0){let s=t.elements,r=s[0],o=s[4],a=s[8],l=s[1],c=s[5],d=s[9],u=s[2],h=s[6],p=s[10];switch(e){case"XYZ":this._y=Math.asin(Fe(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-d,p),this._z=Math.atan2(-o,r)):(this._x=Math.atan2(h,c),this._z=0);break;case"YXZ":this._x=Math.asin(-Fe(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(a,p),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-u,r),this._z=0);break;case"ZXY":this._x=Math.asin(Fe(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(-u,p),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-Fe(u,-1,1)),Math.abs(u)<.9999999?(this._x=Math.atan2(h,p),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(Fe(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-d,c),this._y=Math.atan2(-u,r)):(this._x=0,this._y=Math.atan2(a,p));break;case"XZY":this._z=Math.asin(-Fe(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(h,c),this._y=Math.atan2(a,r)):(this._x=Math.atan2(-d,p),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+e)}return this._order=e,i===!0&&this._onChangeCallback(),this}setFromQuaternion(t,e,i){return Lh.makeRotationFromQuaternion(t),this.setFromRotationMatrix(Lh,e,i)}setFromVector3(t,e=this._order){return this.set(t.x,t.y,t.z,e)}reorder(t){return Ph.setFromEuler(this),this.setFromQuaternion(Ph,t)}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._order===this._order}fromArray(t){return this._x=t[0],this._y=t[1],this._z=t[2],t[3]!==void 0&&(this._order=t[3]),this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._order,t}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};Cn.DEFAULT_ORDER="XYZ";var ia=class{constructor(){this.mask=1}set(t){this.mask=(1<<t|0)>>>0}enable(t){this.mask|=1<<t|0}enableAll(){this.mask=-1}toggle(t){this.mask^=1<<t|0}disable(t){this.mask&=~(1<<t|0)}disableAll(){this.mask=0}test(t){return(this.mask&t.mask)!==0}isEnabled(t){return(this.mask&(1<<t|0))!==0}},Zg=0,Ih=new $,Ms=new xi,Vn=new ae,wo=new $,yr=new $,Jg=new $,jg=new xi,kh=new $(1,0,0),Dh=new $(0,1,0),Nh=new $(0,0,1),Uh={type:"added"},Qg={type:"removed"},Es={type:"childadded",child:null},$l={type:"childremoved",child:null},Ee=class n extends yi{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Zg++}),this.uuid=gi(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let t=new $,e=new Cn,i=new xi,s=new $(1,1,1);function r(){i.setFromEuler(e,!1)}function o(){e.setFromQuaternion(i,void 0,!1)}e._onChange(r),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:t},rotation:{configurable:!0,enumerable:!0,value:e},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new ae},normalMatrix:{value:new Bt}}),this.matrix=new ae,this.matrixWorld=new ae,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new ia,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(t){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(t),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(t){return this.quaternion.premultiply(t),this}setRotationFromAxisAngle(t,e){this.quaternion.setFromAxisAngle(t,e)}setRotationFromEuler(t){this.quaternion.setFromEuler(t,!0)}setRotationFromMatrix(t){this.quaternion.setFromRotationMatrix(t)}setRotationFromQuaternion(t){this.quaternion.copy(t)}rotateOnAxis(t,e){return Ms.setFromAxisAngle(t,e),this.quaternion.multiply(Ms),this}rotateOnWorldAxis(t,e){return Ms.setFromAxisAngle(t,e),this.quaternion.premultiply(Ms),this}rotateX(t){return this.rotateOnAxis(kh,t)}rotateY(t){return this.rotateOnAxis(Dh,t)}rotateZ(t){return this.rotateOnAxis(Nh,t)}translateOnAxis(t,e){return Ih.copy(t).applyQuaternion(this.quaternion),this.position.add(Ih.multiplyScalar(e)),this}translateX(t){return this.translateOnAxis(kh,t)}translateY(t){return this.translateOnAxis(Dh,t)}translateZ(t){return this.translateOnAxis(Nh,t)}localToWorld(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(this.matrixWorld)}worldToLocal(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(Vn.copy(this.matrixWorld).invert())}lookAt(t,e,i){t.isVector3?wo.copy(t):wo.set(t,e,i);let s=this.parent;this.updateWorldMatrix(!0,!1),yr.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Vn.lookAt(yr,wo,this.up):Vn.lookAt(wo,yr,this.up),this.quaternion.setFromRotationMatrix(Vn),s&&(Vn.extractRotation(s.matrixWorld),Ms.setFromRotationMatrix(Vn),this.quaternion.premultiply(Ms.invert()))}add(t){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.add(arguments[e]);return this}return t===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",t),this):(t&&t.isObject3D?(t.removeFromParent(),t.parent=this,this.children.push(t),t.dispatchEvent(Uh),Es.child=t,this.dispatchEvent(Es),Es.child=null):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",t),this)}remove(t){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let e=this.children.indexOf(t);return e!==-1&&(t.parent=null,this.children.splice(e,1),t.dispatchEvent(Qg),$l.child=t,this.dispatchEvent($l),$l.child=null),this}removeFromParent(){let t=this.parent;return t!==null&&t.remove(this),this}clear(){return this.remove(...this.children)}attach(t){return this.updateWorldMatrix(!0,!1),Vn.copy(this.matrixWorld).invert(),t.parent!==null&&(t.parent.updateWorldMatrix(!0,!1),Vn.multiply(t.parent.matrixWorld)),t.applyMatrix4(Vn),t.removeFromParent(),t.parent=this,this.children.push(t),t.updateWorldMatrix(!1,!0),t.dispatchEvent(Uh),Es.child=t,this.dispatchEvent(Es),Es.child=null,this}getObjectById(t){return this.getObjectByProperty("id",t)}getObjectByName(t){return this.getObjectByProperty("name",t)}getObjectByProperty(t,e){if(this[t]===e)return this;for(let i=0,s=this.children.length;i<s;i++){let o=this.children[i].getObjectByProperty(t,e);if(o!==void 0)return o}}getObjectsByProperty(t,e,i=[]){this[t]===e&&i.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(t,e,i);return i}getWorldPosition(t){return this.updateWorldMatrix(!0,!1),t.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(yr,t,Jg),t}getWorldScale(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(yr,jg,t),t}getWorldDirection(t){this.updateWorldMatrix(!0,!1);let e=this.matrixWorld.elements;return t.set(e[8],e[9],e[10]).normalize()}raycast(){}traverse(t){t(this);let e=this.children;for(let i=0,s=e.length;i<s;i++)e[i].traverse(t)}traverseVisible(t){if(this.visible===!1)return;t(this);let e=this.children;for(let i=0,s=e.length;i<s;i++)e[i].traverseVisible(t)}traverseAncestors(t){let e=this.parent;e!==null&&(t(e),e.traverseAncestors(t))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(t){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||t)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,t=!0);let e=this.children;for(let i=0,s=e.length;i<s;i++)e[i].updateMatrixWorld(t)}updateWorldMatrix(t,e){let i=this.parent;if(t===!0&&i!==null&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),e===!0){let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].updateWorldMatrix(!1,!0)}}toJSON(t){let e=t===void 0||typeof t=="string",i={};e&&(t={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(t),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(t)),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function r(a,l){return a[l.uuid]===void 0&&(a[l.uuid]=l.toJSON(t)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(t).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(t).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(t.geometries,this.geometry);let a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){let l=a.shapes;if(Array.isArray(l))for(let c=0,d=l.length;c<d;c++){let u=l[c];r(t.shapes,u)}else r(t.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(t.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let a=[];for(let l=0,c=this.material.length;l<c;l++)a.push(r(t.materials,this.material[l]));s.material=a}else s.material=r(t.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(t).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){let l=this.animations[a];s.animations.push(r(t.animations,l))}}if(e){let a=o(t.geometries),l=o(t.materials),c=o(t.textures),d=o(t.images),u=o(t.shapes),h=o(t.skeletons),p=o(t.animations),f=o(t.nodes);a.length>0&&(i.geometries=a),l.length>0&&(i.materials=l),c.length>0&&(i.textures=c),d.length>0&&(i.images=d),u.length>0&&(i.shapes=u),h.length>0&&(i.skeletons=h),p.length>0&&(i.animations=p),f.length>0&&(i.nodes=f)}return i.object=s,i;function o(a){let l=[];for(let c in a){let d=a[c];delete d.metadata,l.push(d)}return l}}clone(t){return new this.constructor().copy(this,t)}copy(t,e=!0){if(this.name=t.name,this.up.copy(t.up),this.position.copy(t.position),this.rotation.order=t.rotation.order,this.quaternion.copy(t.quaternion),this.scale.copy(t.scale),this.matrix.copy(t.matrix),this.matrixWorld.copy(t.matrixWorld),this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrixWorldAutoUpdate=t.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=t.matrixWorldNeedsUpdate,this.layers.mask=t.layers.mask,this.visible=t.visible,this.castShadow=t.castShadow,this.receiveShadow=t.receiveShadow,this.frustumCulled=t.frustumCulled,this.renderOrder=t.renderOrder,this.animations=t.animations.slice(),this.userData=JSON.parse(JSON.stringify(t.userData)),e===!0)for(let i=0;i<t.children.length;i++){let s=t.children[i];this.add(s.clone())}return this}};Ee.DEFAULT_UP=new $(0,1,0);Ee.DEFAULT_MATRIX_AUTO_UPDATE=!0;Ee.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var cn=new $,Wn=new $,Vl=new $,Gn=new $,As=new $,Ts=new $,Oh=new $,Wl=new $,Gl=new $,ql=new $,ji=class n{constructor(t=new $,e=new $,i=new $){this.a=t,this.b=e,this.c=i}static getNormal(t,e,i,s){s.subVectors(i,e),cn.subVectors(t,e),s.cross(cn);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(t,e,i,s,r){cn.subVectors(s,e),Wn.subVectors(i,e),Vl.subVectors(t,e);let o=cn.dot(cn),a=cn.dot(Wn),l=cn.dot(Vl),c=Wn.dot(Wn),d=Wn.dot(Vl),u=o*c-a*a;if(u===0)return r.set(0,0,0),null;let h=1/u,p=(c*l-a*d)*h,f=(o*d-a*l)*h;return r.set(1-p-f,f,p)}static containsPoint(t,e,i,s){return this.getBarycoord(t,e,i,s,Gn)===null?!1:Gn.x>=0&&Gn.y>=0&&Gn.x+Gn.y<=1}static getInterpolation(t,e,i,s,r,o,a,l){return this.getBarycoord(t,e,i,s,Gn)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,Gn.x),l.addScaledVector(o,Gn.y),l.addScaledVector(a,Gn.z),l)}static isFrontFacing(t,e,i,s){return cn.subVectors(i,e),Wn.subVectors(t,e),cn.cross(Wn).dot(s)<0}set(t,e,i){return this.a.copy(t),this.b.copy(e),this.c.copy(i),this}setFromPointsAndIndices(t,e,i,s){return this.a.copy(t[e]),this.b.copy(t[i]),this.c.copy(t[s]),this}setFromAttributeAndIndices(t,e,i,s){return this.a.fromBufferAttribute(t,e),this.b.fromBufferAttribute(t,i),this.c.fromBufferAttribute(t,s),this}clone(){return new this.constructor().copy(this)}copy(t){return this.a.copy(t.a),this.b.copy(t.b),this.c.copy(t.c),this}getArea(){return cn.subVectors(this.c,this.b),Wn.subVectors(this.a,this.b),cn.cross(Wn).length()*.5}getMidpoint(t){return t.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(t){return n.getNormal(this.a,this.b,this.c,t)}getPlane(t){return t.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(t,e){return n.getBarycoord(t,this.a,this.b,this.c,e)}getInterpolation(t,e,i,s,r){return n.getInterpolation(t,this.a,this.b,this.c,e,i,s,r)}containsPoint(t){return n.containsPoint(t,this.a,this.b,this.c)}isFrontFacing(t){return n.isFrontFacing(this.a,this.b,this.c,t)}intersectsBox(t){return t.intersectsTriangle(this)}closestPointToPoint(t,e){let i=this.a,s=this.b,r=this.c,o,a;As.subVectors(s,i),Ts.subVectors(r,i),Wl.subVectors(t,i);let l=As.dot(Wl),c=Ts.dot(Wl);if(l<=0&&c<=0)return e.copy(i);Gl.subVectors(t,s);let d=As.dot(Gl),u=Ts.dot(Gl);if(d>=0&&u<=d)return e.copy(s);let h=l*u-d*c;if(h<=0&&l>=0&&d<=0)return o=l/(l-d),e.copy(i).addScaledVector(As,o);ql.subVectors(t,r);let p=As.dot(ql),f=Ts.dot(ql);if(f>=0&&p<=f)return e.copy(r);let y=p*c-l*f;if(y<=0&&c>=0&&f<=0)return a=c/(c-f),e.copy(i).addScaledVector(Ts,a);let m=d*f-p*u;if(m<=0&&u-d>=0&&p-f>=0)return Oh.subVectors(r,s),a=(u-d)/(u-d+(p-f)),e.copy(s).addScaledVector(Oh,a);let v=1/(m+y+h);return o=y*v,a=h*v,e.copy(i).addScaledVector(As,o).addScaledVector(Ts,a)}equals(t){return t.a.equals(this.a)&&t.b.equals(this.b)&&t.c.equals(this.c)}},$f={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},ui={h:0,s:0,l:0},bo={h:0,s:0,l:0};function Xl(n,t,e){return e<0&&(e+=1),e>1&&(e-=1),e<1/6?n+(t-n)*6*e:e<1/2?t:e<2/3?n+(t-n)*6*(2/3-e):n}var Lt=class{constructor(t,e,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(t,e,i)}set(t,e,i){if(e===void 0&&i===void 0){let s=t;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(t,e,i);return this}setScalar(t){return this.r=t,this.g=t,this.b=t,this}setHex(t,e=En){return t=Math.floor(t),this.r=(t>>16&255)/255,this.g=(t>>8&255)/255,this.b=(t&255)/255,Qt.toWorkingColorSpace(this,e),this}setRGB(t,e,i,s=Qt.workingColorSpace){return this.r=t,this.g=e,this.b=i,Qt.toWorkingColorSpace(this,s),this}setHSL(t,e,i,s=Qt.workingColorSpace){if(t=Hg(t,1),e=Fe(e,0,1),i=Fe(i,0,1),e===0)this.r=this.g=this.b=i;else{let r=i<=.5?i*(1+e):i+e-i*e,o=2*i-r;this.r=Xl(o,r,t+1/3),this.g=Xl(o,r,t),this.b=Xl(o,r,t-1/3)}return Qt.toWorkingColorSpace(this,s),this}setStyle(t,e=En){function i(r){r!==void 0&&parseFloat(r)<1&&console.warn("THREE.Color: Alpha component of "+t+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(t)){let r,o=s[1],a=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,e);if(r=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setRGB(Math.min(100,parseInt(r[1],10))/100,Math.min(100,parseInt(r[2],10))/100,Math.min(100,parseInt(r[3],10))/100,e);break;case"hsl":case"hsla":if(r=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,e);break;default:console.warn("THREE.Color: Unknown color model "+t)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(t)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,e);if(o===6)return this.setHex(parseInt(r,16),e);console.warn("THREE.Color: Invalid hex color "+t)}else if(t&&t.length>0)return this.setColorName(t,e);return this}setColorName(t,e=En){let i=$f[t.toLowerCase()];return i!==void 0?this.setHex(i,e):console.warn("THREE.Color: Unknown color "+t),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(t){return this.r=t.r,this.g=t.g,this.b=t.b,this}copySRGBToLinear(t){return this.r=Vs(t.r),this.g=Vs(t.g),this.b=Vs(t.b),this}copyLinearToSRGB(t){return this.r=Dl(t.r),this.g=Dl(t.g),this.b=Dl(t.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(t=En){return Qt.fromWorkingColorSpace(Ie.copy(this),t),Math.round(Fe(Ie.r*255,0,255))*65536+Math.round(Fe(Ie.g*255,0,255))*256+Math.round(Fe(Ie.b*255,0,255))}getHexString(t=En){return("000000"+this.getHex(t).toString(16)).slice(-6)}getHSL(t,e=Qt.workingColorSpace){Qt.fromWorkingColorSpace(Ie.copy(this),e);let i=Ie.r,s=Ie.g,r=Ie.b,o=Math.max(i,s,r),a=Math.min(i,s,r),l,c,d=(a+o)/2;if(a===o)l=0,c=0;else{let u=o-a;switch(c=d<=.5?u/(o+a):u/(2-o-a),o){case i:l=(s-r)/u+(s<r?6:0);break;case s:l=(r-i)/u+2;break;case r:l=(i-s)/u+4;break}l/=6}return t.h=l,t.s=c,t.l=d,t}getRGB(t,e=Qt.workingColorSpace){return Qt.fromWorkingColorSpace(Ie.copy(this),e),t.r=Ie.r,t.g=Ie.g,t.b=Ie.b,t}getStyle(t=En){Qt.fromWorkingColorSpace(Ie.copy(this),t);let e=Ie.r,i=Ie.g,s=Ie.b;return t!==En?`color(${t} ${e.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(e*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(t,e,i){return this.getHSL(ui),this.setHSL(ui.h+t,ui.s+e,ui.l+i)}add(t){return this.r+=t.r,this.g+=t.g,this.b+=t.b,this}addColors(t,e){return this.r=t.r+e.r,this.g=t.g+e.g,this.b=t.b+e.b,this}addScalar(t){return this.r+=t,this.g+=t,this.b+=t,this}sub(t){return this.r=Math.max(0,this.r-t.r),this.g=Math.max(0,this.g-t.g),this.b=Math.max(0,this.b-t.b),this}multiply(t){return this.r*=t.r,this.g*=t.g,this.b*=t.b,this}multiplyScalar(t){return this.r*=t,this.g*=t,this.b*=t,this}lerp(t,e){return this.r+=(t.r-this.r)*e,this.g+=(t.g-this.g)*e,this.b+=(t.b-this.b)*e,this}lerpColors(t,e,i){return this.r=t.r+(e.r-t.r)*i,this.g=t.g+(e.g-t.g)*i,this.b=t.b+(e.b-t.b)*i,this}lerpHSL(t,e){this.getHSL(ui),t.getHSL(bo);let i=Il(ui.h,bo.h,e),s=Il(ui.s,bo.s,e),r=Il(ui.l,bo.l,e);return this.setHSL(i,s,r),this}setFromVector3(t){return this.r=t.x,this.g=t.y,this.b=t.z,this}applyMatrix3(t){let e=this.r,i=this.g,s=this.b,r=t.elements;return this.r=r[0]*e+r[3]*i+r[6]*s,this.g=r[1]*e+r[4]*i+r[7]*s,this.b=r[2]*e+r[5]*i+r[8]*s,this}equals(t){return t.r===this.r&&t.g===this.g&&t.b===this.b}fromArray(t,e=0){return this.r=t[e],this.g=t[e+1],this.b=t[e+2],this}toArray(t=[],e=0){return t[e]=this.r,t[e+1]=this.g,t[e+2]=this.b,t}fromBufferAttribute(t,e){return this.r=t.getX(e),this.g=t.getY(e),this.b=t.getZ(e),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},Ie=new Lt;Lt.NAMES=$f;var tv=0,Rn=class extends yi{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:tv++}),this.uuid=gi(),this.name="",this.type="Material",this.blending=Hs,this.side=vi,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=oc,this.blendDst=ac,this.blendEquation=Yi,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new Lt(0,0,0),this.blendAlpha=0,this.depthFunc=Yo,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=Mh,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ys,this.stencilZFail=ys,this.stencilZPass=ys,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(t){this._alphaTest>0!=t>0&&this.version++,this._alphaTest=t}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(t){if(t!==void 0)for(let e in t){let i=t[e];if(i===void 0){console.warn(`THREE.Material: parameter '${e}' has value of undefined.`);continue}let s=this[e];if(s===void 0){console.warn(`THREE.Material: '${e}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[e]=i}}toJSON(t){let e=t===void 0||typeof t=="string";e&&(t={textures:{},images:{}});let i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(t).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(t).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(t).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.dispersion!==void 0&&(i.dispersion=this.dispersion),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(t).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(t).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(t).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(t).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(t).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(t).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(t).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(t).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(t).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(t).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(t).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(t).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(t).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(t).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(t).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(t).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(t).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(t).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapRotation!==void 0&&(i.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(t).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(t).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(t).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==Hs&&(i.blending=this.blending),this.side!==vi&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==oc&&(i.blendSrc=this.blendSrc),this.blendDst!==ac&&(i.blendDst=this.blendDst),this.blendEquation!==Yi&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==Yo&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==Mh&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==ys&&(i.stencilFail=this.stencilFail),this.stencilZFail!==ys&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==ys&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(r){let o=[];for(let a in r){let l=r[a];delete l.metadata,o.push(l)}return o}if(e){let r=s(t.textures),o=s(t.images);r.length>0&&(i.textures=r),o.length>0&&(i.images=o)}return i}clone(){return new this.constructor().copy(this)}copy(t){this.name=t.name,this.blending=t.blending,this.side=t.side,this.vertexColors=t.vertexColors,this.opacity=t.opacity,this.transparent=t.transparent,this.blendSrc=t.blendSrc,this.blendDst=t.blendDst,this.blendEquation=t.blendEquation,this.blendSrcAlpha=t.blendSrcAlpha,this.blendDstAlpha=t.blendDstAlpha,this.blendEquationAlpha=t.blendEquationAlpha,this.blendColor.copy(t.blendColor),this.blendAlpha=t.blendAlpha,this.depthFunc=t.depthFunc,this.depthTest=t.depthTest,this.depthWrite=t.depthWrite,this.stencilWriteMask=t.stencilWriteMask,this.stencilFunc=t.stencilFunc,this.stencilRef=t.stencilRef,this.stencilFuncMask=t.stencilFuncMask,this.stencilFail=t.stencilFail,this.stencilZFail=t.stencilZFail,this.stencilZPass=t.stencilZPass,this.stencilWrite=t.stencilWrite;let e=t.clippingPlanes,i=null;if(e!==null){let s=e.length;i=new Array(s);for(let r=0;r!==s;++r)i[r]=e[r].clone()}return this.clippingPlanes=i,this.clipIntersection=t.clipIntersection,this.clipShadows=t.clipShadows,this.shadowSide=t.shadowSide,this.colorWrite=t.colorWrite,this.precision=t.precision,this.polygonOffset=t.polygonOffset,this.polygonOffsetFactor=t.polygonOffsetFactor,this.polygonOffsetUnits=t.polygonOffsetUnits,this.dithering=t.dithering,this.alphaTest=t.alphaTest,this.alphaHash=t.alphaHash,this.alphaToCoverage=t.alphaToCoverage,this.premultipliedAlpha=t.premultipliedAlpha,this.forceSinglePass=t.forceSinglePass,this.visible=t.visible,this.toneMapped=t.toneMapped,this.userData=JSON.parse(JSON.stringify(t.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(t){t===!0&&this.version++}onBuild(){console.warn("Material: onBuild() has been removed.")}onBeforeRender(){console.warn("Material: onBeforeRender() has been removed.")}},sa=class extends Rn{constructor(t){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new Lt(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Cn,this.combine=Tf,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.specularMap=t.specularMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.combine=t.combine,this.reflectivity=t.reflectivity,this.refractionRatio=t.refractionRatio,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.fog=t.fog,this}};var xe=new $,So=new Pt,Xe=class{constructor(t,e,i=!1){if(Array.isArray(t))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,this.name="",this.array=t,this.itemSize=e,this.count=t!==void 0?t.length/e:0,this.normalized=i,this.usage=Bc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.gpuType=Yn,this.version=0}onUploadCallback(){}set needsUpdate(t){t===!0&&this.version++}get updateRange(){return Cd("THREE.BufferAttribute: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.name=t.name,this.array=new t.array.constructor(t.array),this.itemSize=t.itemSize,this.count=t.count,this.normalized=t.normalized,this.usage=t.usage,this.gpuType=t.gpuType,this}copyAt(t,e,i){t*=this.itemSize,i*=e.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[t+s]=e.array[i+s];return this}copyArray(t){return this.array.set(t),this}applyMatrix3(t){if(this.itemSize===2)for(let e=0,i=this.count;e<i;e++)So.fromBufferAttribute(this,e),So.applyMatrix3(t),this.setXY(e,So.x,So.y);else if(this.itemSize===3)for(let e=0,i=this.count;e<i;e++)xe.fromBufferAttribute(this,e),xe.applyMatrix3(t),this.setXYZ(e,xe.x,xe.y,xe.z);return this}applyMatrix4(t){for(let e=0,i=this.count;e<i;e++)xe.fromBufferAttribute(this,e),xe.applyMatrix4(t),this.setXYZ(e,xe.x,xe.y,xe.z);return this}applyNormalMatrix(t){for(let e=0,i=this.count;e<i;e++)xe.fromBufferAttribute(this,e),xe.applyNormalMatrix(t),this.setXYZ(e,xe.x,xe.y,xe.z);return this}transformDirection(t){for(let e=0,i=this.count;e<i;e++)xe.fromBufferAttribute(this,e),xe.transformDirection(t),this.setXYZ(e,xe.x,xe.y,xe.z);return this}set(t,e=0){return this.array.set(t,e),this}getComponent(t,e){let i=this.array[t*this.itemSize+e];return this.normalized&&(i=Tn(i,this.array)),i}setComponent(t,e,i){return this.normalized&&(i=ne(i,this.array)),this.array[t*this.itemSize+e]=i,this}getX(t){let e=this.array[t*this.itemSize];return this.normalized&&(e=Tn(e,this.array)),e}setX(t,e){return this.normalized&&(e=ne(e,this.array)),this.array[t*this.itemSize]=e,this}getY(t){let e=this.array[t*this.itemSize+1];return this.normalized&&(e=Tn(e,this.array)),e}setY(t,e){return this.normalized&&(e=ne(e,this.array)),this.array[t*this.itemSize+1]=e,this}getZ(t){let e=this.array[t*this.itemSize+2];return this.normalized&&(e=Tn(e,this.array)),e}setZ(t,e){return this.normalized&&(e=ne(e,this.array)),this.array[t*this.itemSize+2]=e,this}getW(t){let e=this.array[t*this.itemSize+3];return this.normalized&&(e=Tn(e,this.array)),e}setW(t,e){return this.normalized&&(e=ne(e,this.array)),this.array[t*this.itemSize+3]=e,this}setXY(t,e,i){return t*=this.itemSize,this.normalized&&(e=ne(e,this.array),i=ne(i,this.array)),this.array[t+0]=e,this.array[t+1]=i,this}setXYZ(t,e,i,s){return t*=this.itemSize,this.normalized&&(e=ne(e,this.array),i=ne(i,this.array),s=ne(s,this.array)),this.array[t+0]=e,this.array[t+1]=i,this.array[t+2]=s,this}setXYZW(t,e,i,s,r){return t*=this.itemSize,this.normalized&&(e=ne(e,this.array),i=ne(i,this.array),s=ne(s,this.array),r=ne(r,this.array)),this.array[t+0]=e,this.array[t+1]=i,this.array[t+2]=s,this.array[t+3]=r,this}onUpload(t){return this.onUploadCallback=t,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let t={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(t.name=this.name),this.usage!==Bc&&(t.usage=this.usage),t}};var ra=class extends Xe{constructor(t,e,i){super(new Uint16Array(t),e,i)}};var oa=class extends Xe{constructor(t,e,i){super(new Uint32Array(t),e,i)}};var Zt=class extends Xe{constructor(t,e,i){super(new Float32Array(t),e,i)}},ev=0,tn=new ae,Yl=new Ee,Cs=new $,qe=new ts,xr=new ts,Me=new $,Ae=class n extends yi{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:ev++}),this.uuid=gi(),this.name="",this.type="BufferGeometry",this.index=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(t){return Array.isArray(t)?this.index=new(Hf(t)?oa:ra)(t,1):this.index=t,this}getAttribute(t){return this.attributes[t]}setAttribute(t,e){return this.attributes[t]=e,this}deleteAttribute(t){return delete this.attributes[t],this}hasAttribute(t){return this.attributes[t]!==void 0}addGroup(t,e,i=0){this.groups.push({start:t,count:e,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(t,e){this.drawRange.start=t,this.drawRange.count=e}applyMatrix4(t){let e=this.attributes.position;e!==void 0&&(e.applyMatrix4(t),e.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let r=new Bt().getNormalMatrix(t);i.applyNormalMatrix(r),i.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(t),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(t){return tn.makeRotationFromQuaternion(t),this.applyMatrix4(tn),this}rotateX(t){return tn.makeRotationX(t),this.applyMatrix4(tn),this}rotateY(t){return tn.makeRotationY(t),this.applyMatrix4(tn),this}rotateZ(t){return tn.makeRotationZ(t),this.applyMatrix4(tn),this}translate(t,e,i){return tn.makeTranslation(t,e,i),this.applyMatrix4(tn),this}scale(t,e,i){return tn.makeScale(t,e,i),this.applyMatrix4(tn),this}lookAt(t){return Yl.lookAt(t),Yl.updateMatrix(),this.applyMatrix4(Yl.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Cs).negate(),this.translate(Cs.x,Cs.y,Cs.z),this}setFromPoints(t){let e=[];for(let i=0,s=t.length;i<s;i++){let r=t[i];e.push(r.x,r.y,r.z||0)}return this.setAttribute("position",new Zt(e,3)),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new ts);let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new $(-1/0,-1/0,-1/0),new $(1/0,1/0,1/0));return}if(t!==void 0){if(this.boundingBox.setFromBufferAttribute(t),e)for(let i=0,s=e.length;i<s;i++){let r=e[i];qe.setFromBufferAttribute(r),this.morphTargetsRelative?(Me.addVectors(this.boundingBox.min,qe.min),this.boundingBox.expandByPoint(Me),Me.addVectors(this.boundingBox.max,qe.max),this.boundingBox.expandByPoint(Me)):(this.boundingBox.expandByPoint(qe.min),this.boundingBox.expandByPoint(qe.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new es);let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new $,1/0);return}if(t){let i=this.boundingSphere.center;if(qe.setFromBufferAttribute(t),e)for(let r=0,o=e.length;r<o;r++){let a=e[r];xr.setFromBufferAttribute(a),this.morphTargetsRelative?(Me.addVectors(qe.min,xr.min),qe.expandByPoint(Me),Me.addVectors(qe.max,xr.max),qe.expandByPoint(Me)):(qe.expandByPoint(xr.min),qe.expandByPoint(xr.max))}qe.getCenter(i);let s=0;for(let r=0,o=t.count;r<o;r++)Me.fromBufferAttribute(t,r),s=Math.max(s,i.distanceToSquared(Me));if(e)for(let r=0,o=e.length;r<o;r++){let a=e[r],l=this.morphTargetsRelative;for(let c=0,d=a.count;c<d;c++)Me.fromBufferAttribute(a,c),l&&(Cs.fromBufferAttribute(t,c),Me.add(Cs)),s=Math.max(s,i.distanceToSquared(Me))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let t=this.index,e=this.attributes;if(t===null||e.position===void 0||e.normal===void 0||e.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=e.position,s=e.normal,r=e.uv;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new Xe(new Float32Array(4*i.count),4));let o=this.getAttribute("tangent"),a=[],l=[];for(let _=0;_<i.count;_++)a[_]=new $,l[_]=new $;let c=new $,d=new $,u=new $,h=new Pt,p=new Pt,f=new Pt,y=new $,m=new $;function v(_,x,w){c.fromBufferAttribute(i,_),d.fromBufferAttribute(i,x),u.fromBufferAttribute(i,w),h.fromBufferAttribute(r,_),p.fromBufferAttribute(r,x),f.fromBufferAttribute(r,w),d.sub(c),u.sub(c),p.sub(h),f.sub(h);let L=1/(p.x*f.y-f.x*p.y);isFinite(L)&&(y.copy(d).multiplyScalar(f.y).addScaledVector(u,-p.y).multiplyScalar(L),m.copy(u).multiplyScalar(p.x).addScaledVector(d,-f.x).multiplyScalar(L),a[_].add(y),a[x].add(y),a[w].add(y),l[_].add(m),l[x].add(m),l[w].add(m))}let b=this.groups;b.length===0&&(b=[{start:0,count:t.count}]);for(let _=0,x=b.length;_<x;++_){let w=b[_],L=w.start,U=w.count;for(let O=L,F=L+U;O<F;O+=3)v(t.getX(O+0),t.getX(O+1),t.getX(O+2))}let M=new $,S=new $,C=new $,E=new $;function A(_){C.fromBufferAttribute(s,_),E.copy(C);let x=a[_];M.copy(x),M.sub(C.multiplyScalar(C.dot(x))).normalize(),S.crossVectors(E,x);let L=S.dot(l[_])<0?-1:1;o.setXYZW(_,M.x,M.y,M.z,L)}for(let _=0,x=b.length;_<x;++_){let w=b[_],L=w.start,U=w.count;for(let O=L,F=L+U;O<F;O+=3)A(t.getX(O+0)),A(t.getX(O+1)),A(t.getX(O+2))}}computeVertexNormals(){let t=this.index,e=this.getAttribute("position");if(e!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new Xe(new Float32Array(e.count*3),3),this.setAttribute("normal",i);else for(let h=0,p=i.count;h<p;h++)i.setXYZ(h,0,0,0);let s=new $,r=new $,o=new $,a=new $,l=new $,c=new $,d=new $,u=new $;if(t)for(let h=0,p=t.count;h<p;h+=3){let f=t.getX(h+0),y=t.getX(h+1),m=t.getX(h+2);s.fromBufferAttribute(e,f),r.fromBufferAttribute(e,y),o.fromBufferAttribute(e,m),d.subVectors(o,r),u.subVectors(s,r),d.cross(u),a.fromBufferAttribute(i,f),l.fromBufferAttribute(i,y),c.fromBufferAttribute(i,m),a.add(d),l.add(d),c.add(d),i.setXYZ(f,a.x,a.y,a.z),i.setXYZ(y,l.x,l.y,l.z),i.setXYZ(m,c.x,c.y,c.z)}else for(let h=0,p=e.count;h<p;h+=3)s.fromBufferAttribute(e,h+0),r.fromBufferAttribute(e,h+1),o.fromBufferAttribute(e,h+2),d.subVectors(o,r),u.subVectors(s,r),d.cross(u),i.setXYZ(h+0,d.x,d.y,d.z),i.setXYZ(h+1,d.x,d.y,d.z),i.setXYZ(h+2,d.x,d.y,d.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let t=this.attributes.normal;for(let e=0,i=t.count;e<i;e++)Me.fromBufferAttribute(t,e),Me.normalize(),t.setXYZ(e,Me.x,Me.y,Me.z)}toNonIndexed(){function t(a,l){let c=a.array,d=a.itemSize,u=a.normalized,h=new c.constructor(l.length*d),p=0,f=0;for(let y=0,m=l.length;y<m;y++){a.isInterleavedBufferAttribute?p=l[y]*a.data.stride+a.offset:p=l[y]*d;for(let v=0;v<d;v++)h[f++]=c[p++]}return new Xe(h,d,u)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let e=new n,i=this.index.array,s=this.attributes;for(let a in s){let l=s[a],c=t(l,i);e.setAttribute(a,c)}let r=this.morphAttributes;for(let a in r){let l=[],c=r[a];for(let d=0,u=c.length;d<u;d++){let h=c[d],p=t(h,i);l.push(p)}e.morphAttributes[a]=l}e.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let a=0,l=o.length;a<l;a++){let c=o[a];e.addGroup(c.start,c.count,c.materialIndex)}return e}toJSON(){let t={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(t.uuid=this.uuid,t.type=this.type,this.name!==""&&(t.name=this.name),Object.keys(this.userData).length>0&&(t.userData=this.userData),this.parameters!==void 0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(t[c]=l[c]);return t}t.data={attributes:{}};let e=this.index;e!==null&&(t.data.index={type:e.array.constructor.name,array:Array.prototype.slice.call(e.array)});let i=this.attributes;for(let l in i){let c=i[l];t.data.attributes[l]=c.toJSON(t.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],d=[];for(let u=0,h=c.length;u<h;u++){let p=c[u];d.push(p.toJSON(t.data))}d.length>0&&(s[l]=d,r=!0)}r&&(t.data.morphAttributes=s,t.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(t.data.groups=JSON.parse(JSON.stringify(o)));let a=this.boundingSphere;return a!==null&&(t.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),t}clone(){return new this.constructor().copy(this)}copy(t){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let e={};this.name=t.name;let i=t.index;i!==null&&this.setIndex(i.clone(e));let s=t.attributes;for(let c in s){let d=s[c];this.setAttribute(c,d.clone(e))}let r=t.morphAttributes;for(let c in r){let d=[],u=r[c];for(let h=0,p=u.length;h<p;h++)d.push(u[h].clone(e));this.morphAttributes[c]=d}this.morphTargetsRelative=t.morphTargetsRelative;let o=t.groups;for(let c=0,d=o.length;c<d;c++){let u=o[c];this.addGroup(u.start,u.count,u.materialIndex)}let a=t.boundingBox;a!==null&&(this.boundingBox=a.clone());let l=t.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=t.drawRange.start,this.drawRange.count=t.drawRange.count,this.userData=t.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}},Fh=new ae,Vi=new Tr,Mo=new es,Bh=new $,Rs=new $,Ls=new $,Ps=new $,Kl=new $,Eo=new $,Ao=new Pt,To=new Pt,Co=new Pt,zh=new $,Hh=new $,$h=new $,Ro=new $,Lo=new $,te=class extends Ee{constructor(t=new Ae,e=new sa){super(),this.isMesh=!0,this.type="Mesh",this.geometry=t,this.material=e,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),t.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=t.morphTargetInfluences.slice()),t.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary)),this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}updateMorphTargets(){let e=this.geometry.morphAttributes,i=Object.keys(e);if(i.length>0){let s=e[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}getVertexPosition(t,e){let i=this.geometry,s=i.attributes.position,r=i.morphAttributes.position,o=i.morphTargetsRelative;e.fromBufferAttribute(s,t);let a=this.morphTargetInfluences;if(r&&a){Eo.set(0,0,0);for(let l=0,c=r.length;l<c;l++){let d=a[l],u=r[l];d!==0&&(Kl.fromBufferAttribute(u,t),o?Eo.addScaledVector(Kl,d):Eo.addScaledVector(Kl.sub(e),d))}e.add(Eo)}return e}raycast(t,e){let i=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),Mo.copy(i.boundingSphere),Mo.applyMatrix4(r),Vi.copy(t.ray).recast(t.near),!(Mo.containsPoint(Vi.origin)===!1&&(Vi.intersectSphere(Mo,Bh)===null||Vi.origin.distanceToSquared(Bh)>(t.far-t.near)**2))&&(Fh.copy(r).invert(),Vi.copy(t.ray).applyMatrix4(Fh),!(i.boundingBox!==null&&Vi.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(t,e,Vi)))}_computeIntersections(t,e,i){let s,r=this.geometry,o=this.material,a=r.index,l=r.attributes.position,c=r.attributes.uv,d=r.attributes.uv1,u=r.attributes.normal,h=r.groups,p=r.drawRange;if(a!==null)if(Array.isArray(o))for(let f=0,y=h.length;f<y;f++){let m=h[f],v=o[m.materialIndex],b=Math.max(m.start,p.start),M=Math.min(a.count,Math.min(m.start+m.count,p.start+p.count));for(let S=b,C=M;S<C;S+=3){let E=a.getX(S),A=a.getX(S+1),_=a.getX(S+2);s=Po(this,v,t,i,c,d,u,E,A,_),s&&(s.faceIndex=Math.floor(S/3),s.face.materialIndex=m.materialIndex,e.push(s))}}else{let f=Math.max(0,p.start),y=Math.min(a.count,p.start+p.count);for(let m=f,v=y;m<v;m+=3){let b=a.getX(m),M=a.getX(m+1),S=a.getX(m+2);s=Po(this,o,t,i,c,d,u,b,M,S),s&&(s.faceIndex=Math.floor(m/3),e.push(s))}}else if(l!==void 0)if(Array.isArray(o))for(let f=0,y=h.length;f<y;f++){let m=h[f],v=o[m.materialIndex],b=Math.max(m.start,p.start),M=Math.min(l.count,Math.min(m.start+m.count,p.start+p.count));for(let S=b,C=M;S<C;S+=3){let E=S,A=S+1,_=S+2;s=Po(this,v,t,i,c,d,u,E,A,_),s&&(s.faceIndex=Math.floor(S/3),s.face.materialIndex=m.materialIndex,e.push(s))}}else{let f=Math.max(0,p.start),y=Math.min(l.count,p.start+p.count);for(let m=f,v=y;m<v;m+=3){let b=m,M=m+1,S=m+2;s=Po(this,o,t,i,c,d,u,b,M,S),s&&(s.faceIndex=Math.floor(m/3),e.push(s))}}}};function nv(n,t,e,i,s,r,o,a){let l;if(t.side===Be?l=i.intersectTriangle(o,r,s,!0,a):l=i.intersectTriangle(s,r,o,t.side===vi,a),l===null)return null;Lo.copy(a),Lo.applyMatrix4(n.matrixWorld);let c=e.ray.origin.distanceTo(Lo);return c<e.near||c>e.far?null:{distance:c,point:Lo.clone(),object:n}}function Po(n,t,e,i,s,r,o,a,l,c){n.getVertexPosition(a,Rs),n.getVertexPosition(l,Ls),n.getVertexPosition(c,Ps);let d=nv(n,t,e,i,Rs,Ls,Ps,Ro);if(d){s&&(Ao.fromBufferAttribute(s,a),To.fromBufferAttribute(s,l),Co.fromBufferAttribute(s,c),d.uv=ji.getInterpolation(Ro,Rs,Ls,Ps,Ao,To,Co,new Pt)),r&&(Ao.fromBufferAttribute(r,a),To.fromBufferAttribute(r,l),Co.fromBufferAttribute(r,c),d.uv1=ji.getInterpolation(Ro,Rs,Ls,Ps,Ao,To,Co,new Pt)),o&&(zh.fromBufferAttribute(o,a),Hh.fromBufferAttribute(o,l),$h.fromBufferAttribute(o,c),d.normal=ji.getInterpolation(Ro,Rs,Ls,Ps,zh,Hh,$h,new $),d.normal.dot(i.direction)>0&&d.normal.multiplyScalar(-1));let u={a,b:l,c,normal:new $,materialIndex:0};ji.getNormal(Rs,Ls,Ps,u.normal),d.face=u}return d}var ns=class n extends Ae{constructor(t=1,e=1,i=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:t,height:e,depth:i,widthSegments:s,heightSegments:r,depthSegments:o};let a=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let l=[],c=[],d=[],u=[],h=0,p=0;f("z","y","x",-1,-1,i,e,t,o,r,0),f("z","y","x",1,-1,i,e,-t,o,r,1),f("x","z","y",1,1,t,i,e,s,o,2),f("x","z","y",1,-1,t,i,-e,s,o,3),f("x","y","z",1,-1,t,e,i,s,r,4),f("x","y","z",-1,-1,t,e,-i,s,r,5),this.setIndex(l),this.setAttribute("position",new Zt(c,3)),this.setAttribute("normal",new Zt(d,3)),this.setAttribute("uv",new Zt(u,2));function f(y,m,v,b,M,S,C,E,A,_,x){let w=S/A,L=C/_,U=S/2,O=C/2,F=E/2,P=A+1,B=_+1,G=0,I=0,J=new $;for(let Z=0;Z<B;Z++){let j=Z*L-O;for(let Y=0;Y<P;Y++){let ht=Y*w-U;J[y]=ht*b,J[m]=j*M,J[v]=F,c.push(J.x,J.y,J.z),J[y]=0,J[m]=0,J[v]=E>0?1:-1,d.push(J.x,J.y,J.z),u.push(Y/A),u.push(1-Z/_),G+=1}}for(let Z=0;Z<_;Z++)for(let j=0;j<A;j++){let Y=h+j+P*Z,ht=h+j+P*(Z+1),W=h+(j+1)+P*(Z+1),et=h+(j+1)+P*Z;l.push(Y,ht,et),l.push(ht,W,et),I+=6}a.addGroup(p,I,x),p+=I,h+=G}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.width,t.height,t.depth,t.widthSegments,t.heightSegments,t.depthSegments)}};function Ks(n){let t={};for(let e in n){t[e]={};for(let i in n[e]){let s=n[e][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),t[e][i]=null):t[e][i]=s.clone():Array.isArray(s)?t[e][i]=s.slice():t[e][i]=s}}return t}function Ue(n){let t={};for(let e=0;e<n.length;e++){let i=Ks(n[e]);for(let s in i)t[s]=i[s]}return t}function iv(n){let t=[];for(let e=0;e<n.length;e++)t.push(n[e].clone());return t}function Vf(n){let t=n.getRenderTarget();return t===null?n.outputColorSpace:t.isXRRenderTarget===!0?t.texture.colorSpace:Qt.workingColorSpace}var sv={clone:Ks,merge:Ue},rv=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,ov=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Ln=class extends Rn{constructor(t){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=rv,this.fragmentShader=ov,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,t!==void 0&&this.setValues(t)}copy(t){return super.copy(t),this.fragmentShader=t.fragmentShader,this.vertexShader=t.vertexShader,this.uniforms=Ks(t.uniforms),this.uniformsGroups=iv(t.uniformsGroups),this.defines=Object.assign({},t.defines),this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.fog=t.fog,this.lights=t.lights,this.clipping=t.clipping,this.extensions=Object.assign({},t.extensions),this.glslVersion=t.glslVersion,this}toJSON(t){let e=super.toJSON(t);e.glslVersion=this.glslVersion,e.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;o&&o.isTexture?e.uniforms[s]={type:"t",value:o.toJSON(t).uuid}:o&&o.isColor?e.uniforms[s]={type:"c",value:o.getHex()}:o&&o.isVector2?e.uniforms[s]={type:"v2",value:o.toArray()}:o&&o.isVector3?e.uniforms[s]={type:"v3",value:o.toArray()}:o&&o.isVector4?e.uniforms[s]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?e.uniforms[s]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?e.uniforms[s]={type:"m4",value:o.toArray()}:e.uniforms[s]={value:o}}Object.keys(this.defines).length>0&&(e.defines=this.defines),e.vertexShader=this.vertexShader,e.fragmentShader=this.fragmentShader,e.lights=this.lights,e.clipping=this.clipping;let i={};for(let s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(e.extensions=i),e}},aa=class extends Ee{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new ae,this.projectionMatrix=new ae,this.projectionMatrixInverse=new ae,this.coordinateSystem=Kn}copy(t,e){return super.copy(t,e),this.matrixWorldInverse.copy(t.matrixWorldInverse),this.projectionMatrix.copy(t.projectionMatrix),this.projectionMatrixInverse.copy(t.projectionMatrixInverse),this.coordinateSystem=t.coordinateSystem,this}getWorldDirection(t){return super.getWorldDirection(t).negate()}updateMatrixWorld(t){super.updateMatrixWorld(t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(t,e){super.updateWorldMatrix(t,e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}},hi=new $,Vh=new Pt,Wh=new Pt,Oe=class extends aa{constructor(t=50,e=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=t,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=e,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.fov=t.fov,this.zoom=t.zoom,this.near=t.near,this.far=t.far,this.focus=t.focus,this.aspect=t.aspect,this.view=t.view===null?null:Object.assign({},t.view),this.filmGauge=t.filmGauge,this.filmOffset=t.filmOffset,this}setFocalLength(t){let e=.5*this.getFilmHeight()/t;this.fov=zc*2*Math.atan(e),this.updateProjectionMatrix()}getFocalLength(){let t=Math.tan(Pl*.5*this.fov);return .5*this.getFilmHeight()/t}getEffectiveFOV(){return zc*2*Math.atan(Math.tan(Pl*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(t,e,i){hi.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),e.set(hi.x,hi.y).multiplyScalar(-t/hi.z),hi.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),i.set(hi.x,hi.y).multiplyScalar(-t/hi.z)}getViewSize(t,e){return this.getViewBounds(t,Vh,Wh),e.subVectors(Wh,Vh)}setViewOffset(t,e,i,s,r,o){this.aspect=t/e,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let t=this.near,e=t*Math.tan(Pl*.5*this.fov)/this.zoom,i=2*e,s=this.aspect*i,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let l=o.fullWidth,c=o.fullHeight;r+=o.offsetX*s/l,e-=o.offsetY*i/c,s*=o.width/l,i*=o.height/c}let a=this.filmOffset;a!==0&&(r+=t*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,e,e-i,t,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);return e.object.fov=this.fov,e.object.zoom=this.zoom,e.object.near=this.near,e.object.far=this.far,e.object.focus=this.focus,e.object.aspect=this.aspect,this.view!==null&&(e.object.view=Object.assign({},this.view)),e.object.filmGauge=this.filmGauge,e.object.filmOffset=this.filmOffset,e}},Is=-90,ks=1,Wc=class extends Ee{constructor(t,e,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new Oe(Is,ks,t,e);s.layers=this.layers,this.add(s);let r=new Oe(Is,ks,t,e);r.layers=this.layers,this.add(r);let o=new Oe(Is,ks,t,e);o.layers=this.layers,this.add(o);let a=new Oe(Is,ks,t,e);a.layers=this.layers,this.add(a);let l=new Oe(Is,ks,t,e);l.layers=this.layers,this.add(l);let c=new Oe(Is,ks,t,e);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let t=this.coordinateSystem,e=this.children.concat(),[i,s,r,o,a,l]=e;for(let c of e)this.remove(c);if(t===Kn)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(t===Qo)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+t);for(let c of e)this.add(c),c.updateMatrixWorld()}update(t,e){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==t.coordinateSystem&&(this.coordinateSystem=t.coordinateSystem,this.updateCoordinateSystem());let[r,o,a,l,c,d]=this.children,u=t.getRenderTarget(),h=t.getActiveCubeFace(),p=t.getActiveMipmapLevel(),f=t.xr.enabled;t.xr.enabled=!1;let y=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,t.setRenderTarget(i,0,s),t.render(e,r),t.setRenderTarget(i,1,s),t.render(e,o),t.setRenderTarget(i,2,s),t.render(e,a),t.setRenderTarget(i,3,s),t.render(e,l),t.setRenderTarget(i,4,s),t.render(e,c),i.texture.generateMipmaps=y,t.setRenderTarget(i,5,s),t.render(e,d),t.setRenderTarget(u,h,p),t.xr.enabled=f,i.texture.needsPMREMUpdate=!0}},la=class extends Ye{constructor(t,e,i,s,r,o,a,l,c,d){t=t!==void 0?t:[],e=e!==void 0?e:Gs,super(t,e,i,s,r,o,a,l,c,d),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(t){this.image=t}},Gc=class extends Jn{constructor(t=1,e={}){super(t,t,e),this.isWebGLCubeRenderTarget=!0;let i={width:t,height:t,depth:1},s=[i,i,i,i,i,i];this.texture=new la(s,e.mapping,e.wrapS,e.wrapT,e.magFilter,e.minFilter,e.format,e.type,e.anisotropy,e.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=e.generateMipmaps!==void 0?e.generateMipmaps:!1,this.texture.minFilter=e.minFilter!==void 0?e.minFilter:un}fromEquirectangularTexture(t,e){this.texture.type=e.type,this.texture.colorSpace=e.colorSpace,this.texture.generateMipmaps=e.generateMipmaps,this.texture.minFilter=e.minFilter,this.texture.magFilter=e.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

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
			`},s=new ns(5,5,5),r=new Ln({name:"CubemapFromEquirect",uniforms:Ks(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:Be,blending:pi});r.uniforms.tEquirect.value=e;let o=new te(s,r),a=e.minFilter;return e.minFilter===Ji&&(e.minFilter=un),new Wc(1,10,this).update(t,o),e.minFilter=a,o.geometry.dispose(),o.material.dispose(),this}clear(t,e,i,s){let r=t.getRenderTarget();for(let o=0;o<6;o++)t.setRenderTarget(this,o),t.clear(e,i,s);t.setRenderTarget(r)}},Zl=new $,av=new $,lv=new Bt,Xn=class{constructor(t=new $(1,0,0),e=0){this.isPlane=!0,this.normal=t,this.constant=e}set(t,e){return this.normal.copy(t),this.constant=e,this}setComponents(t,e,i,s){return this.normal.set(t,e,i),this.constant=s,this}setFromNormalAndCoplanarPoint(t,e){return this.normal.copy(t),this.constant=-e.dot(this.normal),this}setFromCoplanarPoints(t,e,i){let s=Zl.subVectors(i,e).cross(av.subVectors(t,e)).normalize();return this.setFromNormalAndCoplanarPoint(s,t),this}copy(t){return this.normal.copy(t.normal),this.constant=t.constant,this}normalize(){let t=1/this.normal.length();return this.normal.multiplyScalar(t),this.constant*=t,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(t){return this.normal.dot(t)+this.constant}distanceToSphere(t){return this.distanceToPoint(t.center)-t.radius}projectPoint(t,e){return e.copy(t).addScaledVector(this.normal,-this.distanceToPoint(t))}intersectLine(t,e){let i=t.delta(Zl),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(t.start)===0?e.copy(t.start):null;let r=-(t.start.dot(this.normal)+this.constant)/s;return r<0||r>1?null:e.copy(t.start).addScaledVector(i,r)}intersectsLine(t){let e=this.distanceToPoint(t.start),i=this.distanceToPoint(t.end);return e<0&&i>0||i<0&&e>0}intersectsBox(t){return t.intersectsPlane(this)}intersectsSphere(t){return t.intersectsPlane(this)}coplanarPoint(t){return t.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(t,e){let i=e||lv.getNormalMatrix(t),s=this.coplanarPoint(Zl).applyMatrix4(t),r=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(r),this}translate(t){return this.constant-=t.dot(this.normal),this}equals(t){return t.normal.equals(this.normal)&&t.constant===this.constant}clone(){return new this.constructor().copy(this)}},Wi=new es,Io=new $,Cr=class{constructor(t=new Xn,e=new Xn,i=new Xn,s=new Xn,r=new Xn,o=new Xn){this.planes=[t,e,i,s,r,o]}set(t,e,i,s,r,o){let a=this.planes;return a[0].copy(t),a[1].copy(e),a[2].copy(i),a[3].copy(s),a[4].copy(r),a[5].copy(o),this}copy(t){let e=this.planes;for(let i=0;i<6;i++)e[i].copy(t.planes[i]);return this}setFromProjectionMatrix(t,e=Kn){let i=this.planes,s=t.elements,r=s[0],o=s[1],a=s[2],l=s[3],c=s[4],d=s[5],u=s[6],h=s[7],p=s[8],f=s[9],y=s[10],m=s[11],v=s[12],b=s[13],M=s[14],S=s[15];if(i[0].setComponents(l-r,h-c,m-p,S-v).normalize(),i[1].setComponents(l+r,h+c,m+p,S+v).normalize(),i[2].setComponents(l+o,h+d,m+f,S+b).normalize(),i[3].setComponents(l-o,h-d,m-f,S-b).normalize(),i[4].setComponents(l-a,h-u,m-y,S-M).normalize(),e===Kn)i[5].setComponents(l+a,h+u,m+y,S+M).normalize();else if(e===Qo)i[5].setComponents(a,u,y,M).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+e);return this}intersectsObject(t){if(t.boundingSphere!==void 0)t.boundingSphere===null&&t.computeBoundingSphere(),Wi.copy(t.boundingSphere).applyMatrix4(t.matrixWorld);else{let e=t.geometry;e.boundingSphere===null&&e.computeBoundingSphere(),Wi.copy(e.boundingSphere).applyMatrix4(t.matrixWorld)}return this.intersectsSphere(Wi)}intersectsSprite(t){return Wi.center.set(0,0,0),Wi.radius=.7071067811865476,Wi.applyMatrix4(t.matrixWorld),this.intersectsSphere(Wi)}intersectsSphere(t){let e=this.planes,i=t.center,s=-t.radius;for(let r=0;r<6;r++)if(e[r].distanceToPoint(i)<s)return!1;return!0}intersectsBox(t){let e=this.planes;for(let i=0;i<6;i++){let s=e[i];if(Io.x=s.normal.x>0?t.max.x:t.min.x,Io.y=s.normal.y>0?t.max.y:t.min.y,Io.z=s.normal.z>0?t.max.z:t.min.z,s.distanceToPoint(Io)<0)return!1}return!0}containsPoint(t){let e=this.planes;for(let i=0;i<6;i++)if(e[i].distanceToPoint(t)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}};function Wf(){let n=null,t=!1,e=null,i=null;function s(r,o){e(r,o),i=n.requestAnimationFrame(s)}return{start:function(){t!==!0&&e!==null&&(i=n.requestAnimationFrame(s),t=!0)},stop:function(){n.cancelAnimationFrame(i),t=!1},setAnimationLoop:function(r){e=r},setContext:function(r){n=r}}}function cv(n){let t=new WeakMap;function e(a,l){let c=a.array,d=a.usage,u=c.byteLength,h=n.createBuffer();n.bindBuffer(l,h),n.bufferData(l,c,d),a.onUploadCallback();let p;if(c instanceof Float32Array)p=n.FLOAT;else if(c instanceof Uint16Array)a.isFloat16BufferAttribute?p=n.HALF_FLOAT:p=n.UNSIGNED_SHORT;else if(c instanceof Int16Array)p=n.SHORT;else if(c instanceof Uint32Array)p=n.UNSIGNED_INT;else if(c instanceof Int32Array)p=n.INT;else if(c instanceof Int8Array)p=n.BYTE;else if(c instanceof Uint8Array)p=n.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)p=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:h,type:p,bytesPerElement:c.BYTES_PER_ELEMENT,version:a.version,size:u}}function i(a,l,c){let d=l.array,u=l._updateRange,h=l.updateRanges;if(n.bindBuffer(c,a),u.count===-1&&h.length===0&&n.bufferSubData(c,0,d),h.length!==0){for(let p=0,f=h.length;p<f;p++){let y=h[p];n.bufferSubData(c,y.start*d.BYTES_PER_ELEMENT,d,y.start,y.count)}l.clearUpdateRanges()}u.count!==-1&&(n.bufferSubData(c,u.offset*d.BYTES_PER_ELEMENT,d,u.offset,u.count),u.count=-1),l.onUploadCallback()}function s(a){return a.isInterleavedBufferAttribute&&(a=a.data),t.get(a)}function r(a){a.isInterleavedBufferAttribute&&(a=a.data);let l=t.get(a);l&&(n.deleteBuffer(l.buffer),t.delete(a))}function o(a,l){if(a.isGLBufferAttribute){let d=t.get(a);(!d||d.version<a.version)&&t.set(a,{buffer:a.buffer,type:a.type,bytesPerElement:a.elementSize,version:a.version});return}a.isInterleavedBufferAttribute&&(a=a.data);let c=t.get(a);if(c===void 0)t.set(a,e(a,l));else if(c.version<a.version){if(c.size!==a.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");i(c.buffer,a,l),c.version=a.version}}return{get:s,remove:r,update:o}}var ca=class n extends Ae{constructor(t=1,e=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:t,height:e,widthSegments:i,heightSegments:s};let r=t/2,o=e/2,a=Math.floor(i),l=Math.floor(s),c=a+1,d=l+1,u=t/a,h=e/l,p=[],f=[],y=[],m=[];for(let v=0;v<d;v++){let b=v*h-o;for(let M=0;M<c;M++){let S=M*u-r;f.push(S,-b,0),y.push(0,0,1),m.push(M/a),m.push(1-v/l)}}for(let v=0;v<l;v++)for(let b=0;b<a;b++){let M=b+c*v,S=b+c*(v+1),C=b+1+c*(v+1),E=b+1+c*v;p.push(M,S,E),p.push(S,C,E)}this.setIndex(p),this.setAttribute("position",new Zt(f,3)),this.setAttribute("normal",new Zt(y,3)),this.setAttribute("uv",new Zt(m,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.width,t.height,t.widthSegments,t.heightSegments)}},dv=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,uv=`#ifdef USE_ALPHAHASH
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
#endif`,hv=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,fv=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,pv=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,mv=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,gv=`#ifdef USE_AOMAP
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
#endif`,vv=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,yv=`#ifdef USE_BATCHING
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
#endif`,xv=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,_v=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,wv=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,bv=`float G_BlinnPhong_Implicit( ) {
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
} // validated`,Sv=`#ifdef USE_IRIDESCENCE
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
#endif`,Mv=`#ifdef USE_BUMPMAP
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
#endif`,Ev=`#if NUM_CLIPPING_PLANES > 0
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
#endif`,Av=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Tv=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,Cv=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Rv=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,Lv=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,Pv=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec3 vColor;
#endif`,Iv=`#if defined( USE_COLOR_ALPHA )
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
#endif`,kv=`#define PI 3.141592653589793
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
} // validated`,Dv=`#ifdef ENVMAP_TYPE_CUBE_UV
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
#endif`,Nv=`vec3 transformedNormal = objectNormal;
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
#endif`,Uv=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Ov=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Fv=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Bv=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,zv="gl_FragColor = linearToOutputTexel( gl_FragColor );",Hv=`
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
}`,$v=`#ifdef USE_ENVMAP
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
#endif`,Vv=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,Wv=`#ifdef USE_ENVMAP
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
#endif`,Gv=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,qv=`#ifdef USE_ENVMAP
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
#endif`,Xv=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Yv=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Kv=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Zv=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Jv=`#ifdef USE_GRADIENTMAP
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
}`,jv=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Qv=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,t0=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,e0=`uniform bool receiveShadow;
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
#endif`,n0=`#ifdef USE_ENVMAP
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
#endif`,i0=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,s0=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,r0=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,o0=`varying vec3 vViewPosition;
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
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,a0=`PhysicalMaterial material;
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
#endif`,l0=`struct PhysicalMaterial {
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
}`,c0=`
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
#endif`,d0=`#if defined( RE_IndirectDiffuse )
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
#endif`,u0=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,h0=`#if defined( USE_LOGDEPTHBUF )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,f0=`#if defined( USE_LOGDEPTHBUF )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,p0=`#ifdef USE_LOGDEPTHBUF
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,m0=`#ifdef USE_LOGDEPTHBUF
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,g0=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );
	
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,v0=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,y0=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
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
#endif`,x0=`#if defined( USE_POINTS_UV )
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
#endif`,_0=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,w0=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,b0=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,S0=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,M0=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,E0=`#ifdef USE_MORPHTARGETS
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
#endif`,A0=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,T0=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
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
vec3 nonPerturbedNormal = normal;`,C0=`#ifdef USE_NORMALMAP_OBJECTSPACE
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
#endif`,R0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,L0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,P0=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,I0=`#ifdef USE_NORMALMAP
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
#endif`,k0=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,D0=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,N0=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,U0=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,O0=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,F0=`vec3 packNormalToRGB( const in vec3 normal ) {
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
}`,B0=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,z0=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,H0=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,$0=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,V0=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,W0=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,G0=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,q0=`#if NUM_SPOT_LIGHT_COORDS > 0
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
#endif`,X0=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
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
#endif`,Y0=`float getShadowMask() {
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
}`,K0=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,Z0=`#ifdef USE_SKINNING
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
#endif`,J0=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,j0=`#ifdef USE_SKINNING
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
#endif`,Q0=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,ty=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,ey=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,ny=`#ifndef saturate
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
vec3 CustomToneMapping( vec3 color ) { return color; }`,iy=`#ifdef USE_TRANSMISSION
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
#endif`,sy=`#ifdef USE_TRANSMISSION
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
#endif`,ry=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,oy=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,ay=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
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
#endif`,ly=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,cy=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,dy=`uniform sampler2D t2D;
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
}`,uy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,hy=`#ifdef ENVMAP_TYPE_CUBE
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
}`,fy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,py=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,my=`#include <common>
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
}`,gy=`#if DEPTH_PACKING == 3200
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
}`,vy=`#define DISTANCE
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
}`,yy=`#define DISTANCE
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
}`,xy=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,_y=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,wy=`uniform float scale;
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
}`,by=`uniform vec3 diffuse;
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
}`,Sy=`#include <common>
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
}`,My=`uniform vec3 diffuse;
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
}`,Ey=`#define LAMBERT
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
}`,Ay=`#define LAMBERT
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
}`,Ty=`#define MATCAP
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
}`,Cy=`#define MATCAP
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
}`,Ry=`#define NORMAL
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
}`,Ly=`#define NORMAL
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
}`,Py=`#define PHONG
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
}`,Iy=`#define PHONG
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
}`,ky=`#define STANDARD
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
}`,Dy=`#define STANDARD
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
}`,Ny=`#define TOON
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
}`,Uy=`#define TOON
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
}`,Oy=`uniform float size;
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
}`,Fy=`uniform vec3 diffuse;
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
}`,By=`#include <common>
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
}`,zy=`uniform vec3 color;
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
}`,Hy=`uniform float rotation;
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
}`,$y=`uniform vec3 diffuse;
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
}`,Ft={alphahash_fragment:dv,alphahash_pars_fragment:uv,alphamap_fragment:hv,alphamap_pars_fragment:fv,alphatest_fragment:pv,alphatest_pars_fragment:mv,aomap_fragment:gv,aomap_pars_fragment:vv,batching_pars_vertex:yv,batching_vertex:xv,begin_vertex:_v,beginnormal_vertex:wv,bsdfs:bv,iridescence_fragment:Sv,bumpmap_pars_fragment:Mv,clipping_planes_fragment:Ev,clipping_planes_pars_fragment:Av,clipping_planes_pars_vertex:Tv,clipping_planes_vertex:Cv,color_fragment:Rv,color_pars_fragment:Lv,color_pars_vertex:Pv,color_vertex:Iv,common:kv,cube_uv_reflection_fragment:Dv,defaultnormal_vertex:Nv,displacementmap_pars_vertex:Uv,displacementmap_vertex:Ov,emissivemap_fragment:Fv,emissivemap_pars_fragment:Bv,colorspace_fragment:zv,colorspace_pars_fragment:Hv,envmap_fragment:$v,envmap_common_pars_fragment:Vv,envmap_pars_fragment:Wv,envmap_pars_vertex:Gv,envmap_physical_pars_fragment:n0,envmap_vertex:qv,fog_vertex:Xv,fog_pars_vertex:Yv,fog_fragment:Kv,fog_pars_fragment:Zv,gradientmap_pars_fragment:Jv,lightmap_pars_fragment:jv,lights_lambert_fragment:Qv,lights_lambert_pars_fragment:t0,lights_pars_begin:e0,lights_toon_fragment:i0,lights_toon_pars_fragment:s0,lights_phong_fragment:r0,lights_phong_pars_fragment:o0,lights_physical_fragment:a0,lights_physical_pars_fragment:l0,lights_fragment_begin:c0,lights_fragment_maps:d0,lights_fragment_end:u0,logdepthbuf_fragment:h0,logdepthbuf_pars_fragment:f0,logdepthbuf_pars_vertex:p0,logdepthbuf_vertex:m0,map_fragment:g0,map_pars_fragment:v0,map_particle_fragment:y0,map_particle_pars_fragment:x0,metalnessmap_fragment:_0,metalnessmap_pars_fragment:w0,morphinstance_vertex:b0,morphcolor_vertex:S0,morphnormal_vertex:M0,morphtarget_pars_vertex:E0,morphtarget_vertex:A0,normal_fragment_begin:T0,normal_fragment_maps:C0,normal_pars_fragment:R0,normal_pars_vertex:L0,normal_vertex:P0,normalmap_pars_fragment:I0,clearcoat_normal_fragment_begin:k0,clearcoat_normal_fragment_maps:D0,clearcoat_pars_fragment:N0,iridescence_pars_fragment:U0,opaque_fragment:O0,packing:F0,premultiplied_alpha_fragment:B0,project_vertex:z0,dithering_fragment:H0,dithering_pars_fragment:$0,roughnessmap_fragment:V0,roughnessmap_pars_fragment:W0,shadowmap_pars_fragment:G0,shadowmap_pars_vertex:q0,shadowmap_vertex:X0,shadowmask_pars_fragment:Y0,skinbase_vertex:K0,skinning_pars_vertex:Z0,skinning_vertex:J0,skinnormal_vertex:j0,specularmap_fragment:Q0,specularmap_pars_fragment:ty,tonemapping_fragment:ey,tonemapping_pars_fragment:ny,transmission_fragment:iy,transmission_pars_fragment:sy,uv_pars_fragment:ry,uv_pars_vertex:oy,uv_vertex:ay,worldpos_vertex:ly,background_vert:cy,background_frag:dy,backgroundCube_vert:uy,backgroundCube_frag:hy,cube_vert:fy,cube_frag:py,depth_vert:my,depth_frag:gy,distanceRGBA_vert:vy,distanceRGBA_frag:yy,equirect_vert:xy,equirect_frag:_y,linedashed_vert:wy,linedashed_frag:by,meshbasic_vert:Sy,meshbasic_frag:My,meshlambert_vert:Ey,meshlambert_frag:Ay,meshmatcap_vert:Ty,meshmatcap_frag:Cy,meshnormal_vert:Ry,meshnormal_frag:Ly,meshphong_vert:Py,meshphong_frag:Iy,meshphysical_vert:ky,meshphysical_frag:Dy,meshtoon_vert:Ny,meshtoon_frag:Uy,points_vert:Oy,points_frag:Fy,shadow_vert:By,shadow_frag:zy,sprite_vert:Hy,sprite_frag:$y},ut={common:{diffuse:{value:new Lt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new Bt},alphaMap:{value:null},alphaMapTransform:{value:new Bt},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Bt}},envmap:{envMap:{value:null},envMapRotation:{value:new Bt},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Bt}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Bt}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Bt},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Bt},normalScale:{value:new Pt(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Bt},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Bt}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Bt}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Bt}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new Lt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new Lt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Bt},alphaTest:{value:0},uvTransform:{value:new Bt}},sprite:{diffuse:{value:new Lt(16777215)},opacity:{value:1},center:{value:new Pt(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Bt},alphaMap:{value:null},alphaMapTransform:{value:new Bt},alphaTest:{value:0}}},An={basic:{uniforms:Ue([ut.common,ut.specularmap,ut.envmap,ut.aomap,ut.lightmap,ut.fog]),vertexShader:Ft.meshbasic_vert,fragmentShader:Ft.meshbasic_frag},lambert:{uniforms:Ue([ut.common,ut.specularmap,ut.envmap,ut.aomap,ut.lightmap,ut.emissivemap,ut.bumpmap,ut.normalmap,ut.displacementmap,ut.fog,ut.lights,{emissive:{value:new Lt(0)}}]),vertexShader:Ft.meshlambert_vert,fragmentShader:Ft.meshlambert_frag},phong:{uniforms:Ue([ut.common,ut.specularmap,ut.envmap,ut.aomap,ut.lightmap,ut.emissivemap,ut.bumpmap,ut.normalmap,ut.displacementmap,ut.fog,ut.lights,{emissive:{value:new Lt(0)},specular:{value:new Lt(1118481)},shininess:{value:30}}]),vertexShader:Ft.meshphong_vert,fragmentShader:Ft.meshphong_frag},standard:{uniforms:Ue([ut.common,ut.envmap,ut.aomap,ut.lightmap,ut.emissivemap,ut.bumpmap,ut.normalmap,ut.displacementmap,ut.roughnessmap,ut.metalnessmap,ut.fog,ut.lights,{emissive:{value:new Lt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:Ft.meshphysical_vert,fragmentShader:Ft.meshphysical_frag},toon:{uniforms:Ue([ut.common,ut.aomap,ut.lightmap,ut.emissivemap,ut.bumpmap,ut.normalmap,ut.displacementmap,ut.gradientmap,ut.fog,ut.lights,{emissive:{value:new Lt(0)}}]),vertexShader:Ft.meshtoon_vert,fragmentShader:Ft.meshtoon_frag},matcap:{uniforms:Ue([ut.common,ut.bumpmap,ut.normalmap,ut.displacementmap,ut.fog,{matcap:{value:null}}]),vertexShader:Ft.meshmatcap_vert,fragmentShader:Ft.meshmatcap_frag},points:{uniforms:Ue([ut.points,ut.fog]),vertexShader:Ft.points_vert,fragmentShader:Ft.points_frag},dashed:{uniforms:Ue([ut.common,ut.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:Ft.linedashed_vert,fragmentShader:Ft.linedashed_frag},depth:{uniforms:Ue([ut.common,ut.displacementmap]),vertexShader:Ft.depth_vert,fragmentShader:Ft.depth_frag},normal:{uniforms:Ue([ut.common,ut.bumpmap,ut.normalmap,ut.displacementmap,{opacity:{value:1}}]),vertexShader:Ft.meshnormal_vert,fragmentShader:Ft.meshnormal_frag},sprite:{uniforms:Ue([ut.sprite,ut.fog]),vertexShader:Ft.sprite_vert,fragmentShader:Ft.sprite_frag},background:{uniforms:{uvTransform:{value:new Bt},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:Ft.background_vert,fragmentShader:Ft.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Bt}},vertexShader:Ft.backgroundCube_vert,fragmentShader:Ft.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:Ft.cube_vert,fragmentShader:Ft.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:Ft.equirect_vert,fragmentShader:Ft.equirect_frag},distanceRGBA:{uniforms:Ue([ut.common,ut.displacementmap,{referencePosition:{value:new $},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:Ft.distanceRGBA_vert,fragmentShader:Ft.distanceRGBA_frag},shadow:{uniforms:Ue([ut.lights,ut.fog,{color:{value:new Lt(0)},opacity:{value:1}}]),vertexShader:Ft.shadow_vert,fragmentShader:Ft.shadow_frag}};An.physical={uniforms:Ue([An.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Bt},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Bt},clearcoatNormalScale:{value:new Pt(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Bt},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Bt},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Bt},sheen:{value:0},sheenColor:{value:new Lt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Bt},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Bt},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Bt},transmissionSamplerSize:{value:new Pt},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Bt},attenuationDistance:{value:0},attenuationColor:{value:new Lt(0)},specularColor:{value:new Lt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Bt},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Bt},anisotropyVector:{value:new Pt},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Bt}}]),vertexShader:Ft.meshphysical_vert,fragmentShader:Ft.meshphysical_frag};var ko={r:0,b:0,g:0},Gi=new Cn,Vy=new ae;function Wy(n,t,e,i,s,r,o){let a=new Lt(0),l=r===!0?0:1,c,d,u=null,h=0,p=null;function f(b){let M=b.isScene===!0?b.background:null;return M&&M.isTexture&&(M=(b.backgroundBlurriness>0?e:t).get(M)),M}function y(b){let M=!1,S=f(b);S===null?v(a,l):S&&S.isColor&&(v(S,1),M=!0);let C=n.xr.getEnvironmentBlendMode();C==="additive"?i.buffers.color.setClear(0,0,0,1,o):C==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,o),(n.autoClear||M)&&(i.buffers.depth.setTest(!0),i.buffers.depth.setMask(!0),i.buffers.color.setMask(!0),n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil))}function m(b,M){let S=f(M);S&&(S.isCubeTexture||S.mapping===Ca)?(d===void 0&&(d=new te(new ns(1,1,1),new Ln({name:"BackgroundCubeMaterial",uniforms:Ks(An.backgroundCube.uniforms),vertexShader:An.backgroundCube.vertexShader,fragmentShader:An.backgroundCube.fragmentShader,side:Be,depthTest:!1,depthWrite:!1,fog:!1})),d.geometry.deleteAttribute("normal"),d.geometry.deleteAttribute("uv"),d.onBeforeRender=function(C,E,A){this.matrixWorld.copyPosition(A.matrixWorld)},Object.defineProperty(d.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(d)),Gi.copy(M.backgroundRotation),Gi.x*=-1,Gi.y*=-1,Gi.z*=-1,S.isCubeTexture&&S.isRenderTargetTexture===!1&&(Gi.y*=-1,Gi.z*=-1),d.material.uniforms.envMap.value=S,d.material.uniforms.flipEnvMap.value=S.isCubeTexture&&S.isRenderTargetTexture===!1?-1:1,d.material.uniforms.backgroundBlurriness.value=M.backgroundBlurriness,d.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,d.material.uniforms.backgroundRotation.value.setFromMatrix4(Vy.makeRotationFromEuler(Gi)),d.material.toneMapped=Qt.getTransfer(S.colorSpace)!==ie,(u!==S||h!==S.version||p!==n.toneMapping)&&(d.material.needsUpdate=!0,u=S,h=S.version,p=n.toneMapping),d.layers.enableAll(),b.unshift(d,d.geometry,d.material,0,0,null)):S&&S.isTexture&&(c===void 0&&(c=new te(new ca(2,2),new Ln({name:"BackgroundMaterial",uniforms:Ks(An.background.uniforms),vertexShader:An.background.vertexShader,fragmentShader:An.background.fragmentShader,side:vi,depthTest:!1,depthWrite:!1,fog:!1})),c.geometry.deleteAttribute("normal"),Object.defineProperty(c.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(c)),c.material.uniforms.t2D.value=S,c.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,c.material.toneMapped=Qt.getTransfer(S.colorSpace)!==ie,S.matrixAutoUpdate===!0&&S.updateMatrix(),c.material.uniforms.uvTransform.value.copy(S.matrix),(u!==S||h!==S.version||p!==n.toneMapping)&&(c.material.needsUpdate=!0,u=S,h=S.version,p=n.toneMapping),c.layers.enableAll(),b.unshift(c,c.geometry,c.material,0,0,null))}function v(b,M){b.getRGB(ko,Vf(n)),i.buffers.color.setClear(ko.r,ko.g,ko.b,M,o)}return{getClearColor:function(){return a},setClearColor:function(b,M=1){a.set(b),l=M,v(a,l)},getClearAlpha:function(){return l},setClearAlpha:function(b){l=b,v(a,l)},render:y,addToRenderList:m}}function Gy(n,t){let e=n.getParameter(n.MAX_VERTEX_ATTRIBS),i={},s=h(null),r=s,o=!1;function a(w,L,U,O,F){let P=!1,B=u(O,U,L);r!==B&&(r=B,c(r.object)),P=p(w,O,U,F),P&&f(w,O,U,F),F!==null&&t.update(F,n.ELEMENT_ARRAY_BUFFER),(P||o)&&(o=!1,S(w,L,U,O),F!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,t.get(F).buffer))}function l(){return n.createVertexArray()}function c(w){return n.bindVertexArray(w)}function d(w){return n.deleteVertexArray(w)}function u(w,L,U){let O=U.wireframe===!0,F=i[w.id];F===void 0&&(F={},i[w.id]=F);let P=F[L.id];P===void 0&&(P={},F[L.id]=P);let B=P[O];return B===void 0&&(B=h(l()),P[O]=B),B}function h(w){let L=[],U=[],O=[];for(let F=0;F<e;F++)L[F]=0,U[F]=0,O[F]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:L,enabledAttributes:U,attributeDivisors:O,object:w,attributes:{},index:null}}function p(w,L,U,O){let F=r.attributes,P=L.attributes,B=0,G=U.getAttributes();for(let I in G)if(G[I].location>=0){let Z=F[I],j=P[I];if(j===void 0&&(I==="instanceMatrix"&&w.instanceMatrix&&(j=w.instanceMatrix),I==="instanceColor"&&w.instanceColor&&(j=w.instanceColor)),Z===void 0||Z.attribute!==j||j&&Z.data!==j.data)return!0;B++}return r.attributesNum!==B||r.index!==O}function f(w,L,U,O){let F={},P=L.attributes,B=0,G=U.getAttributes();for(let I in G)if(G[I].location>=0){let Z=P[I];Z===void 0&&(I==="instanceMatrix"&&w.instanceMatrix&&(Z=w.instanceMatrix),I==="instanceColor"&&w.instanceColor&&(Z=w.instanceColor));let j={};j.attribute=Z,Z&&Z.data&&(j.data=Z.data),F[I]=j,B++}r.attributes=F,r.attributesNum=B,r.index=O}function y(){let w=r.newAttributes;for(let L=0,U=w.length;L<U;L++)w[L]=0}function m(w){v(w,0)}function v(w,L){let U=r.newAttributes,O=r.enabledAttributes,F=r.attributeDivisors;U[w]=1,O[w]===0&&(n.enableVertexAttribArray(w),O[w]=1),F[w]!==L&&(n.vertexAttribDivisor(w,L),F[w]=L)}function b(){let w=r.newAttributes,L=r.enabledAttributes;for(let U=0,O=L.length;U<O;U++)L[U]!==w[U]&&(n.disableVertexAttribArray(U),L[U]=0)}function M(w,L,U,O,F,P,B){B===!0?n.vertexAttribIPointer(w,L,U,F,P):n.vertexAttribPointer(w,L,U,O,F,P)}function S(w,L,U,O){y();let F=O.attributes,P=U.getAttributes(),B=L.defaultAttributeValues;for(let G in P){let I=P[G];if(I.location>=0){let J=F[G];if(J===void 0&&(G==="instanceMatrix"&&w.instanceMatrix&&(J=w.instanceMatrix),G==="instanceColor"&&w.instanceColor&&(J=w.instanceColor)),J!==void 0){let Z=J.normalized,j=J.itemSize,Y=t.get(J);if(Y===void 0)continue;let ht=Y.buffer,W=Y.type,et=Y.bytesPerElement,lt=W===n.INT||W===n.UNSIGNED_INT||J.gpuType===wd;if(J.isInterleavedBufferAttribute){let rt=J.data,yt=rt.stride,gt=J.offset;if(rt.isInstancedInterleavedBuffer){for(let Dt=0;Dt<I.locationSize;Dt++)v(I.location+Dt,rt.meshPerAttribute);w.isInstancedMesh!==!0&&O._maxInstanceCount===void 0&&(O._maxInstanceCount=rt.meshPerAttribute*rt.count)}else for(let Dt=0;Dt<I.locationSize;Dt++)m(I.location+Dt);n.bindBuffer(n.ARRAY_BUFFER,ht);for(let Dt=0;Dt<I.locationSize;Dt++)M(I.location+Dt,j/I.locationSize,W,Z,yt*et,(gt+j/I.locationSize*Dt)*et,lt)}else{if(J.isInstancedBufferAttribute){for(let rt=0;rt<I.locationSize;rt++)v(I.location+rt,J.meshPerAttribute);w.isInstancedMesh!==!0&&O._maxInstanceCount===void 0&&(O._maxInstanceCount=J.meshPerAttribute*J.count)}else for(let rt=0;rt<I.locationSize;rt++)m(I.location+rt);n.bindBuffer(n.ARRAY_BUFFER,ht);for(let rt=0;rt<I.locationSize;rt++)M(I.location+rt,j/I.locationSize,W,Z,j*et,j/I.locationSize*rt*et,lt)}}else if(B!==void 0){let Z=B[G];if(Z!==void 0)switch(Z.length){case 2:n.vertexAttrib2fv(I.location,Z);break;case 3:n.vertexAttrib3fv(I.location,Z);break;case 4:n.vertexAttrib4fv(I.location,Z);break;default:n.vertexAttrib1fv(I.location,Z)}}}}b()}function C(){_();for(let w in i){let L=i[w];for(let U in L){let O=L[U];for(let F in O)d(O[F].object),delete O[F];delete L[U]}delete i[w]}}function E(w){if(i[w.id]===void 0)return;let L=i[w.id];for(let U in L){let O=L[U];for(let F in O)d(O[F].object),delete O[F];delete L[U]}delete i[w.id]}function A(w){for(let L in i){let U=i[L];if(U[w.id]===void 0)continue;let O=U[w.id];for(let F in O)d(O[F].object),delete O[F];delete U[w.id]}}function _(){x(),o=!0,r!==s&&(r=s,c(r.object))}function x(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:a,reset:_,resetDefaultState:x,dispose:C,releaseStatesOfGeometry:E,releaseStatesOfProgram:A,initAttributes:y,enableAttribute:m,disableUnusedAttributes:b}}function qy(n,t,e){let i;function s(c){i=c}function r(c,d){n.drawArrays(i,c,d),e.update(d,i,1)}function o(c,d,u){u!==0&&(n.drawArraysInstanced(i,c,d,u),e.update(d,i,u))}function a(c,d,u){if(u===0)return;t.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i,c,0,d,0,u);let p=0;for(let f=0;f<u;f++)p+=d[f];e.update(p,i,1)}function l(c,d,u,h){if(u===0)return;let p=t.get("WEBGL_multi_draw");if(p===null)for(let f=0;f<c.length;f++)o(c[f],d[f],h[f]);else{p.multiDrawArraysInstancedWEBGL(i,c,0,d,0,h,0,u);let f=0;for(let y=0;y<u;y++)f+=d[y];for(let y=0;y<h.length;y++)e.update(f,i,h[y])}}this.setMode=s,this.render=r,this.renderInstances=o,this.renderMultiDraw=a,this.renderMultiDrawInstances=l}function Xy(n,t,e,i){let s;function r(){if(s!==void 0)return s;if(t.has("EXT_texture_filter_anisotropic")===!0){let E=t.get("EXT_texture_filter_anisotropic");s=n.getParameter(E.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function o(E){return!(E!==hn&&i.convert(E)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(E){let A=E===Nr&&(t.has("EXT_color_buffer_half_float")||t.has("EXT_color_buffer_float"));return!(E!==Zn&&i.convert(E)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_TYPE)&&E!==Yn&&!A)}function l(E){if(E==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";E="mediump"}return E==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=e.precision!==void 0?e.precision:"highp",d=l(c);d!==c&&(console.warn("THREE.WebGLRenderer:",c,"not supported, using",d,"instead."),c=d);let u=e.logarithmicDepthBuffer===!0,h=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),p=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),f=n.getParameter(n.MAX_TEXTURE_SIZE),y=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),m=n.getParameter(n.MAX_VERTEX_ATTRIBS),v=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),b=n.getParameter(n.MAX_VARYING_VECTORS),M=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),S=p>0,C=n.getParameter(n.MAX_SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:l,textureFormatReadable:o,textureTypeReadable:a,precision:c,logarithmicDepthBuffer:u,maxTextures:h,maxVertexTextures:p,maxTextureSize:f,maxCubemapSize:y,maxAttributes:m,maxVertexUniforms:v,maxVaryings:b,maxFragmentUniforms:M,vertexTextures:S,maxSamples:C}}function Yy(n){let t=this,e=null,i=0,s=!1,r=!1,o=new Xn,a=new Bt,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(u,h){let p=u.length!==0||h||i!==0||s;return s=h,i=u.length,p},this.beginShadows=function(){r=!0,d(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(u,h){e=d(u,h,0)},this.setState=function(u,h,p){let f=u.clippingPlanes,y=u.clipIntersection,m=u.clipShadows,v=n.get(u);if(!s||f===null||f.length===0||r&&!m)r?d(null):c();else{let b=r?0:i,M=b*4,S=v.clippingState||null;l.value=S,S=d(f,h,M,p);for(let C=0;C!==M;++C)S[C]=e[C];v.clippingState=S,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=b}};function c(){l.value!==e&&(l.value=e,l.needsUpdate=i>0),t.numPlanes=i,t.numIntersection=0}function d(u,h,p,f){let y=u!==null?u.length:0,m=null;if(y!==0){if(m=l.value,f!==!0||m===null){let v=p+y*4,b=h.matrixWorldInverse;a.getNormalMatrix(b),(m===null||m.length<v)&&(m=new Float32Array(v));for(let M=0,S=p;M!==y;++M,S+=4)o.copy(u[M]).applyMatrix4(b,a),o.normal.toArray(m,S),m[S+3]=o.constant}l.value=m,l.needsUpdate=!0}return t.numPlanes=y,t.numIntersection=0,m}}function Ky(n){let t=new WeakMap;function e(o,a){return a===lc?o.mapping=Gs:a===cc&&(o.mapping=qs),o}function i(o){if(o&&o.isTexture){let a=o.mapping;if(a===lc||a===cc)if(t.has(o)){let l=t.get(o).texture;return e(l,o.mapping)}else{let l=o.image;if(l&&l.height>0){let c=new Gc(l.height);return c.fromEquirectangularTexture(n,o),t.set(o,c),o.addEventListener("dispose",s),e(c.texture,o.mapping)}else return null}}return o}function s(o){let a=o.target;a.removeEventListener("dispose",s);let l=t.get(a);l!==void 0&&(t.delete(a),l.dispose())}function r(){t=new WeakMap}return{get:i,dispose:r}}var da=class extends aa{constructor(t=-1,e=1,i=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=t,this.right=e,this.top=i,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.left=t.left,this.right=t.right,this.top=t.top,this.bottom=t.bottom,this.near=t.near,this.far=t.far,this.zoom=t.zoom,this.view=t.view===null?null:Object.assign({},t.view),this}setViewOffset(t,e,i,s,r,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=i,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let t=(this.right-this.left)/(2*this.zoom),e=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=i-t,o=i+t,a=s+e,l=s-e;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,d=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,o=r+c*this.view.width,a-=d*this.view.offsetY,l=a-d*this.view.height}this.projectionMatrix.makeOrthographic(r,o,a,l,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);return e.object.zoom=this.zoom,e.object.left=this.left,e.object.right=this.right,e.object.top=this.top,e.object.bottom=this.bottom,e.object.near=this.near,e.object.far=this.far,this.view!==null&&(e.object.view=Object.assign({},this.view)),e}},Bs=4,Gh=[.125,.215,.35,.446,.526,.582],Ki=20,Jl=new da,qh=new Lt,jl=null,Ql=0,tc=0,ec=!1,Xi=(1+Math.sqrt(5))/2,Ds=1/Xi,Xh=[new $(-Xi,Ds,0),new $(Xi,Ds,0),new $(-Ds,0,Xi),new $(Ds,0,Xi),new $(0,Xi,-Ds),new $(0,Xi,Ds),new $(-1,1,-1),new $(1,1,-1),new $(-1,1,1),new $(1,1,1)],ua=class{constructor(t){this._renderer=t,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(t,e=0,i=.1,s=100){jl=this._renderer.getRenderTarget(),Ql=this._renderer.getActiveCubeFace(),tc=this._renderer.getActiveMipmapLevel(),ec=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(256);let r=this._allocateTargets();return r.depthBuffer=!0,this._sceneToCubeUV(t,i,s,r),e>0&&this._blur(r,0,0,e),this._applyPMREM(r),this._cleanup(r),r}fromEquirectangular(t,e=null){return this._fromTexture(t,e)}fromCubemap(t,e=null){return this._fromTexture(t,e)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Zh(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Kh(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(t){this._lodMax=Math.floor(Math.log2(t)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let t=0;t<this._lodPlanes.length;t++)this._lodPlanes[t].dispose()}_cleanup(t){this._renderer.setRenderTarget(jl,Ql,tc),this._renderer.xr.enabled=ec,t.scissorTest=!1,Do(t,0,0,t.width,t.height)}_fromTexture(t,e){t.mapping===Gs||t.mapping===qs?this._setSize(t.image.length===0?16:t.image[0].width||t.image[0].image.width):this._setSize(t.image.width/4),jl=this._renderer.getRenderTarget(),Ql=this._renderer.getActiveCubeFace(),tc=this._renderer.getActiveMipmapLevel(),ec=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;let i=e||this._allocateTargets();return this._textureToCubeUV(t,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){let t=3*Math.max(this._cubeSize,112),e=4*this._cubeSize,i={magFilter:un,minFilter:un,generateMipmaps:!1,type:Nr,format:hn,colorSpace:_i,depthBuffer:!1},s=Yh(t,e,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==t||this._pingPongRenderTarget.height!==e){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Yh(t,e,i);let{_lodMax:r}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=Zy(r)),this._blurMaterial=Jy(r,t,e)}return s}_compileMaterial(t){let e=new te(this._lodPlanes[0],t);this._renderer.compile(e,Jl)}_sceneToCubeUV(t,e,i,s){let a=new Oe(90,1,e,i),l=[1,-1,1,1,1,1],c=[1,1,1,-1,-1,-1],d=this._renderer,u=d.autoClear,h=d.toneMapping;d.getClearColor(qh),d.toneMapping=mi,d.autoClear=!1;let p=new sa({name:"PMREM.Background",side:Be,depthWrite:!1,depthTest:!1}),f=new te(new ns,p),y=!1,m=t.background;m?m.isColor&&(p.color.copy(m),t.background=null,y=!0):(p.color.copy(qh),y=!0);for(let v=0;v<6;v++){let b=v%3;b===0?(a.up.set(0,l[v],0),a.lookAt(c[v],0,0)):b===1?(a.up.set(0,0,l[v]),a.lookAt(0,c[v],0)):(a.up.set(0,l[v],0),a.lookAt(0,0,c[v]));let M=this._cubeSize;Do(s,b*M,v>2?M:0,M,M),d.setRenderTarget(s),y&&d.render(f,a),d.render(t,a)}f.geometry.dispose(),f.material.dispose(),d.toneMapping=h,d.autoClear=u,t.background=m}_textureToCubeUV(t,e){let i=this._renderer,s=t.mapping===Gs||t.mapping===qs;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=Zh()),this._cubemapMaterial.uniforms.flipEnvMap.value=t.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Kh());let r=s?this._cubemapMaterial:this._equirectMaterial,o=new te(this._lodPlanes[0],r),a=r.uniforms;a.envMap.value=t;let l=this._cubeSize;Do(e,0,0,3*l,2*l),i.setRenderTarget(e),i.render(o,Jl)}_applyPMREM(t){let e=this._renderer,i=e.autoClear;e.autoClear=!1;let s=this._lodPlanes.length;for(let r=1;r<s;r++){let o=Math.sqrt(this._sigmas[r]*this._sigmas[r]-this._sigmas[r-1]*this._sigmas[r-1]),a=Xh[(s-r-1)%Xh.length];this._blur(t,r-1,r,o,a)}e.autoClear=i}_blur(t,e,i,s,r){let o=this._pingPongRenderTarget;this._halfBlur(t,o,e,i,s,"latitudinal",r),this._halfBlur(o,t,i,i,s,"longitudinal",r)}_halfBlur(t,e,i,s,r,o,a){let l=this._renderer,c=this._blurMaterial;o!=="latitudinal"&&o!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");let d=3,u=new te(this._lodPlanes[s],c),h=c.uniforms,p=this._sizeLods[i]-1,f=isFinite(r)?Math.PI/(2*p):2*Math.PI/(2*Ki-1),y=r/f,m=isFinite(r)?1+Math.floor(d*y):Ki;m>Ki&&console.warn(`sigmaRadians, ${r}, is too large and will clip, as it requested ${m} samples when the maximum is set to ${Ki}`);let v=[],b=0;for(let A=0;A<Ki;++A){let _=A/y,x=Math.exp(-_*_/2);v.push(x),A===0?b+=x:A<m&&(b+=2*x)}for(let A=0;A<v.length;A++)v[A]=v[A]/b;h.envMap.value=t.texture,h.samples.value=m,h.weights.value=v,h.latitudinal.value=o==="latitudinal",a&&(h.poleAxis.value=a);let{_lodMax:M}=this;h.dTheta.value=f,h.mipInt.value=M-i;let S=this._sizeLods[s],C=3*S*(s>M-Bs?s-M+Bs:0),E=4*(this._cubeSize-S);Do(e,C,E,3*S,2*S),l.setRenderTarget(e),l.render(u,Jl)}};function Zy(n){let t=[],e=[],i=[],s=n,r=n-Bs+1+Gh.length;for(let o=0;o<r;o++){let a=Math.pow(2,s);e.push(a);let l=1/a;o>n-Bs?l=Gh[o-n+Bs-1]:o===0&&(l=0),i.push(l);let c=1/(a-2),d=-c,u=1+c,h=[d,d,u,d,u,u,d,d,u,u,d,u],p=6,f=6,y=3,m=2,v=1,b=new Float32Array(y*f*p),M=new Float32Array(m*f*p),S=new Float32Array(v*f*p);for(let E=0;E<p;E++){let A=E%3*2/3-1,_=E>2?0:-1,x=[A,_,0,A+2/3,_,0,A+2/3,_+1,0,A,_,0,A+2/3,_+1,0,A,_+1,0];b.set(x,y*f*E),M.set(h,m*f*E);let w=[E,E,E,E,E,E];S.set(w,v*f*E)}let C=new Ae;C.setAttribute("position",new Xe(b,y)),C.setAttribute("uv",new Xe(M,m)),C.setAttribute("faceIndex",new Xe(S,v)),t.push(C),s>Bs&&s--}return{lodPlanes:t,sizeLods:e,sigmas:i}}function Yh(n,t,e){let i=new Jn(n,t,e);return i.texture.mapping=Ca,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function Do(n,t,e,i,s){n.viewport.set(t,e,i,s),n.scissor.set(t,e,i,s)}function Jy(n,t,e){let i=new Float32Array(Ki),s=new $(0,1,0);return new Ln({name:"SphericalGaussianBlur",defines:{n:Ki,CUBEUV_TEXEL_WIDTH:1/t,CUBEUV_TEXEL_HEIGHT:1/e,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:Rd(),fragmentShader:`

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
		`,blending:pi,depthTest:!1,depthWrite:!1})}function Kh(){return new Ln({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:Rd(),fragmentShader:`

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
		`,blending:pi,depthTest:!1,depthWrite:!1})}function Zh(){return new Ln({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:Rd(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:pi,depthTest:!1,depthWrite:!1})}function Rd(){return`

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
	`}function jy(n){let t=new WeakMap,e=null;function i(a){if(a&&a.isTexture){let l=a.mapping,c=l===lc||l===cc,d=l===Gs||l===qs;if(c||d){let u=t.get(a),h=u!==void 0?u.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==h)return e===null&&(e=new ua(n)),u=c?e.fromEquirectangular(a,u):e.fromCubemap(a,u),u.texture.pmremVersion=a.pmremVersion,t.set(a,u),u.texture;if(u!==void 0)return u.texture;{let p=a.image;return c&&p&&p.height>0||d&&p&&s(p)?(e===null&&(e=new ua(n)),u=c?e.fromEquirectangular(a):e.fromCubemap(a),u.texture.pmremVersion=a.pmremVersion,t.set(a,u),a.addEventListener("dispose",r),u.texture):null}}}return a}function s(a){let l=0,c=6;for(let d=0;d<c;d++)a[d]!==void 0&&l++;return l===c}function r(a){let l=a.target;l.removeEventListener("dispose",r);let c=t.get(l);c!==void 0&&(t.delete(l),c.dispose())}function o(){t=new WeakMap,e!==null&&(e.dispose(),e=null)}return{get:i,dispose:o}}function Qy(n){let t={};function e(i){if(t[i]!==void 0)return t[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return t[i]=s,s}return{has:function(i){return e(i)!==null},init:function(){e("EXT_color_buffer_float"),e("WEBGL_clip_cull_distance"),e("OES_texture_float_linear"),e("EXT_color_buffer_half_float"),e("WEBGL_multisampled_render_to_texture"),e("WEBGL_render_shared_exponent")},get:function(i){let s=e(i);return s===null&&Cd("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function tx(n,t,e,i){let s={},r=new WeakMap;function o(u){let h=u.target;h.index!==null&&t.remove(h.index);for(let f in h.attributes)t.remove(h.attributes[f]);for(let f in h.morphAttributes){let y=h.morphAttributes[f];for(let m=0,v=y.length;m<v;m++)t.remove(y[m])}h.removeEventListener("dispose",o),delete s[h.id];let p=r.get(h);p&&(t.remove(p),r.delete(h)),i.releaseStatesOfGeometry(h),h.isInstancedBufferGeometry===!0&&delete h._maxInstanceCount,e.memory.geometries--}function a(u,h){return s[h.id]===!0||(h.addEventListener("dispose",o),s[h.id]=!0,e.memory.geometries++),h}function l(u){let h=u.attributes;for(let f in h)t.update(h[f],n.ARRAY_BUFFER);let p=u.morphAttributes;for(let f in p){let y=p[f];for(let m=0,v=y.length;m<v;m++)t.update(y[m],n.ARRAY_BUFFER)}}function c(u){let h=[],p=u.index,f=u.attributes.position,y=0;if(p!==null){let b=p.array;y=p.version;for(let M=0,S=b.length;M<S;M+=3){let C=b[M+0],E=b[M+1],A=b[M+2];h.push(C,E,E,A,A,C)}}else if(f!==void 0){let b=f.array;y=f.version;for(let M=0,S=b.length/3-1;M<S;M+=3){let C=M+0,E=M+1,A=M+2;h.push(C,E,E,A,A,C)}}else return;let m=new(Hf(h)?oa:ra)(h,1);m.version=y;let v=r.get(u);v&&t.remove(v),r.set(u,m)}function d(u){let h=r.get(u);if(h){let p=u.index;p!==null&&h.version<p.version&&c(u)}else c(u);return r.get(u)}return{get:a,update:l,getWireframeAttribute:d}}function ex(n,t,e){let i;function s(h){i=h}let r,o;function a(h){r=h.type,o=h.bytesPerElement}function l(h,p){n.drawElements(i,p,r,h*o),e.update(p,i,1)}function c(h,p,f){f!==0&&(n.drawElementsInstanced(i,p,r,h*o,f),e.update(p,i,f))}function d(h,p,f){if(f===0)return;t.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i,p,0,r,h,0,f);let m=0;for(let v=0;v<f;v++)m+=p[v];e.update(m,i,1)}function u(h,p,f,y){if(f===0)return;let m=t.get("WEBGL_multi_draw");if(m===null)for(let v=0;v<h.length;v++)c(h[v]/o,p[v],y[v]);else{m.multiDrawElementsInstancedWEBGL(i,p,0,r,h,0,y,0,f);let v=0;for(let b=0;b<f;b++)v+=p[b];for(let b=0;b<y.length;b++)e.update(v,i,y[b])}}this.setMode=s,this.setIndex=a,this.render=l,this.renderInstances=c,this.renderMultiDraw=d,this.renderMultiDrawInstances=u}function nx(n){let t={geometries:0,textures:0},e={frame:0,calls:0,triangles:0,points:0,lines:0};function i(r,o,a){switch(e.calls++,o){case n.TRIANGLES:e.triangles+=a*(r/3);break;case n.LINES:e.lines+=a*(r/2);break;case n.LINE_STRIP:e.lines+=a*(r-1);break;case n.LINE_LOOP:e.lines+=a*r;break;case n.POINTS:e.points+=a*r;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",o);break}}function s(){e.calls=0,e.triangles=0,e.points=0,e.lines=0}return{memory:t,render:e,programs:null,autoReset:!0,reset:s,update:i}}function ix(n,t,e){let i=new WeakMap,s=new we;function r(o,a,l){let c=o.morphTargetInfluences,d=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,u=d!==void 0?d.length:0,h=i.get(a);if(h===void 0||h.count!==u){let x=function(){A.dispose(),i.delete(a),a.removeEventListener("dispose",x)};h!==void 0&&h.texture.dispose();let p=a.morphAttributes.position!==void 0,f=a.morphAttributes.normal!==void 0,y=a.morphAttributes.color!==void 0,m=a.morphAttributes.position||[],v=a.morphAttributes.normal||[],b=a.morphAttributes.color||[],M=0;p===!0&&(M=1),f===!0&&(M=2),y===!0&&(M=3);let S=a.attributes.position.count*M,C=1;S>t.maxTextureSize&&(C=Math.ceil(S/t.maxTextureSize),S=t.maxTextureSize);let E=new Float32Array(S*C*4*u),A=new na(E,S,C,u);A.type=Yn,A.needsUpdate=!0;let _=M*4;for(let w=0;w<u;w++){let L=m[w],U=v[w],O=b[w],F=S*C*4*w;for(let P=0;P<L.count;P++){let B=P*_;p===!0&&(s.fromBufferAttribute(L,P),E[F+B+0]=s.x,E[F+B+1]=s.y,E[F+B+2]=s.z,E[F+B+3]=0),f===!0&&(s.fromBufferAttribute(U,P),E[F+B+4]=s.x,E[F+B+5]=s.y,E[F+B+6]=s.z,E[F+B+7]=0),y===!0&&(s.fromBufferAttribute(O,P),E[F+B+8]=s.x,E[F+B+9]=s.y,E[F+B+10]=s.z,E[F+B+11]=O.itemSize===4?s.w:1)}}h={count:u,texture:A,size:new Pt(S,C)},i.set(a,h),a.addEventListener("dispose",x)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)l.getUniforms().setValue(n,"morphTexture",o.morphTexture,e);else{let p=0;for(let y=0;y<c.length;y++)p+=c[y];let f=a.morphTargetsRelative?1:1-p;l.getUniforms().setValue(n,"morphTargetBaseInfluence",f),l.getUniforms().setValue(n,"morphTargetInfluences",c)}l.getUniforms().setValue(n,"morphTargetsTexture",h.texture,e),l.getUniforms().setValue(n,"morphTargetsTextureSize",h.size)}return{update:r}}function sx(n,t,e,i){let s=new WeakMap;function r(l){let c=i.render.frame,d=l.geometry,u=t.get(l,d);if(s.get(u)!==c&&(t.update(u),s.set(u,c)),l.isInstancedMesh&&(l.hasEventListener("dispose",a)===!1&&l.addEventListener("dispose",a),s.get(l)!==c&&(e.update(l.instanceMatrix,n.ARRAY_BUFFER),l.instanceColor!==null&&e.update(l.instanceColor,n.ARRAY_BUFFER),s.set(l,c))),l.isSkinnedMesh){let h=l.skeleton;s.get(h)!==c&&(h.update(),s.set(h,c))}return u}function o(){s=new WeakMap}function a(l){let c=l.target;c.removeEventListener("dispose",a),e.remove(c.instanceMatrix),c.instanceColor!==null&&e.remove(c.instanceColor)}return{update:r,dispose:o}}var ha=class extends Ye{constructor(t,e,i,s,r,o,a,l,c,d=$s){if(d!==$s&&d!==Ys)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");i===void 0&&d===$s&&(i=Qi),i===void 0&&d===Ys&&(i=Xs),super(null,s,r,o,a,l,d,i,c),this.isDepthTexture=!0,this.image={width:t,height:e},this.magFilter=a!==void 0?a:en,this.minFilter=l!==void 0?l:en,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(t){return super.copy(t),this.compareFunction=t.compareFunction,this}toJSON(t){let e=super.toJSON(t);return this.compareFunction!==null&&(e.compareFunction=this.compareFunction),e}},Gf=new Ye,Jh=new ha(1,1),qf=new na,Xf=new Vc,Yf=new la,jh=[],Qh=[],tf=new Float32Array(16),ef=new Float32Array(9),nf=new Float32Array(4);function Js(n,t,e){let i=n[0];if(i<=0||i>0)return n;let s=t*e,r=jh[s];if(r===void 0&&(r=new Float32Array(s),jh[s]=r),t!==0){i.toArray(r,0);for(let o=1,a=0;o!==t;++o)a+=e,n[o].toArray(r,a)}return r}function be(n,t){if(n.length!==t.length)return!1;for(let e=0,i=n.length;e<i;e++)if(n[e]!==t[e])return!1;return!0}function Se(n,t){for(let e=0,i=t.length;e<i;e++)n[e]=t[e]}function La(n,t){let e=Qh[t];e===void 0&&(e=new Int32Array(t),Qh[t]=e);for(let i=0;i!==t;++i)e[i]=n.allocateTextureUnit();return e}function rx(n,t){let e=this.cache;e[0]!==t&&(n.uniform1f(this.addr,t),e[0]=t)}function ox(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(n.uniform2f(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(be(e,t))return;n.uniform2fv(this.addr,t),Se(e,t)}}function ax(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(n.uniform3f(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else if(t.r!==void 0)(e[0]!==t.r||e[1]!==t.g||e[2]!==t.b)&&(n.uniform3f(this.addr,t.r,t.g,t.b),e[0]=t.r,e[1]=t.g,e[2]=t.b);else{if(be(e,t))return;n.uniform3fv(this.addr,t),Se(e,t)}}function lx(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(n.uniform4f(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(be(e,t))return;n.uniform4fv(this.addr,t),Se(e,t)}}function cx(n,t){let e=this.cache,i=t.elements;if(i===void 0){if(be(e,t))return;n.uniformMatrix2fv(this.addr,!1,t),Se(e,t)}else{if(be(e,i))return;nf.set(i),n.uniformMatrix2fv(this.addr,!1,nf),Se(e,i)}}function dx(n,t){let e=this.cache,i=t.elements;if(i===void 0){if(be(e,t))return;n.uniformMatrix3fv(this.addr,!1,t),Se(e,t)}else{if(be(e,i))return;ef.set(i),n.uniformMatrix3fv(this.addr,!1,ef),Se(e,i)}}function ux(n,t){let e=this.cache,i=t.elements;if(i===void 0){if(be(e,t))return;n.uniformMatrix4fv(this.addr,!1,t),Se(e,t)}else{if(be(e,i))return;tf.set(i),n.uniformMatrix4fv(this.addr,!1,tf),Se(e,i)}}function hx(n,t){let e=this.cache;e[0]!==t&&(n.uniform1i(this.addr,t),e[0]=t)}function fx(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(n.uniform2i(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(be(e,t))return;n.uniform2iv(this.addr,t),Se(e,t)}}function px(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(n.uniform3i(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(be(e,t))return;n.uniform3iv(this.addr,t),Se(e,t)}}function mx(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(n.uniform4i(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(be(e,t))return;n.uniform4iv(this.addr,t),Se(e,t)}}function gx(n,t){let e=this.cache;e[0]!==t&&(n.uniform1ui(this.addr,t),e[0]=t)}function vx(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(n.uniform2ui(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(be(e,t))return;n.uniform2uiv(this.addr,t),Se(e,t)}}function yx(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(n.uniform3ui(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(be(e,t))return;n.uniform3uiv(this.addr,t),Se(e,t)}}function xx(n,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(n.uniform4ui(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(be(e,t))return;n.uniform4uiv(this.addr,t),Se(e,t)}}function _x(n,t,e){let i=this.cache,s=e.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let r;this.type===n.SAMPLER_2D_SHADOW?(Jh.compareFunction=zf,r=Jh):r=Gf,e.setTexture2D(t||r,s)}function wx(n,t,e){let i=this.cache,s=e.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),e.setTexture3D(t||Xf,s)}function bx(n,t,e){let i=this.cache,s=e.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),e.setTextureCube(t||Yf,s)}function Sx(n,t,e){let i=this.cache,s=e.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),e.setTexture2DArray(t||qf,s)}function Mx(n){switch(n){case 5126:return rx;case 35664:return ox;case 35665:return ax;case 35666:return lx;case 35674:return cx;case 35675:return dx;case 35676:return ux;case 5124:case 35670:return hx;case 35667:case 35671:return fx;case 35668:case 35672:return px;case 35669:case 35673:return mx;case 5125:return gx;case 36294:return vx;case 36295:return yx;case 36296:return xx;case 35678:case 36198:case 36298:case 36306:case 35682:return _x;case 35679:case 36299:case 36307:return wx;case 35680:case 36300:case 36308:case 36293:return bx;case 36289:case 36303:case 36311:case 36292:return Sx}}function Ex(n,t){n.uniform1fv(this.addr,t)}function Ax(n,t){let e=Js(t,this.size,2);n.uniform2fv(this.addr,e)}function Tx(n,t){let e=Js(t,this.size,3);n.uniform3fv(this.addr,e)}function Cx(n,t){let e=Js(t,this.size,4);n.uniform4fv(this.addr,e)}function Rx(n,t){let e=Js(t,this.size,4);n.uniformMatrix2fv(this.addr,!1,e)}function Lx(n,t){let e=Js(t,this.size,9);n.uniformMatrix3fv(this.addr,!1,e)}function Px(n,t){let e=Js(t,this.size,16);n.uniformMatrix4fv(this.addr,!1,e)}function Ix(n,t){n.uniform1iv(this.addr,t)}function kx(n,t){n.uniform2iv(this.addr,t)}function Dx(n,t){n.uniform3iv(this.addr,t)}function Nx(n,t){n.uniform4iv(this.addr,t)}function Ux(n,t){n.uniform1uiv(this.addr,t)}function Ox(n,t){n.uniform2uiv(this.addr,t)}function Fx(n,t){n.uniform3uiv(this.addr,t)}function Bx(n,t){n.uniform4uiv(this.addr,t)}function zx(n,t,e){let i=this.cache,s=t.length,r=La(e,s);be(i,r)||(n.uniform1iv(this.addr,r),Se(i,r));for(let o=0;o!==s;++o)e.setTexture2D(t[o]||Gf,r[o])}function Hx(n,t,e){let i=this.cache,s=t.length,r=La(e,s);be(i,r)||(n.uniform1iv(this.addr,r),Se(i,r));for(let o=0;o!==s;++o)e.setTexture3D(t[o]||Xf,r[o])}function $x(n,t,e){let i=this.cache,s=t.length,r=La(e,s);be(i,r)||(n.uniform1iv(this.addr,r),Se(i,r));for(let o=0;o!==s;++o)e.setTextureCube(t[o]||Yf,r[o])}function Vx(n,t,e){let i=this.cache,s=t.length,r=La(e,s);be(i,r)||(n.uniform1iv(this.addr,r),Se(i,r));for(let o=0;o!==s;++o)e.setTexture2DArray(t[o]||qf,r[o])}function Wx(n){switch(n){case 5126:return Ex;case 35664:return Ax;case 35665:return Tx;case 35666:return Cx;case 35674:return Rx;case 35675:return Lx;case 35676:return Px;case 5124:case 35670:return Ix;case 35667:case 35671:return kx;case 35668:case 35672:return Dx;case 35669:case 35673:return Nx;case 5125:return Ux;case 36294:return Ox;case 36295:return Fx;case 36296:return Bx;case 35678:case 36198:case 36298:case 36306:case 35682:return zx;case 35679:case 36299:case 36307:return Hx;case 35680:case 36300:case 36308:case 36293:return $x;case 36289:case 36303:case 36311:case 36292:return Vx}}var qc=class{constructor(t,e,i){this.id=t,this.addr=i,this.cache=[],this.type=e.type,this.setValue=Mx(e.type)}},Xc=class{constructor(t,e,i){this.id=t,this.addr=i,this.cache=[],this.type=e.type,this.size=e.size,this.setValue=Wx(e.type)}},Yc=class{constructor(t){this.id=t,this.seq=[],this.map={}}setValue(t,e,i){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let a=s[r];a.setValue(t,e[a.id],i)}}},nc=/(\w+)(\])?(\[|\.)?/g;function sf(n,t){n.seq.push(t),n.map[t.id]=t}function Gx(n,t,e){let i=n.name,s=i.length;for(nc.lastIndex=0;;){let r=nc.exec(i),o=nc.lastIndex,a=r[1],l=r[2]==="]",c=r[3];if(l&&(a=a|0),c===void 0||c==="["&&o+2===s){sf(e,c===void 0?new qc(a,n,t):new Xc(a,n,t));break}else{let u=e.map[a];u===void 0&&(u=new Yc(a),sf(e,u)),e=u}}}var Ws=class{constructor(t,e){this.seq=[],this.map={};let i=t.getProgramParameter(e,t.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){let r=t.getActiveUniform(e,s),o=t.getUniformLocation(e,r.name);Gx(r,o,this)}}setValue(t,e,i,s){let r=this.map[e];r!==void 0&&r.setValue(t,i,s)}setOptional(t,e,i){let s=e[i];s!==void 0&&this.setValue(t,i,s)}static upload(t,e,i,s){for(let r=0,o=e.length;r!==o;++r){let a=e[r],l=i[a.id];l.needsUpdate!==!1&&a.setValue(t,l.value,s)}}static seqWithValue(t,e){let i=[];for(let s=0,r=t.length;s!==r;++s){let o=t[s];o.id in e&&i.push(o)}return i}};function rf(n,t,e){let i=n.createShader(t);return n.shaderSource(i,e),n.compileShader(i),i}var qx=37297,Xx=0;function Yx(n,t){let e=n.split(`
`),i=[],s=Math.max(t-6,0),r=Math.min(t+6,e.length);for(let o=s;o<r;o++){let a=o+1;i.push(`${a===t?">":" "} ${a}: ${e[o]}`)}return i.join(`
`)}function Kx(n){let t=Qt.getPrimaries(Qt.workingColorSpace),e=Qt.getPrimaries(n),i;switch(t===e?i="":t===jo&&e===Jo?i="LinearDisplayP3ToLinearSRGB":t===Jo&&e===jo&&(i="LinearSRGBToLinearDisplayP3"),n){case _i:case Ra:return[i,"LinearTransferOETF"];case En:case Td:return[i,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space:",n),[i,"LinearTransferOETF"]}}function of(n,t,e){let i=n.getShaderParameter(t,n.COMPILE_STATUS),s=n.getShaderInfoLog(t).trim();if(i&&s==="")return"";let r=/ERROR: 0:(\d+)/.exec(s);if(r){let o=parseInt(r[1]);return e.toUpperCase()+`

`+s+`

`+Yx(n.getShaderSource(t),o)}else return s}function Zx(n,t){let e=Kx(t);return`vec4 ${n}( vec4 value ) { return ${e[0]}( ${e[1]}( value ) ); }`}function Jx(n,t){let e;switch(t){case Sg:e="Linear";break;case Mg:e="Reinhard";break;case Eg:e="OptimizedCineon";break;case Ag:e="ACESFilmic";break;case Cg:e="AgX";break;case Rg:e="Neutral";break;case Tg:e="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",t),e="Linear"}return"vec3 "+n+"( vec3 color ) { return "+e+"ToneMapping( color ); }"}function jx(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",n.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(Mr).join(`
`)}function Qx(n){let t=[];for(let e in n){let i=n[e];i!==!1&&t.push("#define "+e+" "+i)}return t.join(`
`)}function t_(n,t){let e={},i=n.getProgramParameter(t,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){let r=n.getActiveAttrib(t,s),o=r.name,a=1;r.type===n.FLOAT_MAT2&&(a=2),r.type===n.FLOAT_MAT3&&(a=3),r.type===n.FLOAT_MAT4&&(a=4),e[o]={type:r.type,location:n.getAttribLocation(t,o),locationSize:a}}return e}function Mr(n){return n!==""}function af(n,t){let e=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,e).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows)}function lf(n,t){return n.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}var e_=/^[ \t]*#include +<([\w\d./]+)>/gm;function Kc(n){return n.replace(e_,i_)}var n_=new Map;function i_(n,t){let e=Ft[t];if(e===void 0){let i=n_.get(t);if(i!==void 0)e=Ft[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',t,i);else throw new Error("Can not resolve #include <"+t+">")}return Kc(e)}var s_=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function cf(n){return n.replace(s_,r_)}function r_(n,t,e,i){let s="";for(let r=parseInt(t);r<parseInt(e);r++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function df(n){let t=`precision ${n.precision} float;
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
#define LOW_PRECISION`),t}function o_(n){let t="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===Af?t="SHADOWMAP_TYPE_PCF":n.shadowMapType===Km?t="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===qn&&(t="SHADOWMAP_TYPE_VSM"),t}function a_(n){let t="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case Gs:case qs:t="ENVMAP_TYPE_CUBE";break;case Ca:t="ENVMAP_TYPE_CUBE_UV";break}return t}function l_(n){let t="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case qs:t="ENVMAP_MODE_REFRACTION";break}return t}function c_(n){let t="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case Tf:t="ENVMAP_BLENDING_MULTIPLY";break;case wg:t="ENVMAP_BLENDING_MIX";break;case bg:t="ENVMAP_BLENDING_ADD";break}return t}function d_(n){let t=n.envMapCubeUVHeight;if(t===null)return null;let e=Math.log2(t)-2,i=1/t;return{texelWidth:1/(3*Math.max(Math.pow(2,e),7*16)),texelHeight:i,maxMip:e}}function u_(n,t,e,i){let s=n.getContext(),r=e.defines,o=e.vertexShader,a=e.fragmentShader,l=o_(e),c=a_(e),d=l_(e),u=c_(e),h=d_(e),p=jx(e),f=Qx(r),y=s.createProgram(),m,v,b=e.glslVersion?"#version "+e.glslVersion+`
`:"";e.isRawShaderMaterial?(m=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f].filter(Mr).join(`
`),m.length>0&&(m+=`
`),v=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f].filter(Mr).join(`
`),v.length>0&&(v+=`
`)):(m=[df(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f,e.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",e.batching?"#define USE_BATCHING":"",e.batchingColor?"#define USE_BATCHING_COLOR":"",e.instancing?"#define USE_INSTANCING":"",e.instancingColor?"#define USE_INSTANCING_COLOR":"",e.instancingMorph?"#define USE_INSTANCING_MORPH":"",e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.map?"#define USE_MAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+d:"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.displacementMap?"#define USE_DISPLACEMENTMAP":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.mapUv?"#define MAP_UV "+e.mapUv:"",e.alphaMapUv?"#define ALPHAMAP_UV "+e.alphaMapUv:"",e.lightMapUv?"#define LIGHTMAP_UV "+e.lightMapUv:"",e.aoMapUv?"#define AOMAP_UV "+e.aoMapUv:"",e.emissiveMapUv?"#define EMISSIVEMAP_UV "+e.emissiveMapUv:"",e.bumpMapUv?"#define BUMPMAP_UV "+e.bumpMapUv:"",e.normalMapUv?"#define NORMALMAP_UV "+e.normalMapUv:"",e.displacementMapUv?"#define DISPLACEMENTMAP_UV "+e.displacementMapUv:"",e.metalnessMapUv?"#define METALNESSMAP_UV "+e.metalnessMapUv:"",e.roughnessMapUv?"#define ROUGHNESSMAP_UV "+e.roughnessMapUv:"",e.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+e.anisotropyMapUv:"",e.clearcoatMapUv?"#define CLEARCOATMAP_UV "+e.clearcoatMapUv:"",e.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+e.clearcoatNormalMapUv:"",e.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+e.clearcoatRoughnessMapUv:"",e.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+e.iridescenceMapUv:"",e.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+e.iridescenceThicknessMapUv:"",e.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+e.sheenColorMapUv:"",e.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+e.sheenRoughnessMapUv:"",e.specularMapUv?"#define SPECULARMAP_UV "+e.specularMapUv:"",e.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+e.specularColorMapUv:"",e.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+e.specularIntensityMapUv:"",e.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+e.transmissionMapUv:"",e.thicknessMapUv?"#define THICKNESSMAP_UV "+e.thicknessMapUv:"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexColors?"#define USE_COLOR":"",e.vertexAlphas?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.flatShading?"#define FLAT_SHADED":"",e.skinning?"#define USE_SKINNING":"",e.morphTargets?"#define USE_MORPHTARGETS":"",e.morphNormals&&e.flatShading===!1?"#define USE_MORPHNORMALS":"",e.morphColors?"#define USE_MORPHCOLORS":"",e.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+e.morphTextureStride:"",e.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+e.morphTargetsCount:"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+l:"",e.sizeAttenuation?"#define USE_SIZEATTENUATION":"",e.numLightProbes>0?"#define USE_LIGHT_PROBES":"",e.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(Mr).join(`
`),v=[df(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f,e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",e.map?"#define USE_MAP":"",e.matcap?"#define USE_MATCAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+c:"",e.envMap?"#define "+d:"",e.envMap?"#define "+u:"",h?"#define CUBEUV_TEXEL_WIDTH "+h.texelWidth:"",h?"#define CUBEUV_TEXEL_HEIGHT "+h.texelHeight:"",h?"#define CUBEUV_MAX_MIP "+h.maxMip+".0":"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoat?"#define USE_CLEARCOAT":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.dispersion?"#define USE_DISPERSION":"",e.iridescence?"#define USE_IRIDESCENCE":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaTest?"#define USE_ALPHATEST":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.sheen?"#define USE_SHEEN":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexColors||e.instancingColor||e.batchingColor?"#define USE_COLOR":"",e.vertexAlphas?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.gradientMap?"#define USE_GRADIENTMAP":"",e.flatShading?"#define FLAT_SHADED":"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+l:"",e.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",e.numLightProbes>0?"#define USE_LIGHT_PROBES":"",e.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",e.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",e.toneMapping!==mi?"#define TONE_MAPPING":"",e.toneMapping!==mi?Ft.tonemapping_pars_fragment:"",e.toneMapping!==mi?Jx("toneMapping",e.toneMapping):"",e.dithering?"#define DITHERING":"",e.opaque?"#define OPAQUE":"",Ft.colorspace_pars_fragment,Zx("linearToOutputTexel",e.outputColorSpace),e.useDepthPacking?"#define DEPTH_PACKING "+e.depthPacking:"",`
`].filter(Mr).join(`
`)),o=Kc(o),o=af(o,e),o=lf(o,e),a=Kc(a),a=af(a,e),a=lf(a,e),o=cf(o),a=cf(a),e.isRawShaderMaterial!==!0&&(b=`#version 300 es
`,m=[p,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+m,v=["#define varying in",e.glslVersion===Eh?"":"layout(location = 0) out highp vec4 pc_fragColor;",e.glslVersion===Eh?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+v);let M=b+m+o,S=b+v+a,C=rf(s,s.VERTEX_SHADER,M),E=rf(s,s.FRAGMENT_SHADER,S);s.attachShader(y,C),s.attachShader(y,E),e.index0AttributeName!==void 0?s.bindAttribLocation(y,0,e.index0AttributeName):e.morphTargets===!0&&s.bindAttribLocation(y,0,"position"),s.linkProgram(y);function A(L){if(n.debug.checkShaderErrors){let U=s.getProgramInfoLog(y).trim(),O=s.getShaderInfoLog(C).trim(),F=s.getShaderInfoLog(E).trim(),P=!0,B=!0;if(s.getProgramParameter(y,s.LINK_STATUS)===!1)if(P=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,y,C,E);else{let G=of(s,C,"vertex"),I=of(s,E,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(y,s.VALIDATE_STATUS)+`

Material Name: `+L.name+`
Material Type: `+L.type+`

Program Info Log: `+U+`
`+G+`
`+I)}else U!==""?console.warn("THREE.WebGLProgram: Program Info Log:",U):(O===""||F==="")&&(B=!1);B&&(L.diagnostics={runnable:P,programLog:U,vertexShader:{log:O,prefix:m},fragmentShader:{log:F,prefix:v}})}s.deleteShader(C),s.deleteShader(E),_=new Ws(s,y),x=t_(s,y)}let _;this.getUniforms=function(){return _===void 0&&A(this),_};let x;this.getAttributes=function(){return x===void 0&&A(this),x};let w=e.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return w===!1&&(w=s.getProgramParameter(y,qx)),w},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(y),this.program=void 0},this.type=e.shaderType,this.name=e.shaderName,this.id=Xx++,this.cacheKey=t,this.usedTimes=1,this.program=y,this.vertexShader=C,this.fragmentShader=E,this}var h_=0,Zc=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(t){let e=t.vertexShader,i=t.fragmentShader,s=this._getShaderStage(e),r=this._getShaderStage(i),o=this._getShaderCacheForMaterial(t);return o.has(s)===!1&&(o.add(s),s.usedTimes++),o.has(r)===!1&&(o.add(r),r.usedTimes++),this}remove(t){let e=this.materialCache.get(t);for(let i of e)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(t),this}getVertexShaderID(t){return this._getShaderStage(t.vertexShader).id}getFragmentShaderID(t){return this._getShaderStage(t.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(t){let e=this.materialCache,i=e.get(t);return i===void 0&&(i=new Set,e.set(t,i)),i}_getShaderStage(t){let e=this.shaderCache,i=e.get(t);return i===void 0&&(i=new Jc(t),e.set(t,i)),i}},Jc=class{constructor(t){this.id=h_++,this.code=t,this.usedTimes=0}};function f_(n,t,e,i,s,r,o){let a=new ia,l=new Zc,c=new Set,d=[],u=s.logarithmicDepthBuffer,h=s.vertexTextures,p=s.precision,f={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function y(x){return c.add(x),x===0?"uv":`uv${x}`}function m(x,w,L,U,O){let F=U.fog,P=O.geometry,B=x.isMeshStandardMaterial?U.environment:null,G=(x.isMeshStandardMaterial?e:t).get(x.envMap||B),I=G&&G.mapping===Ca?G.image.height:null,J=f[x.type];x.precision!==null&&(p=s.getMaxPrecision(x.precision),p!==x.precision&&console.warn("THREE.WebGLProgram.getParameters:",x.precision,"not supported, using",p,"instead."));let Z=P.morphAttributes.position||P.morphAttributes.normal||P.morphAttributes.color,j=Z!==void 0?Z.length:0,Y=0;P.morphAttributes.position!==void 0&&(Y=1),P.morphAttributes.normal!==void 0&&(Y=2),P.morphAttributes.color!==void 0&&(Y=3);let ht,W,et,lt;if(J){let qt=An[J];ht=qt.vertexShader,W=qt.fragmentShader}else ht=x.vertexShader,W=x.fragmentShader,l.update(x),et=l.getVertexShaderID(x),lt=l.getFragmentShaderID(x);let rt=n.getRenderTarget(),yt=O.isInstancedMesh===!0,gt=O.isBatchedMesh===!0,Dt=!!x.map,le=!!x.matcap,N=!!G,pe=!!x.aoMap,Jt=!!x.lightMap,ee=!!x.bumpMap,St=!!x.normalMap,me=!!x.displacementMap,It=!!x.emissiveMap,Nt=!!x.metalnessMap,k=!!x.roughnessMap,T=x.anisotropy>0,K=x.clearcoat>0,it=x.dispersion>0,st=x.iridescence>0,nt=x.sheen>0,Mt=x.transmission>0,ft=T&&!!x.anisotropyMap,vt=K&&!!x.clearcoatMap,Ut=K&&!!x.clearcoatNormalMap,ot=K&&!!x.clearcoatRoughnessMap,mt=st&&!!x.iridescenceMap,Ht=st&&!!x.iridescenceThicknessMap,Rt=nt&&!!x.sheenColorMap,xt=nt&&!!x.sheenRoughnessMap,kt=!!x.specularMap,zt=!!x.specularColorMap,oe=!!x.specularIntensityMap,z=Mt&&!!x.transmissionMap,at=Mt&&!!x.thicknessMap,Q=!!x.gradientMap,tt=!!x.alphaMap,dt=x.alphaTest>0,At=!!x.alphaHash,Vt=!!x.extensions,ge=mi;x.toneMapped&&(rt===null||rt.isXRRenderTarget===!0)&&(ge=n.toneMapping);let Te={shaderID:J,shaderType:x.type,shaderName:x.name,vertexShader:ht,fragmentShader:W,defines:x.defines,customVertexShaderID:et,customFragmentShaderID:lt,isRawShaderMaterial:x.isRawShaderMaterial===!0,glslVersion:x.glslVersion,precision:p,batching:gt,batchingColor:gt&&O._colorsTexture!==null,instancing:yt,instancingColor:yt&&O.instanceColor!==null,instancingMorph:yt&&O.morphTexture!==null,supportsVertexTextures:h,outputColorSpace:rt===null?n.outputColorSpace:rt.isXRRenderTarget===!0?rt.texture.colorSpace:_i,alphaToCoverage:!!x.alphaToCoverage,map:Dt,matcap:le,envMap:N,envMapMode:N&&G.mapping,envMapCubeUVHeight:I,aoMap:pe,lightMap:Jt,bumpMap:ee,normalMap:St,displacementMap:h&&me,emissiveMap:It,normalMapObjectSpace:St&&x.normalMapType===kg,normalMapTangentSpace:St&&x.normalMapType===Bf,metalnessMap:Nt,roughnessMap:k,anisotropy:T,anisotropyMap:ft,clearcoat:K,clearcoatMap:vt,clearcoatNormalMap:Ut,clearcoatRoughnessMap:ot,dispersion:it,iridescence:st,iridescenceMap:mt,iridescenceThicknessMap:Ht,sheen:nt,sheenColorMap:Rt,sheenRoughnessMap:xt,specularMap:kt,specularColorMap:zt,specularIntensityMap:oe,transmission:Mt,transmissionMap:z,thicknessMap:at,gradientMap:Q,opaque:x.transparent===!1&&x.blending===Hs&&x.alphaToCoverage===!1,alphaMap:tt,alphaTest:dt,alphaHash:At,combine:x.combine,mapUv:Dt&&y(x.map.channel),aoMapUv:pe&&y(x.aoMap.channel),lightMapUv:Jt&&y(x.lightMap.channel),bumpMapUv:ee&&y(x.bumpMap.channel),normalMapUv:St&&y(x.normalMap.channel),displacementMapUv:me&&y(x.displacementMap.channel),emissiveMapUv:It&&y(x.emissiveMap.channel),metalnessMapUv:Nt&&y(x.metalnessMap.channel),roughnessMapUv:k&&y(x.roughnessMap.channel),anisotropyMapUv:ft&&y(x.anisotropyMap.channel),clearcoatMapUv:vt&&y(x.clearcoatMap.channel),clearcoatNormalMapUv:Ut&&y(x.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:ot&&y(x.clearcoatRoughnessMap.channel),iridescenceMapUv:mt&&y(x.iridescenceMap.channel),iridescenceThicknessMapUv:Ht&&y(x.iridescenceThicknessMap.channel),sheenColorMapUv:Rt&&y(x.sheenColorMap.channel),sheenRoughnessMapUv:xt&&y(x.sheenRoughnessMap.channel),specularMapUv:kt&&y(x.specularMap.channel),specularColorMapUv:zt&&y(x.specularColorMap.channel),specularIntensityMapUv:oe&&y(x.specularIntensityMap.channel),transmissionMapUv:z&&y(x.transmissionMap.channel),thicknessMapUv:at&&y(x.thicknessMap.channel),alphaMapUv:tt&&y(x.alphaMap.channel),vertexTangents:!!P.attributes.tangent&&(St||T),vertexColors:x.vertexColors,vertexAlphas:x.vertexColors===!0&&!!P.attributes.color&&P.attributes.color.itemSize===4,pointsUvs:O.isPoints===!0&&!!P.attributes.uv&&(Dt||tt),fog:!!F,useFog:x.fog===!0,fogExp2:!!F&&F.isFogExp2,flatShading:x.flatShading===!0,sizeAttenuation:x.sizeAttenuation===!0,logarithmicDepthBuffer:u,skinning:O.isSkinnedMesh===!0,morphTargets:P.morphAttributes.position!==void 0,morphNormals:P.morphAttributes.normal!==void 0,morphColors:P.morphAttributes.color!==void 0,morphTargetsCount:j,morphTextureStride:Y,numDirLights:w.directional.length,numPointLights:w.point.length,numSpotLights:w.spot.length,numSpotLightMaps:w.spotLightMap.length,numRectAreaLights:w.rectArea.length,numHemiLights:w.hemi.length,numDirLightShadows:w.directionalShadowMap.length,numPointLightShadows:w.pointShadowMap.length,numSpotLightShadows:w.spotShadowMap.length,numSpotLightShadowsWithMaps:w.numSpotLightShadowsWithMaps,numLightProbes:w.numLightProbes,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:x.dithering,shadowMapEnabled:n.shadowMap.enabled&&L.length>0,shadowMapType:n.shadowMap.type,toneMapping:ge,decodeVideoTexture:Dt&&x.map.isVideoTexture===!0&&Qt.getTransfer(x.map.colorSpace)===ie,premultipliedAlpha:x.premultipliedAlpha,doubleSided:x.side===dn,flipSided:x.side===Be,useDepthPacking:x.depthPacking>=0,depthPacking:x.depthPacking||0,index0AttributeName:x.index0AttributeName,extensionClipCullDistance:Vt&&x.extensions.clipCullDistance===!0&&i.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(Vt&&x.extensions.multiDraw===!0||gt)&&i.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:x.customProgramCacheKey()};return Te.vertexUv1s=c.has(1),Te.vertexUv2s=c.has(2),Te.vertexUv3s=c.has(3),c.clear(),Te}function v(x){let w=[];if(x.shaderID?w.push(x.shaderID):(w.push(x.customVertexShaderID),w.push(x.customFragmentShaderID)),x.defines!==void 0)for(let L in x.defines)w.push(L),w.push(x.defines[L]);return x.isRawShaderMaterial===!1&&(b(w,x),M(w,x),w.push(n.outputColorSpace)),w.push(x.customProgramCacheKey),w.join()}function b(x,w){x.push(w.precision),x.push(w.outputColorSpace),x.push(w.envMapMode),x.push(w.envMapCubeUVHeight),x.push(w.mapUv),x.push(w.alphaMapUv),x.push(w.lightMapUv),x.push(w.aoMapUv),x.push(w.bumpMapUv),x.push(w.normalMapUv),x.push(w.displacementMapUv),x.push(w.emissiveMapUv),x.push(w.metalnessMapUv),x.push(w.roughnessMapUv),x.push(w.anisotropyMapUv),x.push(w.clearcoatMapUv),x.push(w.clearcoatNormalMapUv),x.push(w.clearcoatRoughnessMapUv),x.push(w.iridescenceMapUv),x.push(w.iridescenceThicknessMapUv),x.push(w.sheenColorMapUv),x.push(w.sheenRoughnessMapUv),x.push(w.specularMapUv),x.push(w.specularColorMapUv),x.push(w.specularIntensityMapUv),x.push(w.transmissionMapUv),x.push(w.thicknessMapUv),x.push(w.combine),x.push(w.fogExp2),x.push(w.sizeAttenuation),x.push(w.morphTargetsCount),x.push(w.morphAttributeCount),x.push(w.numDirLights),x.push(w.numPointLights),x.push(w.numSpotLights),x.push(w.numSpotLightMaps),x.push(w.numHemiLights),x.push(w.numRectAreaLights),x.push(w.numDirLightShadows),x.push(w.numPointLightShadows),x.push(w.numSpotLightShadows),x.push(w.numSpotLightShadowsWithMaps),x.push(w.numLightProbes),x.push(w.shadowMapType),x.push(w.toneMapping),x.push(w.numClippingPlanes),x.push(w.numClipIntersection),x.push(w.depthPacking)}function M(x,w){a.disableAll(),w.supportsVertexTextures&&a.enable(0),w.instancing&&a.enable(1),w.instancingColor&&a.enable(2),w.instancingMorph&&a.enable(3),w.matcap&&a.enable(4),w.envMap&&a.enable(5),w.normalMapObjectSpace&&a.enable(6),w.normalMapTangentSpace&&a.enable(7),w.clearcoat&&a.enable(8),w.iridescence&&a.enable(9),w.alphaTest&&a.enable(10),w.vertexColors&&a.enable(11),w.vertexAlphas&&a.enable(12),w.vertexUv1s&&a.enable(13),w.vertexUv2s&&a.enable(14),w.vertexUv3s&&a.enable(15),w.vertexTangents&&a.enable(16),w.anisotropy&&a.enable(17),w.alphaHash&&a.enable(18),w.batching&&a.enable(19),w.dispersion&&a.enable(20),w.batchingColor&&a.enable(21),x.push(a.mask),a.disableAll(),w.fog&&a.enable(0),w.useFog&&a.enable(1),w.flatShading&&a.enable(2),w.logarithmicDepthBuffer&&a.enable(3),w.skinning&&a.enable(4),w.morphTargets&&a.enable(5),w.morphNormals&&a.enable(6),w.morphColors&&a.enable(7),w.premultipliedAlpha&&a.enable(8),w.shadowMapEnabled&&a.enable(9),w.doubleSided&&a.enable(10),w.flipSided&&a.enable(11),w.useDepthPacking&&a.enable(12),w.dithering&&a.enable(13),w.transmission&&a.enable(14),w.sheen&&a.enable(15),w.opaque&&a.enable(16),w.pointsUvs&&a.enable(17),w.decodeVideoTexture&&a.enable(18),w.alphaToCoverage&&a.enable(19),x.push(a.mask)}function S(x){let w=f[x.type],L;if(w){let U=An[w];L=sv.clone(U.uniforms)}else L=x.uniforms;return L}function C(x,w){let L;for(let U=0,O=d.length;U<O;U++){let F=d[U];if(F.cacheKey===w){L=F,++L.usedTimes;break}}return L===void 0&&(L=new u_(n,w,x,r),d.push(L)),L}function E(x){if(--x.usedTimes===0){let w=d.indexOf(x);d[w]=d[d.length-1],d.pop(),x.destroy()}}function A(x){l.remove(x)}function _(){l.dispose()}return{getParameters:m,getProgramCacheKey:v,getUniforms:S,acquireProgram:C,releaseProgram:E,releaseShaderCache:A,programs:d,dispose:_}}function p_(){let n=new WeakMap;function t(r){let o=n.get(r);return o===void 0&&(o={},n.set(r,o)),o}function e(r){n.delete(r)}function i(r,o,a){n.get(r)[o]=a}function s(){n=new WeakMap}return{get:t,remove:e,update:i,dispose:s}}function m_(n,t){return n.groupOrder!==t.groupOrder?n.groupOrder-t.groupOrder:n.renderOrder!==t.renderOrder?n.renderOrder-t.renderOrder:n.material.id!==t.material.id?n.material.id-t.material.id:n.z!==t.z?n.z-t.z:n.id-t.id}function uf(n,t){return n.groupOrder!==t.groupOrder?n.groupOrder-t.groupOrder:n.renderOrder!==t.renderOrder?n.renderOrder-t.renderOrder:n.z!==t.z?t.z-n.z:n.id-t.id}function hf(){let n=[],t=0,e=[],i=[],s=[];function r(){t=0,e.length=0,i.length=0,s.length=0}function o(u,h,p,f,y,m){let v=n[t];return v===void 0?(v={id:u.id,object:u,geometry:h,material:p,groupOrder:f,renderOrder:u.renderOrder,z:y,group:m},n[t]=v):(v.id=u.id,v.object=u,v.geometry=h,v.material=p,v.groupOrder=f,v.renderOrder=u.renderOrder,v.z=y,v.group=m),t++,v}function a(u,h,p,f,y,m){let v=o(u,h,p,f,y,m);p.transmission>0?i.push(v):p.transparent===!0?s.push(v):e.push(v)}function l(u,h,p,f,y,m){let v=o(u,h,p,f,y,m);p.transmission>0?i.unshift(v):p.transparent===!0?s.unshift(v):e.unshift(v)}function c(u,h){e.length>1&&e.sort(u||m_),i.length>1&&i.sort(h||uf),s.length>1&&s.sort(h||uf)}function d(){for(let u=t,h=n.length;u<h;u++){let p=n[u];if(p.id===null)break;p.id=null,p.object=null,p.geometry=null,p.material=null,p.group=null}}return{opaque:e,transmissive:i,transparent:s,init:r,push:a,unshift:l,finish:d,sort:c}}function g_(){let n=new WeakMap;function t(i,s){let r=n.get(i),o;return r===void 0?(o=new hf,n.set(i,[o])):s>=r.length?(o=new hf,r.push(o)):o=r[s],o}function e(){n=new WeakMap}return{get:t,dispose:e}}function v_(){let n={};return{get:function(t){if(n[t.id]!==void 0)return n[t.id];let e;switch(t.type){case"DirectionalLight":e={direction:new $,color:new Lt};break;case"SpotLight":e={position:new $,direction:new $,color:new Lt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":e={position:new $,color:new Lt,distance:0,decay:0};break;case"HemisphereLight":e={direction:new $,skyColor:new Lt,groundColor:new Lt};break;case"RectAreaLight":e={color:new Lt,position:new $,halfWidth:new $,halfHeight:new $};break}return n[t.id]=e,e}}}function y_(){let n={};return{get:function(t){if(n[t.id]!==void 0)return n[t.id];let e;switch(t.type){case"DirectionalLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Pt};break;case"SpotLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Pt};break;case"PointLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Pt,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[t.id]=e,e}}}var x_=0;function __(n,t){return(t.castShadow?2:0)-(n.castShadow?2:0)+(t.map?1:0)-(n.map?1:0)}function w_(n){let t=new v_,e=y_(),i={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)i.probe.push(new $);let s=new $,r=new ae,o=new ae;function a(c){let d=0,u=0,h=0;for(let x=0;x<9;x++)i.probe[x].set(0,0,0);let p=0,f=0,y=0,m=0,v=0,b=0,M=0,S=0,C=0,E=0,A=0;c.sort(__);for(let x=0,w=c.length;x<w;x++){let L=c[x],U=L.color,O=L.intensity,F=L.distance,P=L.shadow&&L.shadow.map?L.shadow.map.texture:null;if(L.isAmbientLight)d+=U.r*O,u+=U.g*O,h+=U.b*O;else if(L.isLightProbe){for(let B=0;B<9;B++)i.probe[B].addScaledVector(L.sh.coefficients[B],O);A++}else if(L.isDirectionalLight){let B=t.get(L);if(B.color.copy(L.color).multiplyScalar(L.intensity),L.castShadow){let G=L.shadow,I=e.get(L);I.shadowIntensity=G.intensity,I.shadowBias=G.bias,I.shadowNormalBias=G.normalBias,I.shadowRadius=G.radius,I.shadowMapSize=G.mapSize,i.directionalShadow[p]=I,i.directionalShadowMap[p]=P,i.directionalShadowMatrix[p]=L.shadow.matrix,b++}i.directional[p]=B,p++}else if(L.isSpotLight){let B=t.get(L);B.position.setFromMatrixPosition(L.matrixWorld),B.color.copy(U).multiplyScalar(O),B.distance=F,B.coneCos=Math.cos(L.angle),B.penumbraCos=Math.cos(L.angle*(1-L.penumbra)),B.decay=L.decay,i.spot[y]=B;let G=L.shadow;if(L.map&&(i.spotLightMap[C]=L.map,C++,G.updateMatrices(L),L.castShadow&&E++),i.spotLightMatrix[y]=G.matrix,L.castShadow){let I=e.get(L);I.shadowIntensity=G.intensity,I.shadowBias=G.bias,I.shadowNormalBias=G.normalBias,I.shadowRadius=G.radius,I.shadowMapSize=G.mapSize,i.spotShadow[y]=I,i.spotShadowMap[y]=P,S++}y++}else if(L.isRectAreaLight){let B=t.get(L);B.color.copy(U).multiplyScalar(O),B.halfWidth.set(L.width*.5,0,0),B.halfHeight.set(0,L.height*.5,0),i.rectArea[m]=B,m++}else if(L.isPointLight){let B=t.get(L);if(B.color.copy(L.color).multiplyScalar(L.intensity),B.distance=L.distance,B.decay=L.decay,L.castShadow){let G=L.shadow,I=e.get(L);I.shadowIntensity=G.intensity,I.shadowBias=G.bias,I.shadowNormalBias=G.normalBias,I.shadowRadius=G.radius,I.shadowMapSize=G.mapSize,I.shadowCameraNear=G.camera.near,I.shadowCameraFar=G.camera.far,i.pointShadow[f]=I,i.pointShadowMap[f]=P,i.pointShadowMatrix[f]=L.shadow.matrix,M++}i.point[f]=B,f++}else if(L.isHemisphereLight){let B=t.get(L);B.skyColor.copy(L.color).multiplyScalar(O),B.groundColor.copy(L.groundColor).multiplyScalar(O),i.hemi[v]=B,v++}}m>0&&(n.has("OES_texture_float_linear")===!0?(i.rectAreaLTC1=ut.LTC_FLOAT_1,i.rectAreaLTC2=ut.LTC_FLOAT_2):(i.rectAreaLTC1=ut.LTC_HALF_1,i.rectAreaLTC2=ut.LTC_HALF_2)),i.ambient[0]=d,i.ambient[1]=u,i.ambient[2]=h;let _=i.hash;(_.directionalLength!==p||_.pointLength!==f||_.spotLength!==y||_.rectAreaLength!==m||_.hemiLength!==v||_.numDirectionalShadows!==b||_.numPointShadows!==M||_.numSpotShadows!==S||_.numSpotMaps!==C||_.numLightProbes!==A)&&(i.directional.length=p,i.spot.length=y,i.rectArea.length=m,i.point.length=f,i.hemi.length=v,i.directionalShadow.length=b,i.directionalShadowMap.length=b,i.pointShadow.length=M,i.pointShadowMap.length=M,i.spotShadow.length=S,i.spotShadowMap.length=S,i.directionalShadowMatrix.length=b,i.pointShadowMatrix.length=M,i.spotLightMatrix.length=S+C-E,i.spotLightMap.length=C,i.numSpotLightShadowsWithMaps=E,i.numLightProbes=A,_.directionalLength=p,_.pointLength=f,_.spotLength=y,_.rectAreaLength=m,_.hemiLength=v,_.numDirectionalShadows=b,_.numPointShadows=M,_.numSpotShadows=S,_.numSpotMaps=C,_.numLightProbes=A,i.version=x_++)}function l(c,d){let u=0,h=0,p=0,f=0,y=0,m=d.matrixWorldInverse;for(let v=0,b=c.length;v<b;v++){let M=c[v];if(M.isDirectionalLight){let S=i.directional[u];S.direction.setFromMatrixPosition(M.matrixWorld),s.setFromMatrixPosition(M.target.matrixWorld),S.direction.sub(s),S.direction.transformDirection(m),u++}else if(M.isSpotLight){let S=i.spot[p];S.position.setFromMatrixPosition(M.matrixWorld),S.position.applyMatrix4(m),S.direction.setFromMatrixPosition(M.matrixWorld),s.setFromMatrixPosition(M.target.matrixWorld),S.direction.sub(s),S.direction.transformDirection(m),p++}else if(M.isRectAreaLight){let S=i.rectArea[f];S.position.setFromMatrixPosition(M.matrixWorld),S.position.applyMatrix4(m),o.identity(),r.copy(M.matrixWorld),r.premultiply(m),o.extractRotation(r),S.halfWidth.set(M.width*.5,0,0),S.halfHeight.set(0,M.height*.5,0),S.halfWidth.applyMatrix4(o),S.halfHeight.applyMatrix4(o),f++}else if(M.isPointLight){let S=i.point[h];S.position.setFromMatrixPosition(M.matrixWorld),S.position.applyMatrix4(m),h++}else if(M.isHemisphereLight){let S=i.hemi[y];S.direction.setFromMatrixPosition(M.matrixWorld),S.direction.transformDirection(m),y++}}}return{setup:a,setupView:l,state:i}}function ff(n){let t=new w_(n),e=[],i=[];function s(d){c.camera=d,e.length=0,i.length=0}function r(d){e.push(d)}function o(d){i.push(d)}function a(){t.setup(e)}function l(d){t.setupView(e,d)}let c={lightsArray:e,shadowsArray:i,camera:null,lights:t,transmissionRenderTarget:{}};return{init:s,state:c,setupLights:a,setupLightsView:l,pushLight:r,pushShadow:o}}function b_(n){let t=new WeakMap;function e(s,r=0){let o=t.get(s),a;return o===void 0?(a=new ff(n),t.set(s,[a])):r>=o.length?(a=new ff(n),o.push(a)):a=o[r],a}function i(){t=new WeakMap}return{get:e,dispose:i}}var jc=class extends Rn{constructor(t){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=Pg,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(t)}copy(t){return super.copy(t),this.depthPacking=t.depthPacking,this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this}},Qc=class extends Rn{constructor(t){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(t)}copy(t){return super.copy(t),this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this}},S_=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,M_=`uniform sampler2D shadow_pass;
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
}`;function E_(n,t,e){let i=new Cr,s=new Pt,r=new Pt,o=new we,a=new jc({depthPacking:Ig}),l=new Qc,c={},d=e.maxTextureSize,u={[vi]:Be,[Be]:vi,[dn]:dn},h=new Ln({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Pt},radius:{value:4}},vertexShader:S_,fragmentShader:M_}),p=h.clone();p.defines.HORIZONTAL_PASS=1;let f=new Ae;f.setAttribute("position",new Xe(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let y=new te(f,h),m=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Af;let v=this.type;this.render=function(E,A,_){if(m.enabled===!1||m.autoUpdate===!1&&m.needsUpdate===!1||E.length===0)return;let x=n.getRenderTarget(),w=n.getActiveCubeFace(),L=n.getActiveMipmapLevel(),U=n.state;U.setBlending(pi),U.buffers.color.setClear(1,1,1,1),U.buffers.depth.setTest(!0),U.setScissorTest(!1);let O=v!==qn&&this.type===qn,F=v===qn&&this.type!==qn;for(let P=0,B=E.length;P<B;P++){let G=E[P],I=G.shadow;if(I===void 0){console.warn("THREE.WebGLShadowMap:",G,"has no shadow.");continue}if(I.autoUpdate===!1&&I.needsUpdate===!1)continue;s.copy(I.mapSize);let J=I.getFrameExtents();if(s.multiply(J),r.copy(I.mapSize),(s.x>d||s.y>d)&&(s.x>d&&(r.x=Math.floor(d/J.x),s.x=r.x*J.x,I.mapSize.x=r.x),s.y>d&&(r.y=Math.floor(d/J.y),s.y=r.y*J.y,I.mapSize.y=r.y)),I.map===null||O===!0||F===!0){let j=this.type!==qn?{minFilter:en,magFilter:en}:{};I.map!==null&&I.map.dispose(),I.map=new Jn(s.x,s.y,j),I.map.texture.name=G.name+".shadowMap",I.camera.updateProjectionMatrix()}n.setRenderTarget(I.map),n.clear();let Z=I.getViewportCount();for(let j=0;j<Z;j++){let Y=I.getViewport(j);o.set(r.x*Y.x,r.y*Y.y,r.x*Y.z,r.y*Y.w),U.viewport(o),I.updateMatrices(G,j),i=I.getFrustum(),S(A,_,I.camera,G,this.type)}I.isPointLightShadow!==!0&&this.type===qn&&b(I,_),I.needsUpdate=!1}v=this.type,m.needsUpdate=!1,n.setRenderTarget(x,w,L)};function b(E,A){let _=t.update(y);h.defines.VSM_SAMPLES!==E.blurSamples&&(h.defines.VSM_SAMPLES=E.blurSamples,p.defines.VSM_SAMPLES=E.blurSamples,h.needsUpdate=!0,p.needsUpdate=!0),E.mapPass===null&&(E.mapPass=new Jn(s.x,s.y)),h.uniforms.shadow_pass.value=E.map.texture,h.uniforms.resolution.value=E.mapSize,h.uniforms.radius.value=E.radius,n.setRenderTarget(E.mapPass),n.clear(),n.renderBufferDirect(A,null,_,h,y,null),p.uniforms.shadow_pass.value=E.mapPass.texture,p.uniforms.resolution.value=E.mapSize,p.uniforms.radius.value=E.radius,n.setRenderTarget(E.map),n.clear(),n.renderBufferDirect(A,null,_,p,y,null)}function M(E,A,_,x){let w=null,L=_.isPointLight===!0?E.customDistanceMaterial:E.customDepthMaterial;if(L!==void 0)w=L;else if(w=_.isPointLight===!0?l:a,n.localClippingEnabled&&A.clipShadows===!0&&Array.isArray(A.clippingPlanes)&&A.clippingPlanes.length!==0||A.displacementMap&&A.displacementScale!==0||A.alphaMap&&A.alphaTest>0||A.map&&A.alphaTest>0){let U=w.uuid,O=A.uuid,F=c[U];F===void 0&&(F={},c[U]=F);let P=F[O];P===void 0&&(P=w.clone(),F[O]=P,A.addEventListener("dispose",C)),w=P}if(w.visible=A.visible,w.wireframe=A.wireframe,x===qn?w.side=A.shadowSide!==null?A.shadowSide:A.side:w.side=A.shadowSide!==null?A.shadowSide:u[A.side],w.alphaMap=A.alphaMap,w.alphaTest=A.alphaTest,w.map=A.map,w.clipShadows=A.clipShadows,w.clippingPlanes=A.clippingPlanes,w.clipIntersection=A.clipIntersection,w.displacementMap=A.displacementMap,w.displacementScale=A.displacementScale,w.displacementBias=A.displacementBias,w.wireframeLinewidth=A.wireframeLinewidth,w.linewidth=A.linewidth,_.isPointLight===!0&&w.isMeshDistanceMaterial===!0){let U=n.properties.get(w);U.light=_}return w}function S(E,A,_,x,w){if(E.visible===!1)return;if(E.layers.test(A.layers)&&(E.isMesh||E.isLine||E.isPoints)&&(E.castShadow||E.receiveShadow&&w===qn)&&(!E.frustumCulled||i.intersectsObject(E))){E.modelViewMatrix.multiplyMatrices(_.matrixWorldInverse,E.matrixWorld);let O=t.update(E),F=E.material;if(Array.isArray(F)){let P=O.groups;for(let B=0,G=P.length;B<G;B++){let I=P[B],J=F[I.materialIndex];if(J&&J.visible){let Z=M(E,J,x,w);E.onBeforeShadow(n,E,A,_,O,Z,I),n.renderBufferDirect(_,null,O,Z,E,I),E.onAfterShadow(n,E,A,_,O,Z,I)}}}else if(F.visible){let P=M(E,F,x,w);E.onBeforeShadow(n,E,A,_,O,P,null),n.renderBufferDirect(_,null,O,P,E,null),E.onAfterShadow(n,E,A,_,O,P,null)}}let U=E.children;for(let O=0,F=U.length;O<F;O++)S(U[O],A,_,x,w)}function C(E){E.target.removeEventListener("dispose",C);for(let _ in c){let x=c[_],w=E.target.uuid;w in x&&(x[w].dispose(),delete x[w])}}}function A_(n){function t(){let z=!1,at=new we,Q=null,tt=new we(0,0,0,0);return{setMask:function(dt){Q!==dt&&!z&&(n.colorMask(dt,dt,dt,dt),Q=dt)},setLocked:function(dt){z=dt},setClear:function(dt,At,Vt,ge,Te){Te===!0&&(dt*=ge,At*=ge,Vt*=ge),at.set(dt,At,Vt,ge),tt.equals(at)===!1&&(n.clearColor(dt,At,Vt,ge),tt.copy(at))},reset:function(){z=!1,Q=null,tt.set(-1,0,0,0)}}}function e(){let z=!1,at=null,Q=null,tt=null;return{setTest:function(dt){dt?lt(n.DEPTH_TEST):rt(n.DEPTH_TEST)},setMask:function(dt){at!==dt&&!z&&(n.depthMask(dt),at=dt)},setFunc:function(dt){if(Q!==dt){switch(dt){case pg:n.depthFunc(n.NEVER);break;case mg:n.depthFunc(n.ALWAYS);break;case gg:n.depthFunc(n.LESS);break;case Yo:n.depthFunc(n.LEQUAL);break;case vg:n.depthFunc(n.EQUAL);break;case yg:n.depthFunc(n.GEQUAL);break;case xg:n.depthFunc(n.GREATER);break;case _g:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}Q=dt}},setLocked:function(dt){z=dt},setClear:function(dt){tt!==dt&&(n.clearDepth(dt),tt=dt)},reset:function(){z=!1,at=null,Q=null,tt=null}}}function i(){let z=!1,at=null,Q=null,tt=null,dt=null,At=null,Vt=null,ge=null,Te=null;return{setTest:function(qt){z||(qt?lt(n.STENCIL_TEST):rt(n.STENCIL_TEST))},setMask:function(qt){at!==qt&&!z&&(n.stencilMask(qt),at=qt)},setFunc:function(qt,Un,gn){(Q!==qt||tt!==Un||dt!==gn)&&(n.stencilFunc(qt,Un,gn),Q=qt,tt=Un,dt=gn)},setOp:function(qt,Un,gn){(At!==qt||Vt!==Un||ge!==gn)&&(n.stencilOp(qt,Un,gn),At=qt,Vt=Un,ge=gn)},setLocked:function(qt){z=qt},setClear:function(qt){Te!==qt&&(n.clearStencil(qt),Te=qt)},reset:function(){z=!1,at=null,Q=null,tt=null,dt=null,At=null,Vt=null,ge=null,Te=null}}}let s=new t,r=new e,o=new i,a=new WeakMap,l=new WeakMap,c={},d={},u=new WeakMap,h=[],p=null,f=!1,y=null,m=null,v=null,b=null,M=null,S=null,C=null,E=new Lt(0,0,0),A=0,_=!1,x=null,w=null,L=null,U=null,O=null,F=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),P=!1,B=0,G=n.getParameter(n.VERSION);G.indexOf("WebGL")!==-1?(B=parseFloat(/^WebGL (\d)/.exec(G)[1]),P=B>=1):G.indexOf("OpenGL ES")!==-1&&(B=parseFloat(/^OpenGL ES (\d)/.exec(G)[1]),P=B>=2);let I=null,J={},Z=n.getParameter(n.SCISSOR_BOX),j=n.getParameter(n.VIEWPORT),Y=new we().fromArray(Z),ht=new we().fromArray(j);function W(z,at,Q,tt){let dt=new Uint8Array(4),At=n.createTexture();n.bindTexture(z,At),n.texParameteri(z,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(z,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let Vt=0;Vt<Q;Vt++)z===n.TEXTURE_3D||z===n.TEXTURE_2D_ARRAY?n.texImage3D(at,0,n.RGBA,1,1,tt,0,n.RGBA,n.UNSIGNED_BYTE,dt):n.texImage2D(at+Vt,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,dt);return At}let et={};et[n.TEXTURE_2D]=W(n.TEXTURE_2D,n.TEXTURE_2D,1),et[n.TEXTURE_CUBE_MAP]=W(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),et[n.TEXTURE_2D_ARRAY]=W(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),et[n.TEXTURE_3D]=W(n.TEXTURE_3D,n.TEXTURE_3D,1,1),s.setClear(0,0,0,1),r.setClear(1),o.setClear(0),lt(n.DEPTH_TEST),r.setFunc(Yo),ee(!1),St(vh),lt(n.CULL_FACE),pe(pi);function lt(z){c[z]!==!0&&(n.enable(z),c[z]=!0)}function rt(z){c[z]!==!1&&(n.disable(z),c[z]=!1)}function yt(z,at){return d[z]!==at?(n.bindFramebuffer(z,at),d[z]=at,z===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=at),z===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=at),!0):!1}function gt(z,at){let Q=h,tt=!1;if(z){Q=u.get(at),Q===void 0&&(Q=[],u.set(at,Q));let dt=z.textures;if(Q.length!==dt.length||Q[0]!==n.COLOR_ATTACHMENT0){for(let At=0,Vt=dt.length;At<Vt;At++)Q[At]=n.COLOR_ATTACHMENT0+At;Q.length=dt.length,tt=!0}}else Q[0]!==n.BACK&&(Q[0]=n.BACK,tt=!0);tt&&n.drawBuffers(Q)}function Dt(z){return p!==z?(n.useProgram(z),p=z,!0):!1}let le={[Yi]:n.FUNC_ADD,[Jm]:n.FUNC_SUBTRACT,[jm]:n.FUNC_REVERSE_SUBTRACT};le[Qm]=n.MIN,le[tg]=n.MAX;let N={[eg]:n.ZERO,[ng]:n.ONE,[ig]:n.SRC_COLOR,[oc]:n.SRC_ALPHA,[cg]:n.SRC_ALPHA_SATURATE,[ag]:n.DST_COLOR,[rg]:n.DST_ALPHA,[sg]:n.ONE_MINUS_SRC_COLOR,[ac]:n.ONE_MINUS_SRC_ALPHA,[lg]:n.ONE_MINUS_DST_COLOR,[og]:n.ONE_MINUS_DST_ALPHA,[dg]:n.CONSTANT_COLOR,[ug]:n.ONE_MINUS_CONSTANT_COLOR,[hg]:n.CONSTANT_ALPHA,[fg]:n.ONE_MINUS_CONSTANT_ALPHA};function pe(z,at,Q,tt,dt,At,Vt,ge,Te,qt){if(z===pi){f===!0&&(rt(n.BLEND),f=!1);return}if(f===!1&&(lt(n.BLEND),f=!0),z!==Zm){if(z!==y||qt!==_){if((m!==Yi||M!==Yi)&&(n.blendEquation(n.FUNC_ADD),m=Yi,M=Yi),qt)switch(z){case Hs:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case yh:n.blendFunc(n.ONE,n.ONE);break;case xh:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case _h:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",z);break}else switch(z){case Hs:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case yh:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case xh:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case _h:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",z);break}v=null,b=null,S=null,C=null,E.set(0,0,0),A=0,y=z,_=qt}return}dt=dt||at,At=At||Q,Vt=Vt||tt,(at!==m||dt!==M)&&(n.blendEquationSeparate(le[at],le[dt]),m=at,M=dt),(Q!==v||tt!==b||At!==S||Vt!==C)&&(n.blendFuncSeparate(N[Q],N[tt],N[At],N[Vt]),v=Q,b=tt,S=At,C=Vt),(ge.equals(E)===!1||Te!==A)&&(n.blendColor(ge.r,ge.g,ge.b,Te),E.copy(ge),A=Te),y=z,_=!1}function Jt(z,at){z.side===dn?rt(n.CULL_FACE):lt(n.CULL_FACE);let Q=z.side===Be;at&&(Q=!Q),ee(Q),z.blending===Hs&&z.transparent===!1?pe(pi):pe(z.blending,z.blendEquation,z.blendSrc,z.blendDst,z.blendEquationAlpha,z.blendSrcAlpha,z.blendDstAlpha,z.blendColor,z.blendAlpha,z.premultipliedAlpha),r.setFunc(z.depthFunc),r.setTest(z.depthTest),r.setMask(z.depthWrite),s.setMask(z.colorWrite);let tt=z.stencilWrite;o.setTest(tt),tt&&(o.setMask(z.stencilWriteMask),o.setFunc(z.stencilFunc,z.stencilRef,z.stencilFuncMask),o.setOp(z.stencilFail,z.stencilZFail,z.stencilZPass)),It(z.polygonOffset,z.polygonOffsetFactor,z.polygonOffsetUnits),z.alphaToCoverage===!0?lt(n.SAMPLE_ALPHA_TO_COVERAGE):rt(n.SAMPLE_ALPHA_TO_COVERAGE)}function ee(z){x!==z&&(z?n.frontFace(n.CW):n.frontFace(n.CCW),x=z)}function St(z){z!==Xm?(lt(n.CULL_FACE),z!==w&&(z===vh?n.cullFace(n.BACK):z===Ym?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):rt(n.CULL_FACE),w=z}function me(z){z!==L&&(P&&n.lineWidth(z),L=z)}function It(z,at,Q){z?(lt(n.POLYGON_OFFSET_FILL),(U!==at||O!==Q)&&(n.polygonOffset(at,Q),U=at,O=Q)):rt(n.POLYGON_OFFSET_FILL)}function Nt(z){z?lt(n.SCISSOR_TEST):rt(n.SCISSOR_TEST)}function k(z){z===void 0&&(z=n.TEXTURE0+F-1),I!==z&&(n.activeTexture(z),I=z)}function T(z,at,Q){Q===void 0&&(I===null?Q=n.TEXTURE0+F-1:Q=I);let tt=J[Q];tt===void 0&&(tt={type:void 0,texture:void 0},J[Q]=tt),(tt.type!==z||tt.texture!==at)&&(I!==Q&&(n.activeTexture(Q),I=Q),n.bindTexture(z,at||et[z]),tt.type=z,tt.texture=at)}function K(){let z=J[I];z!==void 0&&z.type!==void 0&&(n.bindTexture(z.type,null),z.type=void 0,z.texture=void 0)}function it(){try{n.compressedTexImage2D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function st(){try{n.compressedTexImage3D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function nt(){try{n.texSubImage2D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function Mt(){try{n.texSubImage3D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function ft(){try{n.compressedTexSubImage2D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function vt(){try{n.compressedTexSubImage3D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function Ut(){try{n.texStorage2D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function ot(){try{n.texStorage3D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function mt(){try{n.texImage2D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function Ht(){try{n.texImage3D.apply(n,arguments)}catch(z){console.error("THREE.WebGLState:",z)}}function Rt(z){Y.equals(z)===!1&&(n.scissor(z.x,z.y,z.z,z.w),Y.copy(z))}function xt(z){ht.equals(z)===!1&&(n.viewport(z.x,z.y,z.z,z.w),ht.copy(z))}function kt(z,at){let Q=l.get(at);Q===void 0&&(Q=new WeakMap,l.set(at,Q));let tt=Q.get(z);tt===void 0&&(tt=n.getUniformBlockIndex(at,z.name),Q.set(z,tt))}function zt(z,at){let tt=l.get(at).get(z);a.get(at)!==tt&&(n.uniformBlockBinding(at,tt,z.__bindingPointIndex),a.set(at,tt))}function oe(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),c={},I=null,J={},d={},u=new WeakMap,h=[],p=null,f=!1,y=null,m=null,v=null,b=null,M=null,S=null,C=null,E=new Lt(0,0,0),A=0,_=!1,x=null,w=null,L=null,U=null,O=null,Y.set(0,0,n.canvas.width,n.canvas.height),ht.set(0,0,n.canvas.width,n.canvas.height),s.reset(),r.reset(),o.reset()}return{buffers:{color:s,depth:r,stencil:o},enable:lt,disable:rt,bindFramebuffer:yt,drawBuffers:gt,useProgram:Dt,setBlending:pe,setMaterial:Jt,setFlipSided:ee,setCullFace:St,setLineWidth:me,setPolygonOffset:It,setScissorTest:Nt,activeTexture:k,bindTexture:T,unbindTexture:K,compressedTexImage2D:it,compressedTexImage3D:st,texImage2D:mt,texImage3D:Ht,updateUBOMapping:kt,uniformBlockBinding:zt,texStorage2D:Ut,texStorage3D:ot,texSubImage2D:nt,texSubImage3D:Mt,compressedTexSubImage2D:ft,compressedTexSubImage3D:vt,scissor:Rt,viewport:xt,reset:oe}}function pf(n,t,e,i){let s=T_(i);switch(e){case If:return n*t;case Df:return n*t;case Nf:return n*t*2;case Uf:return n*t/s.components*s.byteLength;case Md:return n*t/s.components*s.byteLength;case Of:return n*t*2/s.components*s.byteLength;case Ed:return n*t*2/s.components*s.byteLength;case kf:return n*t*3/s.components*s.byteLength;case hn:return n*t*4/s.components*s.byteLength;case Ad:return n*t*4/s.components*s.byteLength;case Vo:case Wo:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*8;case Go:case qo:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*16;case fc:case mc:return Math.max(n,16)*Math.max(t,8)/4;case hc:case pc:return Math.max(n,8)*Math.max(t,8)/2;case gc:case vc:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*8;case yc:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*16;case xc:return Math.floor((n+3)/4)*Math.floor((t+3)/4)*16;case _c:return Math.floor((n+4)/5)*Math.floor((t+3)/4)*16;case wc:return Math.floor((n+4)/5)*Math.floor((t+4)/5)*16;case bc:return Math.floor((n+5)/6)*Math.floor((t+4)/5)*16;case Sc:return Math.floor((n+5)/6)*Math.floor((t+5)/6)*16;case Mc:return Math.floor((n+7)/8)*Math.floor((t+4)/5)*16;case Ec:return Math.floor((n+7)/8)*Math.floor((t+5)/6)*16;case Ac:return Math.floor((n+7)/8)*Math.floor((t+7)/8)*16;case Tc:return Math.floor((n+9)/10)*Math.floor((t+4)/5)*16;case Cc:return Math.floor((n+9)/10)*Math.floor((t+5)/6)*16;case Rc:return Math.floor((n+9)/10)*Math.floor((t+7)/8)*16;case Lc:return Math.floor((n+9)/10)*Math.floor((t+9)/10)*16;case Pc:return Math.floor((n+11)/12)*Math.floor((t+9)/10)*16;case Ic:return Math.floor((n+11)/12)*Math.floor((t+11)/12)*16;case Xo:case kc:case Dc:return Math.ceil(n/4)*Math.ceil(t/4)*16;case Ff:case Nc:return Math.ceil(n/4)*Math.ceil(t/4)*8;case Uc:case Oc:return Math.ceil(n/4)*Math.ceil(t/4)*16}throw new Error(`Unable to determine texture byte length for ${e} format.`)}function T_(n){switch(n){case Zn:case Rf:return{byteLength:1,components:1};case Ar:case Lf:case Nr:return{byteLength:2,components:1};case bd:case Sd:return{byteLength:2,components:4};case Qi:case wd:case Yn:return{byteLength:4,components:1};case Pf:return{byteLength:4,components:3}}throw new Error(`Unknown texture type ${n}.`)}function C_(n,t,e,i,s,r,o){let a=t.has("WEBGL_multisampled_render_to_texture")?t.get("WEBGL_multisampled_render_to_texture"):null,l=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new Pt,d=new WeakMap,u,h=new WeakMap,p=!1;try{p=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function f(k,T){return p?new OffscreenCanvas(k,T):ta("canvas")}function y(k,T,K){let it=1,st=Nt(k);if((st.width>K||st.height>K)&&(it=K/Math.max(st.width,st.height)),it<1)if(typeof HTMLImageElement<"u"&&k instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&k instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&k instanceof ImageBitmap||typeof VideoFrame<"u"&&k instanceof VideoFrame){let nt=Math.floor(it*st.width),Mt=Math.floor(it*st.height);u===void 0&&(u=f(nt,Mt));let ft=T?f(nt,Mt):u;return ft.width=nt,ft.height=Mt,ft.getContext("2d").drawImage(k,0,0,nt,Mt),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+st.width+"x"+st.height+") to ("+nt+"x"+Mt+")."),ft}else return"data"in k&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+st.width+"x"+st.height+")."),k;return k}function m(k){return k.generateMipmaps&&k.minFilter!==en&&k.minFilter!==un}function v(k){n.generateMipmap(k)}function b(k,T,K,it,st=!1){if(k!==null){if(n[k]!==void 0)return n[k];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+k+"'")}let nt=T;if(T===n.RED&&(K===n.FLOAT&&(nt=n.R32F),K===n.HALF_FLOAT&&(nt=n.R16F),K===n.UNSIGNED_BYTE&&(nt=n.R8)),T===n.RED_INTEGER&&(K===n.UNSIGNED_BYTE&&(nt=n.R8UI),K===n.UNSIGNED_SHORT&&(nt=n.R16UI),K===n.UNSIGNED_INT&&(nt=n.R32UI),K===n.BYTE&&(nt=n.R8I),K===n.SHORT&&(nt=n.R16I),K===n.INT&&(nt=n.R32I)),T===n.RG&&(K===n.FLOAT&&(nt=n.RG32F),K===n.HALF_FLOAT&&(nt=n.RG16F),K===n.UNSIGNED_BYTE&&(nt=n.RG8)),T===n.RG_INTEGER&&(K===n.UNSIGNED_BYTE&&(nt=n.RG8UI),K===n.UNSIGNED_SHORT&&(nt=n.RG16UI),K===n.UNSIGNED_INT&&(nt=n.RG32UI),K===n.BYTE&&(nt=n.RG8I),K===n.SHORT&&(nt=n.RG16I),K===n.INT&&(nt=n.RG32I)),T===n.RGB&&K===n.UNSIGNED_INT_5_9_9_9_REV&&(nt=n.RGB9_E5),T===n.RGBA){let Mt=st?Zo:Qt.getTransfer(it);K===n.FLOAT&&(nt=n.RGBA32F),K===n.HALF_FLOAT&&(nt=n.RGBA16F),K===n.UNSIGNED_BYTE&&(nt=Mt===ie?n.SRGB8_ALPHA8:n.RGBA8),K===n.UNSIGNED_SHORT_4_4_4_4&&(nt=n.RGBA4),K===n.UNSIGNED_SHORT_5_5_5_1&&(nt=n.RGB5_A1)}return(nt===n.R16F||nt===n.R32F||nt===n.RG16F||nt===n.RG32F||nt===n.RGBA16F||nt===n.RGBA32F)&&t.get("EXT_color_buffer_float"),nt}function M(k,T){let K;return k?T===null||T===Qi||T===Xs?K=n.DEPTH24_STENCIL8:T===Yn?K=n.DEPTH32F_STENCIL8:T===Ar&&(K=n.DEPTH24_STENCIL8,console.warn("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):T===null||T===Qi||T===Xs?K=n.DEPTH_COMPONENT24:T===Yn?K=n.DEPTH_COMPONENT32F:T===Ar&&(K=n.DEPTH_COMPONENT16),K}function S(k,T){return m(k)===!0||k.isFramebufferTexture&&k.minFilter!==en&&k.minFilter!==un?Math.log2(Math.max(T.width,T.height))+1:k.mipmaps!==void 0&&k.mipmaps.length>0?k.mipmaps.length:k.isCompressedTexture&&Array.isArray(k.image)?T.mipmaps.length:1}function C(k){let T=k.target;T.removeEventListener("dispose",C),A(T),T.isVideoTexture&&d.delete(T)}function E(k){let T=k.target;T.removeEventListener("dispose",E),x(T)}function A(k){let T=i.get(k);if(T.__webglInit===void 0)return;let K=k.source,it=h.get(K);if(it){let st=it[T.__cacheKey];st.usedTimes--,st.usedTimes===0&&_(k),Object.keys(it).length===0&&h.delete(K)}i.remove(k)}function _(k){let T=i.get(k);n.deleteTexture(T.__webglTexture);let K=k.source,it=h.get(K);delete it[T.__cacheKey],o.memory.textures--}function x(k){let T=i.get(k);if(k.depthTexture&&k.depthTexture.dispose(),k.isWebGLCubeRenderTarget)for(let it=0;it<6;it++){if(Array.isArray(T.__webglFramebuffer[it]))for(let st=0;st<T.__webglFramebuffer[it].length;st++)n.deleteFramebuffer(T.__webglFramebuffer[it][st]);else n.deleteFramebuffer(T.__webglFramebuffer[it]);T.__webglDepthbuffer&&n.deleteRenderbuffer(T.__webglDepthbuffer[it])}else{if(Array.isArray(T.__webglFramebuffer))for(let it=0;it<T.__webglFramebuffer.length;it++)n.deleteFramebuffer(T.__webglFramebuffer[it]);else n.deleteFramebuffer(T.__webglFramebuffer);if(T.__webglDepthbuffer&&n.deleteRenderbuffer(T.__webglDepthbuffer),T.__webglMultisampledFramebuffer&&n.deleteFramebuffer(T.__webglMultisampledFramebuffer),T.__webglColorRenderbuffer)for(let it=0;it<T.__webglColorRenderbuffer.length;it++)T.__webglColorRenderbuffer[it]&&n.deleteRenderbuffer(T.__webglColorRenderbuffer[it]);T.__webglDepthRenderbuffer&&n.deleteRenderbuffer(T.__webglDepthRenderbuffer)}let K=k.textures;for(let it=0,st=K.length;it<st;it++){let nt=i.get(K[it]);nt.__webglTexture&&(n.deleteTexture(nt.__webglTexture),o.memory.textures--),i.remove(K[it])}i.remove(k)}let w=0;function L(){w=0}function U(){let k=w;return k>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+k+" texture units while this GPU supports only "+s.maxTextures),w+=1,k}function O(k){let T=[];return T.push(k.wrapS),T.push(k.wrapT),T.push(k.wrapR||0),T.push(k.magFilter),T.push(k.minFilter),T.push(k.anisotropy),T.push(k.internalFormat),T.push(k.format),T.push(k.type),T.push(k.generateMipmaps),T.push(k.premultiplyAlpha),T.push(k.flipY),T.push(k.unpackAlignment),T.push(k.colorSpace),T.join()}function F(k,T){let K=i.get(k);if(k.isVideoTexture&&me(k),k.isRenderTargetTexture===!1&&k.version>0&&K.__version!==k.version){let it=k.image;if(it===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(it.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{ht(K,k,T);return}}e.bindTexture(n.TEXTURE_2D,K.__webglTexture,n.TEXTURE0+T)}function P(k,T){let K=i.get(k);if(k.version>0&&K.__version!==k.version){ht(K,k,T);return}e.bindTexture(n.TEXTURE_2D_ARRAY,K.__webglTexture,n.TEXTURE0+T)}function B(k,T){let K=i.get(k);if(k.version>0&&K.__version!==k.version){ht(K,k,T);return}e.bindTexture(n.TEXTURE_3D,K.__webglTexture,n.TEXTURE0+T)}function G(k,T){let K=i.get(k);if(k.version>0&&K.__version!==k.version){W(K,k,T);return}e.bindTexture(n.TEXTURE_CUBE_MAP,K.__webglTexture,n.TEXTURE0+T)}let I={[dc]:n.REPEAT,[Zi]:n.CLAMP_TO_EDGE,[uc]:n.MIRRORED_REPEAT},J={[en]:n.NEAREST,[Lg]:n.NEAREST_MIPMAP_NEAREST,[fo]:n.NEAREST_MIPMAP_LINEAR,[un]:n.LINEAR,[Rl]:n.LINEAR_MIPMAP_NEAREST,[Ji]:n.LINEAR_MIPMAP_LINEAR},Z={[Dg]:n.NEVER,[zg]:n.ALWAYS,[Ng]:n.LESS,[zf]:n.LEQUAL,[Ug]:n.EQUAL,[Bg]:n.GEQUAL,[Og]:n.GREATER,[Fg]:n.NOTEQUAL};function j(k,T){if(T.type===Yn&&t.has("OES_texture_float_linear")===!1&&(T.magFilter===un||T.magFilter===Rl||T.magFilter===fo||T.magFilter===Ji||T.minFilter===un||T.minFilter===Rl||T.minFilter===fo||T.minFilter===Ji)&&console.warn("THREE.WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),n.texParameteri(k,n.TEXTURE_WRAP_S,I[T.wrapS]),n.texParameteri(k,n.TEXTURE_WRAP_T,I[T.wrapT]),(k===n.TEXTURE_3D||k===n.TEXTURE_2D_ARRAY)&&n.texParameteri(k,n.TEXTURE_WRAP_R,I[T.wrapR]),n.texParameteri(k,n.TEXTURE_MAG_FILTER,J[T.magFilter]),n.texParameteri(k,n.TEXTURE_MIN_FILTER,J[T.minFilter]),T.compareFunction&&(n.texParameteri(k,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(k,n.TEXTURE_COMPARE_FUNC,Z[T.compareFunction])),t.has("EXT_texture_filter_anisotropic")===!0){if(T.magFilter===en||T.minFilter!==fo&&T.minFilter!==Ji||T.type===Yn&&t.has("OES_texture_float_linear")===!1)return;if(T.anisotropy>1||i.get(T).__currentAnisotropy){let K=t.get("EXT_texture_filter_anisotropic");n.texParameterf(k,K.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(T.anisotropy,s.getMaxAnisotropy())),i.get(T).__currentAnisotropy=T.anisotropy}}}function Y(k,T){let K=!1;k.__webglInit===void 0&&(k.__webglInit=!0,T.addEventListener("dispose",C));let it=T.source,st=h.get(it);st===void 0&&(st={},h.set(it,st));let nt=O(T);if(nt!==k.__cacheKey){st[nt]===void 0&&(st[nt]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,K=!0),st[nt].usedTimes++;let Mt=st[k.__cacheKey];Mt!==void 0&&(st[k.__cacheKey].usedTimes--,Mt.usedTimes===0&&_(T)),k.__cacheKey=nt,k.__webglTexture=st[nt].texture}return K}function ht(k,T,K){let it=n.TEXTURE_2D;(T.isDataArrayTexture||T.isCompressedArrayTexture)&&(it=n.TEXTURE_2D_ARRAY),T.isData3DTexture&&(it=n.TEXTURE_3D);let st=Y(k,T),nt=T.source;e.bindTexture(it,k.__webglTexture,n.TEXTURE0+K);let Mt=i.get(nt);if(nt.version!==Mt.__version||st===!0){e.activeTexture(n.TEXTURE0+K);let ft=Qt.getPrimaries(Qt.workingColorSpace),vt=T.colorSpace===fi?null:Qt.getPrimaries(T.colorSpace),Ut=T.colorSpace===fi||ft===vt?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,T.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,T.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,T.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ut);let ot=y(T.image,!1,s.maxTextureSize);ot=It(T,ot);let mt=r.convert(T.format,T.colorSpace),Ht=r.convert(T.type),Rt=b(T.internalFormat,mt,Ht,T.colorSpace,T.isVideoTexture);j(it,T);let xt,kt=T.mipmaps,zt=T.isVideoTexture!==!0,oe=Mt.__version===void 0||st===!0,z=nt.dataReady,at=S(T,ot);if(T.isDepthTexture)Rt=M(T.format===Ys,T.type),oe&&(zt?e.texStorage2D(n.TEXTURE_2D,1,Rt,ot.width,ot.height):e.texImage2D(n.TEXTURE_2D,0,Rt,ot.width,ot.height,0,mt,Ht,null));else if(T.isDataTexture)if(kt.length>0){zt&&oe&&e.texStorage2D(n.TEXTURE_2D,at,Rt,kt[0].width,kt[0].height);for(let Q=0,tt=kt.length;Q<tt;Q++)xt=kt[Q],zt?z&&e.texSubImage2D(n.TEXTURE_2D,Q,0,0,xt.width,xt.height,mt,Ht,xt.data):e.texImage2D(n.TEXTURE_2D,Q,Rt,xt.width,xt.height,0,mt,Ht,xt.data);T.generateMipmaps=!1}else zt?(oe&&e.texStorage2D(n.TEXTURE_2D,at,Rt,ot.width,ot.height),z&&e.texSubImage2D(n.TEXTURE_2D,0,0,0,ot.width,ot.height,mt,Ht,ot.data)):e.texImage2D(n.TEXTURE_2D,0,Rt,ot.width,ot.height,0,mt,Ht,ot.data);else if(T.isCompressedTexture)if(T.isCompressedArrayTexture){zt&&oe&&e.texStorage3D(n.TEXTURE_2D_ARRAY,at,Rt,kt[0].width,kt[0].height,ot.depth);for(let Q=0,tt=kt.length;Q<tt;Q++)if(xt=kt[Q],T.format!==hn)if(mt!==null)if(zt){if(z)if(T.layerUpdates.size>0){let dt=pf(xt.width,xt.height,T.format,T.type);for(let At of T.layerUpdates){let Vt=xt.data.subarray(At*dt/xt.data.BYTES_PER_ELEMENT,(At+1)*dt/xt.data.BYTES_PER_ELEMENT);e.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,Q,0,0,At,xt.width,xt.height,1,mt,Vt,0,0)}T.clearLayerUpdates()}else e.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,Q,0,0,0,xt.width,xt.height,ot.depth,mt,xt.data,0,0)}else e.compressedTexImage3D(n.TEXTURE_2D_ARRAY,Q,Rt,xt.width,xt.height,ot.depth,0,xt.data,0,0);else console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else zt?z&&e.texSubImage3D(n.TEXTURE_2D_ARRAY,Q,0,0,0,xt.width,xt.height,ot.depth,mt,Ht,xt.data):e.texImage3D(n.TEXTURE_2D_ARRAY,Q,Rt,xt.width,xt.height,ot.depth,0,mt,Ht,xt.data)}else{zt&&oe&&e.texStorage2D(n.TEXTURE_2D,at,Rt,kt[0].width,kt[0].height);for(let Q=0,tt=kt.length;Q<tt;Q++)xt=kt[Q],T.format!==hn?mt!==null?zt?z&&e.compressedTexSubImage2D(n.TEXTURE_2D,Q,0,0,xt.width,xt.height,mt,xt.data):e.compressedTexImage2D(n.TEXTURE_2D,Q,Rt,xt.width,xt.height,0,xt.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):zt?z&&e.texSubImage2D(n.TEXTURE_2D,Q,0,0,xt.width,xt.height,mt,Ht,xt.data):e.texImage2D(n.TEXTURE_2D,Q,Rt,xt.width,xt.height,0,mt,Ht,xt.data)}else if(T.isDataArrayTexture)if(zt){if(oe&&e.texStorage3D(n.TEXTURE_2D_ARRAY,at,Rt,ot.width,ot.height,ot.depth),z)if(T.layerUpdates.size>0){let Q=pf(ot.width,ot.height,T.format,T.type);for(let tt of T.layerUpdates){let dt=ot.data.subarray(tt*Q/ot.data.BYTES_PER_ELEMENT,(tt+1)*Q/ot.data.BYTES_PER_ELEMENT);e.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,tt,ot.width,ot.height,1,mt,Ht,dt)}T.clearLayerUpdates()}else e.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,ot.width,ot.height,ot.depth,mt,Ht,ot.data)}else e.texImage3D(n.TEXTURE_2D_ARRAY,0,Rt,ot.width,ot.height,ot.depth,0,mt,Ht,ot.data);else if(T.isData3DTexture)zt?(oe&&e.texStorage3D(n.TEXTURE_3D,at,Rt,ot.width,ot.height,ot.depth),z&&e.texSubImage3D(n.TEXTURE_3D,0,0,0,0,ot.width,ot.height,ot.depth,mt,Ht,ot.data)):e.texImage3D(n.TEXTURE_3D,0,Rt,ot.width,ot.height,ot.depth,0,mt,Ht,ot.data);else if(T.isFramebufferTexture){if(oe)if(zt)e.texStorage2D(n.TEXTURE_2D,at,Rt,ot.width,ot.height);else{let Q=ot.width,tt=ot.height;for(let dt=0;dt<at;dt++)e.texImage2D(n.TEXTURE_2D,dt,Rt,Q,tt,0,mt,Ht,null),Q>>=1,tt>>=1}}else if(kt.length>0){if(zt&&oe){let Q=Nt(kt[0]);e.texStorage2D(n.TEXTURE_2D,at,Rt,Q.width,Q.height)}for(let Q=0,tt=kt.length;Q<tt;Q++)xt=kt[Q],zt?z&&e.texSubImage2D(n.TEXTURE_2D,Q,0,0,mt,Ht,xt):e.texImage2D(n.TEXTURE_2D,Q,Rt,mt,Ht,xt);T.generateMipmaps=!1}else if(zt){if(oe){let Q=Nt(ot);e.texStorage2D(n.TEXTURE_2D,at,Rt,Q.width,Q.height)}z&&e.texSubImage2D(n.TEXTURE_2D,0,0,0,mt,Ht,ot)}else e.texImage2D(n.TEXTURE_2D,0,Rt,mt,Ht,ot);m(T)&&v(it),Mt.__version=nt.version,T.onUpdate&&T.onUpdate(T)}k.__version=T.version}function W(k,T,K){if(T.image.length!==6)return;let it=Y(k,T),st=T.source;e.bindTexture(n.TEXTURE_CUBE_MAP,k.__webglTexture,n.TEXTURE0+K);let nt=i.get(st);if(st.version!==nt.__version||it===!0){e.activeTexture(n.TEXTURE0+K);let Mt=Qt.getPrimaries(Qt.workingColorSpace),ft=T.colorSpace===fi?null:Qt.getPrimaries(T.colorSpace),vt=T.colorSpace===fi||Mt===ft?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,T.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,T.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,T.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,vt);let Ut=T.isCompressedTexture||T.image[0].isCompressedTexture,ot=T.image[0]&&T.image[0].isDataTexture,mt=[];for(let tt=0;tt<6;tt++)!Ut&&!ot?mt[tt]=y(T.image[tt],!0,s.maxCubemapSize):mt[tt]=ot?T.image[tt].image:T.image[tt],mt[tt]=It(T,mt[tt]);let Ht=mt[0],Rt=r.convert(T.format,T.colorSpace),xt=r.convert(T.type),kt=b(T.internalFormat,Rt,xt,T.colorSpace),zt=T.isVideoTexture!==!0,oe=nt.__version===void 0||it===!0,z=st.dataReady,at=S(T,Ht);j(n.TEXTURE_CUBE_MAP,T);let Q;if(Ut){zt&&oe&&e.texStorage2D(n.TEXTURE_CUBE_MAP,at,kt,Ht.width,Ht.height);for(let tt=0;tt<6;tt++){Q=mt[tt].mipmaps;for(let dt=0;dt<Q.length;dt++){let At=Q[dt];T.format!==hn?Rt!==null?zt?z&&e.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,dt,0,0,At.width,At.height,Rt,At.data):e.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,dt,kt,At.width,At.height,0,At.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):zt?z&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,dt,0,0,At.width,At.height,Rt,xt,At.data):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,dt,kt,At.width,At.height,0,Rt,xt,At.data)}}}else{if(Q=T.mipmaps,zt&&oe){Q.length>0&&at++;let tt=Nt(mt[0]);e.texStorage2D(n.TEXTURE_CUBE_MAP,at,kt,tt.width,tt.height)}for(let tt=0;tt<6;tt++)if(ot){zt?z&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,0,0,0,mt[tt].width,mt[tt].height,Rt,xt,mt[tt].data):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,0,kt,mt[tt].width,mt[tt].height,0,Rt,xt,mt[tt].data);for(let dt=0;dt<Q.length;dt++){let Vt=Q[dt].image[tt].image;zt?z&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,dt+1,0,0,Vt.width,Vt.height,Rt,xt,Vt.data):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,dt+1,kt,Vt.width,Vt.height,0,Rt,xt,Vt.data)}}else{zt?z&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,0,0,0,Rt,xt,mt[tt]):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,0,kt,Rt,xt,mt[tt]);for(let dt=0;dt<Q.length;dt++){let At=Q[dt];zt?z&&e.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,dt+1,0,0,Rt,xt,At.image[tt]):e.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+tt,dt+1,kt,Rt,xt,At.image[tt])}}}m(T)&&v(n.TEXTURE_CUBE_MAP),nt.__version=st.version,T.onUpdate&&T.onUpdate(T)}k.__version=T.version}function et(k,T,K,it,st,nt){let Mt=r.convert(K.format,K.colorSpace),ft=r.convert(K.type),vt=b(K.internalFormat,Mt,ft,K.colorSpace);if(!i.get(T).__hasExternalTextures){let ot=Math.max(1,T.width>>nt),mt=Math.max(1,T.height>>nt);st===n.TEXTURE_3D||st===n.TEXTURE_2D_ARRAY?e.texImage3D(st,nt,vt,ot,mt,T.depth,0,Mt,ft,null):e.texImage2D(st,nt,vt,ot,mt,0,Mt,ft,null)}e.bindFramebuffer(n.FRAMEBUFFER,k),St(T)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,it,st,i.get(K).__webglTexture,0,ee(T)):(st===n.TEXTURE_2D||st>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&st<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,it,st,i.get(K).__webglTexture,nt),e.bindFramebuffer(n.FRAMEBUFFER,null)}function lt(k,T,K){if(n.bindRenderbuffer(n.RENDERBUFFER,k),T.depthBuffer){let it=T.depthTexture,st=it&&it.isDepthTexture?it.type:null,nt=M(T.stencilBuffer,st),Mt=T.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,ft=ee(T);St(T)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ft,nt,T.width,T.height):K?n.renderbufferStorageMultisample(n.RENDERBUFFER,ft,nt,T.width,T.height):n.renderbufferStorage(n.RENDERBUFFER,nt,T.width,T.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,Mt,n.RENDERBUFFER,k)}else{let it=T.textures;for(let st=0;st<it.length;st++){let nt=it[st],Mt=r.convert(nt.format,nt.colorSpace),ft=r.convert(nt.type),vt=b(nt.internalFormat,Mt,ft,nt.colorSpace),Ut=ee(T);K&&St(T)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,Ut,vt,T.width,T.height):St(T)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,Ut,vt,T.width,T.height):n.renderbufferStorage(n.RENDERBUFFER,vt,T.width,T.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function rt(k,T){if(T&&T.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(e.bindFramebuffer(n.FRAMEBUFFER,k),!(T.depthTexture&&T.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");(!i.get(T.depthTexture).__webglTexture||T.depthTexture.image.width!==T.width||T.depthTexture.image.height!==T.height)&&(T.depthTexture.image.width=T.width,T.depthTexture.image.height=T.height,T.depthTexture.needsUpdate=!0),F(T.depthTexture,0);let it=i.get(T.depthTexture).__webglTexture,st=ee(T);if(T.depthTexture.format===$s)St(T)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,it,0,st):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,it,0);else if(T.depthTexture.format===Ys)St(T)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,it,0,st):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,it,0);else throw new Error("Unknown depthTexture format")}function yt(k){let T=i.get(k),K=k.isWebGLCubeRenderTarget===!0;if(k.depthTexture&&!T.__autoAllocateDepthBuffer){if(K)throw new Error("target.depthTexture not supported in Cube render targets");rt(T.__webglFramebuffer,k)}else if(K){T.__webglDepthbuffer=[];for(let it=0;it<6;it++)e.bindFramebuffer(n.FRAMEBUFFER,T.__webglFramebuffer[it]),T.__webglDepthbuffer[it]=n.createRenderbuffer(),lt(T.__webglDepthbuffer[it],k,!1)}else e.bindFramebuffer(n.FRAMEBUFFER,T.__webglFramebuffer),T.__webglDepthbuffer=n.createRenderbuffer(),lt(T.__webglDepthbuffer,k,!1);e.bindFramebuffer(n.FRAMEBUFFER,null)}function gt(k,T,K){let it=i.get(k);T!==void 0&&et(it.__webglFramebuffer,k,k.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),K!==void 0&&yt(k)}function Dt(k){let T=k.texture,K=i.get(k),it=i.get(T);k.addEventListener("dispose",E);let st=k.textures,nt=k.isWebGLCubeRenderTarget===!0,Mt=st.length>1;if(Mt||(it.__webglTexture===void 0&&(it.__webglTexture=n.createTexture()),it.__version=T.version,o.memory.textures++),nt){K.__webglFramebuffer=[];for(let ft=0;ft<6;ft++)if(T.mipmaps&&T.mipmaps.length>0){K.__webglFramebuffer[ft]=[];for(let vt=0;vt<T.mipmaps.length;vt++)K.__webglFramebuffer[ft][vt]=n.createFramebuffer()}else K.__webglFramebuffer[ft]=n.createFramebuffer()}else{if(T.mipmaps&&T.mipmaps.length>0){K.__webglFramebuffer=[];for(let ft=0;ft<T.mipmaps.length;ft++)K.__webglFramebuffer[ft]=n.createFramebuffer()}else K.__webglFramebuffer=n.createFramebuffer();if(Mt)for(let ft=0,vt=st.length;ft<vt;ft++){let Ut=i.get(st[ft]);Ut.__webglTexture===void 0&&(Ut.__webglTexture=n.createTexture(),o.memory.textures++)}if(k.samples>0&&St(k)===!1){K.__webglMultisampledFramebuffer=n.createFramebuffer(),K.__webglColorRenderbuffer=[],e.bindFramebuffer(n.FRAMEBUFFER,K.__webglMultisampledFramebuffer);for(let ft=0;ft<st.length;ft++){let vt=st[ft];K.__webglColorRenderbuffer[ft]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,K.__webglColorRenderbuffer[ft]);let Ut=r.convert(vt.format,vt.colorSpace),ot=r.convert(vt.type),mt=b(vt.internalFormat,Ut,ot,vt.colorSpace,k.isXRRenderTarget===!0),Ht=ee(k);n.renderbufferStorageMultisample(n.RENDERBUFFER,Ht,mt,k.width,k.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ft,n.RENDERBUFFER,K.__webglColorRenderbuffer[ft])}n.bindRenderbuffer(n.RENDERBUFFER,null),k.depthBuffer&&(K.__webglDepthRenderbuffer=n.createRenderbuffer(),lt(K.__webglDepthRenderbuffer,k,!0)),e.bindFramebuffer(n.FRAMEBUFFER,null)}}if(nt){e.bindTexture(n.TEXTURE_CUBE_MAP,it.__webglTexture),j(n.TEXTURE_CUBE_MAP,T);for(let ft=0;ft<6;ft++)if(T.mipmaps&&T.mipmaps.length>0)for(let vt=0;vt<T.mipmaps.length;vt++)et(K.__webglFramebuffer[ft][vt],k,T,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+ft,vt);else et(K.__webglFramebuffer[ft],k,T,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+ft,0);m(T)&&v(n.TEXTURE_CUBE_MAP),e.unbindTexture()}else if(Mt){for(let ft=0,vt=st.length;ft<vt;ft++){let Ut=st[ft],ot=i.get(Ut);e.bindTexture(n.TEXTURE_2D,ot.__webglTexture),j(n.TEXTURE_2D,Ut),et(K.__webglFramebuffer,k,Ut,n.COLOR_ATTACHMENT0+ft,n.TEXTURE_2D,0),m(Ut)&&v(n.TEXTURE_2D)}e.unbindTexture()}else{let ft=n.TEXTURE_2D;if((k.isWebGL3DRenderTarget||k.isWebGLArrayRenderTarget)&&(ft=k.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),e.bindTexture(ft,it.__webglTexture),j(ft,T),T.mipmaps&&T.mipmaps.length>0)for(let vt=0;vt<T.mipmaps.length;vt++)et(K.__webglFramebuffer[vt],k,T,n.COLOR_ATTACHMENT0,ft,vt);else et(K.__webglFramebuffer,k,T,n.COLOR_ATTACHMENT0,ft,0);m(T)&&v(ft),e.unbindTexture()}k.depthBuffer&&yt(k)}function le(k){let T=k.textures;for(let K=0,it=T.length;K<it;K++){let st=T[K];if(m(st)){let nt=k.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:n.TEXTURE_2D,Mt=i.get(st).__webglTexture;e.bindTexture(nt,Mt),v(nt),e.unbindTexture()}}}let N=[],pe=[];function Jt(k){if(k.samples>0){if(St(k)===!1){let T=k.textures,K=k.width,it=k.height,st=n.COLOR_BUFFER_BIT,nt=k.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Mt=i.get(k),ft=T.length>1;if(ft)for(let vt=0;vt<T.length;vt++)e.bindFramebuffer(n.FRAMEBUFFER,Mt.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+vt,n.RENDERBUFFER,null),e.bindFramebuffer(n.FRAMEBUFFER,Mt.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+vt,n.TEXTURE_2D,null,0);e.bindFramebuffer(n.READ_FRAMEBUFFER,Mt.__webglMultisampledFramebuffer),e.bindFramebuffer(n.DRAW_FRAMEBUFFER,Mt.__webglFramebuffer);for(let vt=0;vt<T.length;vt++){if(k.resolveDepthBuffer&&(k.depthBuffer&&(st|=n.DEPTH_BUFFER_BIT),k.stencilBuffer&&k.resolveStencilBuffer&&(st|=n.STENCIL_BUFFER_BIT)),ft){n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Mt.__webglColorRenderbuffer[vt]);let Ut=i.get(T[vt]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,Ut,0)}n.blitFramebuffer(0,0,K,it,0,0,K,it,st,n.NEAREST),l===!0&&(N.length=0,pe.length=0,N.push(n.COLOR_ATTACHMENT0+vt),k.depthBuffer&&k.resolveDepthBuffer===!1&&(N.push(nt),pe.push(nt),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,pe)),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,N))}if(e.bindFramebuffer(n.READ_FRAMEBUFFER,null),e.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),ft)for(let vt=0;vt<T.length;vt++){e.bindFramebuffer(n.FRAMEBUFFER,Mt.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+vt,n.RENDERBUFFER,Mt.__webglColorRenderbuffer[vt]);let Ut=i.get(T[vt]).__webglTexture;e.bindFramebuffer(n.FRAMEBUFFER,Mt.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+vt,n.TEXTURE_2D,Ut,0)}e.bindFramebuffer(n.DRAW_FRAMEBUFFER,Mt.__webglMultisampledFramebuffer)}else if(k.depthBuffer&&k.resolveDepthBuffer===!1&&l){let T=k.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[T])}}}function ee(k){return Math.min(s.maxSamples,k.samples)}function St(k){let T=i.get(k);return k.samples>0&&t.has("WEBGL_multisampled_render_to_texture")===!0&&T.__useRenderToTexture!==!1}function me(k){let T=o.render.frame;d.get(k)!==T&&(d.set(k,T),k.update())}function It(k,T){let K=k.colorSpace,it=k.format,st=k.type;return k.isCompressedTexture===!0||k.isVideoTexture===!0||K!==_i&&K!==fi&&(Qt.getTransfer(K)===ie?(it!==hn||st!==Zn)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",K)),T}function Nt(k){return typeof HTMLImageElement<"u"&&k instanceof HTMLImageElement?(c.width=k.naturalWidth||k.width,c.height=k.naturalHeight||k.height):typeof VideoFrame<"u"&&k instanceof VideoFrame?(c.width=k.displayWidth,c.height=k.displayHeight):(c.width=k.width,c.height=k.height),c}this.allocateTextureUnit=U,this.resetTextureUnits=L,this.setTexture2D=F,this.setTexture2DArray=P,this.setTexture3D=B,this.setTextureCube=G,this.rebindTextures=gt,this.setupRenderTarget=Dt,this.updateRenderTargetMipmap=le,this.updateMultisampleRenderTarget=Jt,this.setupDepthRenderbuffer=yt,this.setupFrameBufferTexture=et,this.useMultisampledRTT=St}function R_(n,t){function e(i,s=fi){let r,o=Qt.getTransfer(s);if(i===Zn)return n.UNSIGNED_BYTE;if(i===bd)return n.UNSIGNED_SHORT_4_4_4_4;if(i===Sd)return n.UNSIGNED_SHORT_5_5_5_1;if(i===Pf)return n.UNSIGNED_INT_5_9_9_9_REV;if(i===Rf)return n.BYTE;if(i===Lf)return n.SHORT;if(i===Ar)return n.UNSIGNED_SHORT;if(i===wd)return n.INT;if(i===Qi)return n.UNSIGNED_INT;if(i===Yn)return n.FLOAT;if(i===Nr)return n.HALF_FLOAT;if(i===If)return n.ALPHA;if(i===kf)return n.RGB;if(i===hn)return n.RGBA;if(i===Df)return n.LUMINANCE;if(i===Nf)return n.LUMINANCE_ALPHA;if(i===$s)return n.DEPTH_COMPONENT;if(i===Ys)return n.DEPTH_STENCIL;if(i===Uf)return n.RED;if(i===Md)return n.RED_INTEGER;if(i===Of)return n.RG;if(i===Ed)return n.RG_INTEGER;if(i===Ad)return n.RGBA_INTEGER;if(i===Vo||i===Wo||i===Go||i===qo)if(o===ie)if(r=t.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(i===Vo)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(i===Wo)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(i===Go)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(i===qo)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=t.get("WEBGL_compressed_texture_s3tc"),r!==null){if(i===Vo)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(i===Wo)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(i===Go)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(i===qo)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(i===hc||i===fc||i===pc||i===mc)if(r=t.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(i===hc)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(i===fc)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(i===pc)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(i===mc)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(i===gc||i===vc||i===yc)if(r=t.get("WEBGL_compressed_texture_etc"),r!==null){if(i===gc||i===vc)return o===ie?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(i===yc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(i===xc||i===_c||i===wc||i===bc||i===Sc||i===Mc||i===Ec||i===Ac||i===Tc||i===Cc||i===Rc||i===Lc||i===Pc||i===Ic)if(r=t.get("WEBGL_compressed_texture_astc"),r!==null){if(i===xc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(i===_c)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(i===wc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(i===bc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(i===Sc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(i===Mc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(i===Ec)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(i===Ac)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(i===Tc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(i===Cc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(i===Rc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(i===Lc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(i===Pc)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(i===Ic)return o===ie?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(i===Xo||i===kc||i===Dc)if(r=t.get("EXT_texture_compression_bptc"),r!==null){if(i===Xo)return o===ie?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(i===kc)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(i===Dc)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(i===Ff||i===Nc||i===Uc||i===Oc)if(r=t.get("EXT_texture_compression_rgtc"),r!==null){if(i===Xo)return r.COMPRESSED_RED_RGTC1_EXT;if(i===Nc)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(i===Uc)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(i===Oc)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return i===Xs?n.UNSIGNED_INT_24_8:n[i]!==void 0?n[i]:null}return{convert:e}}var td=class extends Oe{constructor(t=[]){super(),this.isArrayCamera=!0,this.cameras=t}},zs=class extends Ee{constructor(){super(),this.isGroup=!0,this.type="Group"}},L_={type:"move"},Er=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new zs,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new zs,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new $,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new $),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new zs,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new $,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new $),this._grip}dispatchEvent(t){return this._targetRay!==null&&this._targetRay.dispatchEvent(t),this._grip!==null&&this._grip.dispatchEvent(t),this._hand!==null&&this._hand.dispatchEvent(t),this}connect(t){if(t&&t.hand){let e=this._hand;if(e)for(let i of t.hand.values())this._getHandJoint(e,i)}return this.dispatchEvent({type:"connected",data:t}),this}disconnect(t){return this.dispatchEvent({type:"disconnected",data:t}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(t,e,i){let s=null,r=null,o=null,a=this._targetRay,l=this._grip,c=this._hand;if(t&&e.session.visibilityState!=="visible-blurred"){if(c&&t.hand){o=!0;for(let y of t.hand.values()){let m=e.getJointPose(y,i),v=this._getHandJoint(c,y);m!==null&&(v.matrix.fromArray(m.transform.matrix),v.matrix.decompose(v.position,v.rotation,v.scale),v.matrixWorldNeedsUpdate=!0,v.jointRadius=m.radius),v.visible=m!==null}let d=c.joints["index-finger-tip"],u=c.joints["thumb-tip"],h=d.position.distanceTo(u.position),p=.02,f=.005;c.inputState.pinching&&h>p+f?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:t.handedness,target:this})):!c.inputState.pinching&&h<=p-f&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:t.handedness,target:this}))}else l!==null&&t.gripSpace&&(r=e.getPose(t.gripSpace,i),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.rotation,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1));a!==null&&(s=e.getPose(t.targetRaySpace,i),s===null&&r!==null&&(s=r),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(L_)))}return a!==null&&(a.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(t,e){if(t.joints[e.jointName]===void 0){let i=new zs;i.matrixAutoUpdate=!1,i.visible=!1,t.joints[e.jointName]=i,t.add(i)}return t.joints[e.jointName]}},P_=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,I_=`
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

}`,ed=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(t,e,i){if(this.texture===null){let s=new Ye,r=t.properties.get(s);r.__webglTexture=e.texture,(e.depthNear!=i.depthNear||e.depthFar!=i.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=s}}getMesh(t){if(this.texture!==null&&this.mesh===null){let e=t.cameras[0].viewport,i=new Ln({vertexShader:P_,fragmentShader:I_,uniforms:{depthColor:{value:this.texture},depthWidth:{value:e.z},depthHeight:{value:e.w}}});this.mesh=new te(new ca(20,20),i)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},nd=class extends yi{constructor(t,e){super();let i=this,s=null,r=1,o=null,a="local-floor",l=1,c=null,d=null,u=null,h=null,p=null,f=null,y=new ed,m=e.getContextAttributes(),v=null,b=null,M=[],S=[],C=new Pt,E=null,A=new Oe;A.layers.enable(1),A.viewport=new we;let _=new Oe;_.layers.enable(2),_.viewport=new we;let x=[A,_],w=new td;w.layers.enable(1),w.layers.enable(2);let L=null,U=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(W){let et=M[W];return et===void 0&&(et=new Er,M[W]=et),et.getTargetRaySpace()},this.getControllerGrip=function(W){let et=M[W];return et===void 0&&(et=new Er,M[W]=et),et.getGripSpace()},this.getHand=function(W){let et=M[W];return et===void 0&&(et=new Er,M[W]=et),et.getHandSpace()};function O(W){let et=S.indexOf(W.inputSource);if(et===-1)return;let lt=M[et];lt!==void 0&&(lt.update(W.inputSource,W.frame,c||o),lt.dispatchEvent({type:W.type,data:W.inputSource}))}function F(){s.removeEventListener("select",O),s.removeEventListener("selectstart",O),s.removeEventListener("selectend",O),s.removeEventListener("squeeze",O),s.removeEventListener("squeezestart",O),s.removeEventListener("squeezeend",O),s.removeEventListener("end",F),s.removeEventListener("inputsourceschange",P);for(let W=0;W<M.length;W++){let et=S[W];et!==null&&(S[W]=null,M[W].disconnect(et))}L=null,U=null,y.reset(),t.setRenderTarget(v),p=null,h=null,u=null,s=null,b=null,ht.stop(),i.isPresenting=!1,t.setPixelRatio(E),t.setSize(C.width,C.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(W){r=W,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(W){a=W,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(W){c=W},this.getBaseLayer=function(){return h!==null?h:p},this.getBinding=function(){return u},this.getFrame=function(){return f},this.getSession=function(){return s},this.setSession=async function(W){if(s=W,s!==null){if(v=t.getRenderTarget(),s.addEventListener("select",O),s.addEventListener("selectstart",O),s.addEventListener("selectend",O),s.addEventListener("squeeze",O),s.addEventListener("squeezestart",O),s.addEventListener("squeezeend",O),s.addEventListener("end",F),s.addEventListener("inputsourceschange",P),m.xrCompatible!==!0&&await e.makeXRCompatible(),E=t.getPixelRatio(),t.getSize(C),s.renderState.layers===void 0){let et={antialias:m.antialias,alpha:!0,depth:m.depth,stencil:m.stencil,framebufferScaleFactor:r};p=new XRWebGLLayer(s,e,et),s.updateRenderState({baseLayer:p}),t.setPixelRatio(1),t.setSize(p.framebufferWidth,p.framebufferHeight,!1),b=new Jn(p.framebufferWidth,p.framebufferHeight,{format:hn,type:Zn,colorSpace:t.outputColorSpace,stencilBuffer:m.stencil})}else{let et=null,lt=null,rt=null;m.depth&&(rt=m.stencil?e.DEPTH24_STENCIL8:e.DEPTH_COMPONENT24,et=m.stencil?Ys:$s,lt=m.stencil?Xs:Qi);let yt={colorFormat:e.RGBA8,depthFormat:rt,scaleFactor:r};u=new XRWebGLBinding(s,e),h=u.createProjectionLayer(yt),s.updateRenderState({layers:[h]}),t.setPixelRatio(1),t.setSize(h.textureWidth,h.textureHeight,!1),b=new Jn(h.textureWidth,h.textureHeight,{format:hn,type:Zn,depthTexture:new ha(h.textureWidth,h.textureHeight,lt,void 0,void 0,void 0,void 0,void 0,void 0,et),stencilBuffer:m.stencil,colorSpace:t.outputColorSpace,samples:m.antialias?4:0,resolveDepthBuffer:h.ignoreDepthValues===!1})}b.isXRRenderTarget=!0,this.setFoveation(l),c=null,o=await s.requestReferenceSpace(a),ht.setContext(s),ht.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return y.getDepthTexture()};function P(W){for(let et=0;et<W.removed.length;et++){let lt=W.removed[et],rt=S.indexOf(lt);rt>=0&&(S[rt]=null,M[rt].disconnect(lt))}for(let et=0;et<W.added.length;et++){let lt=W.added[et],rt=S.indexOf(lt);if(rt===-1){for(let gt=0;gt<M.length;gt++)if(gt>=S.length){S.push(lt),rt=gt;break}else if(S[gt]===null){S[gt]=lt,rt=gt;break}if(rt===-1)break}let yt=M[rt];yt&&yt.connect(lt)}}let B=new $,G=new $;function I(W,et,lt){B.setFromMatrixPosition(et.matrixWorld),G.setFromMatrixPosition(lt.matrixWorld);let rt=B.distanceTo(G),yt=et.projectionMatrix.elements,gt=lt.projectionMatrix.elements,Dt=yt[14]/(yt[10]-1),le=yt[14]/(yt[10]+1),N=(yt[9]+1)/yt[5],pe=(yt[9]-1)/yt[5],Jt=(yt[8]-1)/yt[0],ee=(gt[8]+1)/gt[0],St=Dt*Jt,me=Dt*ee,It=rt/(-Jt+ee),Nt=It*-Jt;et.matrixWorld.decompose(W.position,W.quaternion,W.scale),W.translateX(Nt),W.translateZ(It),W.matrixWorld.compose(W.position,W.quaternion,W.scale),W.matrixWorldInverse.copy(W.matrixWorld).invert();let k=Dt+It,T=le+It,K=St-Nt,it=me+(rt-Nt),st=N*le/T*k,nt=pe*le/T*k;W.projectionMatrix.makePerspective(K,it,st,nt,k,T),W.projectionMatrixInverse.copy(W.projectionMatrix).invert()}function J(W,et){et===null?W.matrixWorld.copy(W.matrix):W.matrixWorld.multiplyMatrices(et.matrixWorld,W.matrix),W.matrixWorldInverse.copy(W.matrixWorld).invert()}this.updateCamera=function(W){if(s===null)return;y.texture!==null&&(W.near=y.depthNear,W.far=y.depthFar),w.near=_.near=A.near=W.near,w.far=_.far=A.far=W.far,(L!==w.near||U!==w.far)&&(s.updateRenderState({depthNear:w.near,depthFar:w.far}),L=w.near,U=w.far,A.near=L,A.far=U,_.near=L,_.far=U,A.updateProjectionMatrix(),_.updateProjectionMatrix(),W.updateProjectionMatrix());let et=W.parent,lt=w.cameras;J(w,et);for(let rt=0;rt<lt.length;rt++)J(lt[rt],et);lt.length===2?I(w,A,_):w.projectionMatrix.copy(A.projectionMatrix),Z(W,w,et)};function Z(W,et,lt){lt===null?W.matrix.copy(et.matrixWorld):(W.matrix.copy(lt.matrixWorld),W.matrix.invert(),W.matrix.multiply(et.matrixWorld)),W.matrix.decompose(W.position,W.quaternion,W.scale),W.updateMatrixWorld(!0),W.projectionMatrix.copy(et.projectionMatrix),W.projectionMatrixInverse.copy(et.projectionMatrixInverse),W.isPerspectiveCamera&&(W.fov=zc*2*Math.atan(1/W.projectionMatrix.elements[5]),W.zoom=1)}this.getCamera=function(){return w},this.getFoveation=function(){if(!(h===null&&p===null))return l},this.setFoveation=function(W){l=W,h!==null&&(h.fixedFoveation=W),p!==null&&p.fixedFoveation!==void 0&&(p.fixedFoveation=W)},this.hasDepthSensing=function(){return y.texture!==null},this.getDepthSensingMesh=function(){return y.getMesh(w)};let j=null;function Y(W,et){if(d=et.getViewerPose(c||o),f=et,d!==null){let lt=d.views;p!==null&&(t.setRenderTargetFramebuffer(b,p.framebuffer),t.setRenderTarget(b));let rt=!1;lt.length!==w.cameras.length&&(w.cameras.length=0,rt=!0);for(let gt=0;gt<lt.length;gt++){let Dt=lt[gt],le=null;if(p!==null)le=p.getViewport(Dt);else{let pe=u.getViewSubImage(h,Dt);le=pe.viewport,gt===0&&(t.setRenderTargetTextures(b,pe.colorTexture,h.ignoreDepthValues?void 0:pe.depthStencilTexture),t.setRenderTarget(b))}let N=x[gt];N===void 0&&(N=new Oe,N.layers.enable(gt),N.viewport=new we,x[gt]=N),N.matrix.fromArray(Dt.transform.matrix),N.matrix.decompose(N.position,N.quaternion,N.scale),N.projectionMatrix.fromArray(Dt.projectionMatrix),N.projectionMatrixInverse.copy(N.projectionMatrix).invert(),N.viewport.set(le.x,le.y,le.width,le.height),gt===0&&(w.matrix.copy(N.matrix),w.matrix.decompose(w.position,w.quaternion,w.scale)),rt===!0&&w.cameras.push(N)}let yt=s.enabledFeatures;if(yt&&yt.includes("depth-sensing")){let gt=u.getDepthInformation(lt[0]);gt&&gt.isValid&&gt.texture&&y.init(t,gt,s.renderState)}}for(let lt=0;lt<M.length;lt++){let rt=S[lt],yt=M[lt];rt!==null&&yt!==void 0&&yt.update(rt,et,c||o)}j&&j(W,et),et.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:et}),f=null}let ht=new Wf;ht.setAnimationLoop(Y),this.setAnimationLoop=function(W){j=W},this.dispose=function(){}}},qi=new Cn,k_=new ae;function D_(n,t){function e(m,v){m.matrixAutoUpdate===!0&&m.updateMatrix(),v.value.copy(m.matrix)}function i(m,v){v.color.getRGB(m.fogColor.value,Vf(n)),v.isFog?(m.fogNear.value=v.near,m.fogFar.value=v.far):v.isFogExp2&&(m.fogDensity.value=v.density)}function s(m,v,b,M,S){v.isMeshBasicMaterial||v.isMeshLambertMaterial?r(m,v):v.isMeshToonMaterial?(r(m,v),u(m,v)):v.isMeshPhongMaterial?(r(m,v),d(m,v)):v.isMeshStandardMaterial?(r(m,v),h(m,v),v.isMeshPhysicalMaterial&&p(m,v,S)):v.isMeshMatcapMaterial?(r(m,v),f(m,v)):v.isMeshDepthMaterial?r(m,v):v.isMeshDistanceMaterial?(r(m,v),y(m,v)):v.isMeshNormalMaterial?r(m,v):v.isLineBasicMaterial?(o(m,v),v.isLineDashedMaterial&&a(m,v)):v.isPointsMaterial?l(m,v,b,M):v.isSpriteMaterial?c(m,v):v.isShadowMaterial?(m.color.value.copy(v.color),m.opacity.value=v.opacity):v.isShaderMaterial&&(v.uniformsNeedUpdate=!1)}function r(m,v){m.opacity.value=v.opacity,v.color&&m.diffuse.value.copy(v.color),v.emissive&&m.emissive.value.copy(v.emissive).multiplyScalar(v.emissiveIntensity),v.map&&(m.map.value=v.map,e(v.map,m.mapTransform)),v.alphaMap&&(m.alphaMap.value=v.alphaMap,e(v.alphaMap,m.alphaMapTransform)),v.bumpMap&&(m.bumpMap.value=v.bumpMap,e(v.bumpMap,m.bumpMapTransform),m.bumpScale.value=v.bumpScale,v.side===Be&&(m.bumpScale.value*=-1)),v.normalMap&&(m.normalMap.value=v.normalMap,e(v.normalMap,m.normalMapTransform),m.normalScale.value.copy(v.normalScale),v.side===Be&&m.normalScale.value.negate()),v.displacementMap&&(m.displacementMap.value=v.displacementMap,e(v.displacementMap,m.displacementMapTransform),m.displacementScale.value=v.displacementScale,m.displacementBias.value=v.displacementBias),v.emissiveMap&&(m.emissiveMap.value=v.emissiveMap,e(v.emissiveMap,m.emissiveMapTransform)),v.specularMap&&(m.specularMap.value=v.specularMap,e(v.specularMap,m.specularMapTransform)),v.alphaTest>0&&(m.alphaTest.value=v.alphaTest);let b=t.get(v),M=b.envMap,S=b.envMapRotation;M&&(m.envMap.value=M,qi.copy(S),qi.x*=-1,qi.y*=-1,qi.z*=-1,M.isCubeTexture&&M.isRenderTargetTexture===!1&&(qi.y*=-1,qi.z*=-1),m.envMapRotation.value.setFromMatrix4(k_.makeRotationFromEuler(qi)),m.flipEnvMap.value=M.isCubeTexture&&M.isRenderTargetTexture===!1?-1:1,m.reflectivity.value=v.reflectivity,m.ior.value=v.ior,m.refractionRatio.value=v.refractionRatio),v.lightMap&&(m.lightMap.value=v.lightMap,m.lightMapIntensity.value=v.lightMapIntensity,e(v.lightMap,m.lightMapTransform)),v.aoMap&&(m.aoMap.value=v.aoMap,m.aoMapIntensity.value=v.aoMapIntensity,e(v.aoMap,m.aoMapTransform))}function o(m,v){m.diffuse.value.copy(v.color),m.opacity.value=v.opacity,v.map&&(m.map.value=v.map,e(v.map,m.mapTransform))}function a(m,v){m.dashSize.value=v.dashSize,m.totalSize.value=v.dashSize+v.gapSize,m.scale.value=v.scale}function l(m,v,b,M){m.diffuse.value.copy(v.color),m.opacity.value=v.opacity,m.size.value=v.size*b,m.scale.value=M*.5,v.map&&(m.map.value=v.map,e(v.map,m.uvTransform)),v.alphaMap&&(m.alphaMap.value=v.alphaMap,e(v.alphaMap,m.alphaMapTransform)),v.alphaTest>0&&(m.alphaTest.value=v.alphaTest)}function c(m,v){m.diffuse.value.copy(v.color),m.opacity.value=v.opacity,m.rotation.value=v.rotation,v.map&&(m.map.value=v.map,e(v.map,m.mapTransform)),v.alphaMap&&(m.alphaMap.value=v.alphaMap,e(v.alphaMap,m.alphaMapTransform)),v.alphaTest>0&&(m.alphaTest.value=v.alphaTest)}function d(m,v){m.specular.value.copy(v.specular),m.shininess.value=Math.max(v.shininess,1e-4)}function u(m,v){v.gradientMap&&(m.gradientMap.value=v.gradientMap)}function h(m,v){m.metalness.value=v.metalness,v.metalnessMap&&(m.metalnessMap.value=v.metalnessMap,e(v.metalnessMap,m.metalnessMapTransform)),m.roughness.value=v.roughness,v.roughnessMap&&(m.roughnessMap.value=v.roughnessMap,e(v.roughnessMap,m.roughnessMapTransform)),v.envMap&&(m.envMapIntensity.value=v.envMapIntensity)}function p(m,v,b){m.ior.value=v.ior,v.sheen>0&&(m.sheenColor.value.copy(v.sheenColor).multiplyScalar(v.sheen),m.sheenRoughness.value=v.sheenRoughness,v.sheenColorMap&&(m.sheenColorMap.value=v.sheenColorMap,e(v.sheenColorMap,m.sheenColorMapTransform)),v.sheenRoughnessMap&&(m.sheenRoughnessMap.value=v.sheenRoughnessMap,e(v.sheenRoughnessMap,m.sheenRoughnessMapTransform))),v.clearcoat>0&&(m.clearcoat.value=v.clearcoat,m.clearcoatRoughness.value=v.clearcoatRoughness,v.clearcoatMap&&(m.clearcoatMap.value=v.clearcoatMap,e(v.clearcoatMap,m.clearcoatMapTransform)),v.clearcoatRoughnessMap&&(m.clearcoatRoughnessMap.value=v.clearcoatRoughnessMap,e(v.clearcoatRoughnessMap,m.clearcoatRoughnessMapTransform)),v.clearcoatNormalMap&&(m.clearcoatNormalMap.value=v.clearcoatNormalMap,e(v.clearcoatNormalMap,m.clearcoatNormalMapTransform),m.clearcoatNormalScale.value.copy(v.clearcoatNormalScale),v.side===Be&&m.clearcoatNormalScale.value.negate())),v.dispersion>0&&(m.dispersion.value=v.dispersion),v.iridescence>0&&(m.iridescence.value=v.iridescence,m.iridescenceIOR.value=v.iridescenceIOR,m.iridescenceThicknessMinimum.value=v.iridescenceThicknessRange[0],m.iridescenceThicknessMaximum.value=v.iridescenceThicknessRange[1],v.iridescenceMap&&(m.iridescenceMap.value=v.iridescenceMap,e(v.iridescenceMap,m.iridescenceMapTransform)),v.iridescenceThicknessMap&&(m.iridescenceThicknessMap.value=v.iridescenceThicknessMap,e(v.iridescenceThicknessMap,m.iridescenceThicknessMapTransform))),v.transmission>0&&(m.transmission.value=v.transmission,m.transmissionSamplerMap.value=b.texture,m.transmissionSamplerSize.value.set(b.width,b.height),v.transmissionMap&&(m.transmissionMap.value=v.transmissionMap,e(v.transmissionMap,m.transmissionMapTransform)),m.thickness.value=v.thickness,v.thicknessMap&&(m.thicknessMap.value=v.thicknessMap,e(v.thicknessMap,m.thicknessMapTransform)),m.attenuationDistance.value=v.attenuationDistance,m.attenuationColor.value.copy(v.attenuationColor)),v.anisotropy>0&&(m.anisotropyVector.value.set(v.anisotropy*Math.cos(v.anisotropyRotation),v.anisotropy*Math.sin(v.anisotropyRotation)),v.anisotropyMap&&(m.anisotropyMap.value=v.anisotropyMap,e(v.anisotropyMap,m.anisotropyMapTransform))),m.specularIntensity.value=v.specularIntensity,m.specularColor.value.copy(v.specularColor),v.specularColorMap&&(m.specularColorMap.value=v.specularColorMap,e(v.specularColorMap,m.specularColorMapTransform)),v.specularIntensityMap&&(m.specularIntensityMap.value=v.specularIntensityMap,e(v.specularIntensityMap,m.specularIntensityMapTransform))}function f(m,v){v.matcap&&(m.matcap.value=v.matcap)}function y(m,v){let b=t.get(v).light;m.referencePosition.value.setFromMatrixPosition(b.matrixWorld),m.nearDistance.value=b.shadow.camera.near,m.farDistance.value=b.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function N_(n,t,e,i){let s={},r={},o=[],a=n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS);function l(b,M){let S=M.program;i.uniformBlockBinding(b,S)}function c(b,M){let S=s[b.id];S===void 0&&(f(b),S=d(b),s[b.id]=S,b.addEventListener("dispose",m));let C=M.program;i.updateUBOMapping(b,C);let E=t.render.frame;r[b.id]!==E&&(h(b),r[b.id]=E)}function d(b){let M=u();b.__bindingPointIndex=M;let S=n.createBuffer(),C=b.__size,E=b.usage;return n.bindBuffer(n.UNIFORM_BUFFER,S),n.bufferData(n.UNIFORM_BUFFER,C,E),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,M,S),S}function u(){for(let b=0;b<a;b++)if(o.indexOf(b)===-1)return o.push(b),b;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function h(b){let M=s[b.id],S=b.uniforms,C=b.__cache;n.bindBuffer(n.UNIFORM_BUFFER,M);for(let E=0,A=S.length;E<A;E++){let _=Array.isArray(S[E])?S[E]:[S[E]];for(let x=0,w=_.length;x<w;x++){let L=_[x];if(p(L,E,x,C)===!0){let U=L.__offset,O=Array.isArray(L.value)?L.value:[L.value],F=0;for(let P=0;P<O.length;P++){let B=O[P],G=y(B);typeof B=="number"||typeof B=="boolean"?(L.__data[0]=B,n.bufferSubData(n.UNIFORM_BUFFER,U+F,L.__data)):B.isMatrix3?(L.__data[0]=B.elements[0],L.__data[1]=B.elements[1],L.__data[2]=B.elements[2],L.__data[3]=0,L.__data[4]=B.elements[3],L.__data[5]=B.elements[4],L.__data[6]=B.elements[5],L.__data[7]=0,L.__data[8]=B.elements[6],L.__data[9]=B.elements[7],L.__data[10]=B.elements[8],L.__data[11]=0):(B.toArray(L.__data,F),F+=G.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,U,L.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function p(b,M,S,C){let E=b.value,A=M+"_"+S;if(C[A]===void 0)return typeof E=="number"||typeof E=="boolean"?C[A]=E:C[A]=E.clone(),!0;{let _=C[A];if(typeof E=="number"||typeof E=="boolean"){if(_!==E)return C[A]=E,!0}else if(_.equals(E)===!1)return _.copy(E),!0}return!1}function f(b){let M=b.uniforms,S=0,C=16;for(let A=0,_=M.length;A<_;A++){let x=Array.isArray(M[A])?M[A]:[M[A]];for(let w=0,L=x.length;w<L;w++){let U=x[w],O=Array.isArray(U.value)?U.value:[U.value];for(let F=0,P=O.length;F<P;F++){let B=O[F],G=y(B),I=S%C;I!==0&&C-I<G.boundary&&(S+=C-I),U.__data=new Float32Array(G.storage/Float32Array.BYTES_PER_ELEMENT),U.__offset=S,S+=G.storage}}}let E=S%C;return E>0&&(S+=C-E),b.__size=S,b.__cache={},this}function y(b){let M={boundary:0,storage:0};return typeof b=="number"||typeof b=="boolean"?(M.boundary=4,M.storage=4):b.isVector2?(M.boundary=8,M.storage=8):b.isVector3||b.isColor?(M.boundary=16,M.storage=12):b.isVector4?(M.boundary=16,M.storage=16):b.isMatrix3?(M.boundary=48,M.storage=48):b.isMatrix4?(M.boundary=64,M.storage=64):b.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",b),M}function m(b){let M=b.target;M.removeEventListener("dispose",m);let S=o.indexOf(M.__bindingPointIndex);o.splice(S,1),n.deleteBuffer(s[M.id]),delete s[M.id],delete r[M.id]}function v(){for(let b in s)n.deleteBuffer(s[b]);o=[],s={},r={}}return{bind:l,update:c,dispose:v}}var fa=class{constructor(t={}){let{canvas:e=$g(),context:i=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:a=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:d="default",failIfMajorPerformanceCaveat:u=!1}=t;this.isWebGLRenderer=!0;let h;if(i!==null){if(typeof WebGLRenderingContext<"u"&&i instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");h=i.getContextAttributes().alpha}else h=o;let p=new Uint32Array(4),f=new Int32Array(4),y=null,m=null,v=[],b=[];this.domElement=e,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this._outputColorSpace=En,this.toneMapping=mi,this.toneMappingExposure=1;let M=this,S=!1,C=0,E=0,A=null,_=-1,x=null,w=new we,L=new we,U=null,O=new Lt(0),F=0,P=e.width,B=e.height,G=1,I=null,J=null,Z=new we(0,0,P,B),j=new we(0,0,P,B),Y=!1,ht=new Cr,W=!1,et=!1,lt=new ae,rt=new $,yt=new we,gt={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},Dt=!1;function le(){return A===null?G:1}let N=i;function pe(R,H){return e.getContext(R,H)}try{let R={alpha:!0,depth:s,stencil:r,antialias:a,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:d,failIfMajorPerformanceCaveat:u};if("setAttribute"in e&&e.setAttribute("data-engine",`three.js r${_d}`),e.addEventListener("webglcontextlost",Q,!1),e.addEventListener("webglcontextrestored",tt,!1),e.addEventListener("webglcontextcreationerror",dt,!1),N===null){let H="webgl2";if(N=pe(H,R),N===null)throw pe(H)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}}catch(R){throw console.error("THREE.WebGLRenderer: "+R.message),R}let Jt,ee,St,me,It,Nt,k,T,K,it,st,nt,Mt,ft,vt,Ut,ot,mt,Ht,Rt,xt,kt,zt,oe;function z(){Jt=new Qy(N),Jt.init(),kt=new R_(N,Jt),ee=new Xy(N,Jt,t,kt),St=new A_(N),me=new nx(N),It=new p_,Nt=new C_(N,Jt,St,It,ee,kt,me),k=new Ky(M),T=new jy(M),K=new cv(N),zt=new Gy(N,K),it=new tx(N,K,me,zt),st=new sx(N,it,K,me),Ht=new ix(N,ee,Nt),Ut=new Yy(It),nt=new f_(M,k,T,Jt,ee,zt,Ut),Mt=new D_(M,It),ft=new g_,vt=new b_(Jt),mt=new Wy(M,k,T,St,st,h,l),ot=new E_(M,st,ee),oe=new N_(N,me,ee,St),Rt=new qy(N,Jt,me),xt=new ex(N,Jt,me),me.programs=nt.programs,M.capabilities=ee,M.extensions=Jt,M.properties=It,M.renderLists=ft,M.shadowMap=ot,M.state=St,M.info=me}z();let at=new nd(M,N);this.xr=at,this.getContext=function(){return N},this.getContextAttributes=function(){return N.getContextAttributes()},this.forceContextLoss=function(){let R=Jt.get("WEBGL_lose_context");R&&R.loseContext()},this.forceContextRestore=function(){let R=Jt.get("WEBGL_lose_context");R&&R.restoreContext()},this.getPixelRatio=function(){return G},this.setPixelRatio=function(R){R!==void 0&&(G=R,this.setSize(P,B,!1))},this.getSize=function(R){return R.set(P,B)},this.setSize=function(R,H,q=!0){if(at.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}P=R,B=H,e.width=Math.floor(R*G),e.height=Math.floor(H*G),q===!0&&(e.style.width=R+"px",e.style.height=H+"px"),this.setViewport(0,0,R,H)},this.getDrawingBufferSize=function(R){return R.set(P*G,B*G).floor()},this.setDrawingBufferSize=function(R,H,q){P=R,B=H,G=q,e.width=Math.floor(R*q),e.height=Math.floor(H*q),this.setViewport(0,0,R,H)},this.getCurrentViewport=function(R){return R.copy(w)},this.getViewport=function(R){return R.copy(Z)},this.setViewport=function(R,H,q,X){R.isVector4?Z.set(R.x,R.y,R.z,R.w):Z.set(R,H,q,X),St.viewport(w.copy(Z).multiplyScalar(G).round())},this.getScissor=function(R){return R.copy(j)},this.setScissor=function(R,H,q,X){R.isVector4?j.set(R.x,R.y,R.z,R.w):j.set(R,H,q,X),St.scissor(L.copy(j).multiplyScalar(G).round())},this.getScissorTest=function(){return Y},this.setScissorTest=function(R){St.setScissorTest(Y=R)},this.setOpaqueSort=function(R){I=R},this.setTransparentSort=function(R){J=R},this.getClearColor=function(R){return R.copy(mt.getClearColor())},this.setClearColor=function(){mt.setClearColor.apply(mt,arguments)},this.getClearAlpha=function(){return mt.getClearAlpha()},this.setClearAlpha=function(){mt.setClearAlpha.apply(mt,arguments)},this.clear=function(R=!0,H=!0,q=!0){let X=0;if(R){let V=!1;if(A!==null){let ct=A.texture.format;V=ct===Ad||ct===Ed||ct===Md}if(V){let ct=A.texture.type,pt=ct===Zn||ct===Qi||ct===Ar||ct===Xs||ct===bd||ct===Sd,_t=mt.getClearColor(),wt=mt.getClearAlpha(),Tt=_t.r,Ct=_t.g,Et=_t.b;pt?(p[0]=Tt,p[1]=Ct,p[2]=Et,p[3]=wt,N.clearBufferuiv(N.COLOR,0,p)):(f[0]=Tt,f[1]=Ct,f[2]=Et,f[3]=wt,N.clearBufferiv(N.COLOR,0,f))}else X|=N.COLOR_BUFFER_BIT}H&&(X|=N.DEPTH_BUFFER_BIT),q&&(X|=N.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),N.clear(X)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){e.removeEventListener("webglcontextlost",Q,!1),e.removeEventListener("webglcontextrestored",tt,!1),e.removeEventListener("webglcontextcreationerror",dt,!1),ft.dispose(),vt.dispose(),It.dispose(),k.dispose(),T.dispose(),st.dispose(),zt.dispose(),oe.dispose(),nt.dispose(),at.dispose(),at.removeEventListener("sessionstart",gn),at.removeEventListener("sessionend",Gd),Ai.stop()};function Q(R){R.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),S=!0}function tt(){console.log("THREE.WebGLRenderer: Context Restored."),S=!1;let R=me.autoReset,H=ot.enabled,q=ot.autoUpdate,X=ot.needsUpdate,V=ot.type;z(),me.autoReset=R,ot.enabled=H,ot.autoUpdate=q,ot.needsUpdate=X,ot.type=V}function dt(R){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",R.statusMessage)}function At(R){let H=R.target;H.removeEventListener("dispose",At),Vt(H)}function Vt(R){ge(R),It.remove(R)}function ge(R){let H=It.get(R).programs;H!==void 0&&(H.forEach(function(q){nt.releaseProgram(q)}),R.isShaderMaterial&&nt.releaseShaderCache(R))}this.renderBufferDirect=function(R,H,q,X,V,ct){H===null&&(H=gt);let pt=V.isMesh&&V.matrixWorld.determinant()<0,_t=qp(R,H,q,X,V);St.setMaterial(X,pt);let wt=q.index,Tt=1;if(X.wireframe===!0){if(wt=it.getWireframeAttribute(q),wt===void 0)return;Tt=2}let Ct=q.drawRange,Et=q.attributes.position,Xt=Ct.start*Tt,ce=(Ct.start+Ct.count)*Tt;ct!==null&&(Xt=Math.max(Xt,ct.start*Tt),ce=Math.min(ce,(ct.start+ct.count)*Tt)),wt!==null?(Xt=Math.max(Xt,0),ce=Math.min(ce,wt.count)):Et!=null&&(Xt=Math.max(Xt,0),ce=Math.min(ce,Et.count));let de=ce-Xt;if(de<0||de===1/0)return;zt.setup(V,X,_t,q,wt);let ze,Yt=Rt;if(wt!==null&&(ze=K.get(wt),Yt=xt,Yt.setIndex(ze)),V.isMesh)X.wireframe===!0?(St.setLineWidth(X.wireframeLinewidth*le()),Yt.setMode(N.LINES)):Yt.setMode(N.TRIANGLES);else if(V.isLine){let bt=X.linewidth;bt===void 0&&(bt=1),St.setLineWidth(bt*le()),V.isLineSegments?Yt.setMode(N.LINES):V.isLineLoop?Yt.setMode(N.LINE_LOOP):Yt.setMode(N.LINE_STRIP)}else V.isPoints?Yt.setMode(N.POINTS):V.isSprite&&Yt.setMode(N.TRIANGLES);if(V.isBatchedMesh)if(V._multiDrawInstances!==null)Yt.renderMultiDrawInstances(V._multiDrawStarts,V._multiDrawCounts,V._multiDrawCount,V._multiDrawInstances);else if(Jt.get("WEBGL_multi_draw"))Yt.renderMultiDraw(V._multiDrawStarts,V._multiDrawCounts,V._multiDrawCount);else{let bt=V._multiDrawStarts,Ce=V._multiDrawCounts,Kt=V._multiDrawCount,nn=wt?K.get(wt).bytesPerElement:1,cs=It.get(X).currentProgram.getUniforms();for(let He=0;He<Kt;He++)cs.setValue(N,"_gl_DrawID",He),Yt.render(bt[He]/nn,Ce[He])}else if(V.isInstancedMesh)Yt.renderInstances(Xt,de,V.count);else if(q.isInstancedBufferGeometry){let bt=q._maxInstanceCount!==void 0?q._maxInstanceCount:1/0,Ce=Math.min(q.instanceCount,bt);Yt.renderInstances(Xt,de,Ce)}else Yt.render(Xt,de)};function Te(R,H,q){R.transparent===!0&&R.side===dn&&R.forceSinglePass===!1?(R.side=Be,R.needsUpdate=!0,Hr(R,H,q),R.side=vi,R.needsUpdate=!0,Hr(R,H,q),R.side=dn):Hr(R,H,q)}this.compile=function(R,H,q=null){q===null&&(q=R),m=vt.get(q),m.init(H),b.push(m),q.traverseVisible(function(V){V.isLight&&V.layers.test(H.layers)&&(m.pushLight(V),V.castShadow&&m.pushShadow(V))}),R!==q&&R.traverseVisible(function(V){V.isLight&&V.layers.test(H.layers)&&(m.pushLight(V),V.castShadow&&m.pushShadow(V))}),m.setupLights();let X=new Set;return R.traverse(function(V){let ct=V.material;if(ct)if(Array.isArray(ct))for(let pt=0;pt<ct.length;pt++){let _t=ct[pt];Te(_t,q,V),X.add(_t)}else Te(ct,q,V),X.add(ct)}),b.pop(),m=null,X},this.compileAsync=function(R,H,q=null){let X=this.compile(R,H,q);return new Promise(V=>{function ct(){if(X.forEach(function(pt){It.get(pt).currentProgram.isReady()&&X.delete(pt)}),X.size===0){V(R);return}setTimeout(ct,10)}Jt.get("KHR_parallel_shader_compile")!==null?ct():setTimeout(ct,10)})};let qt=null;function Un(R){qt&&qt(R)}function gn(){Ai.stop()}function Gd(){Ai.start()}let Ai=new Wf;Ai.setAnimationLoop(Un),typeof self<"u"&&Ai.setContext(self),this.setAnimationLoop=function(R){qt=R,at.setAnimationLoop(R),R===null?Ai.stop():Ai.start()},at.addEventListener("sessionstart",gn),at.addEventListener("sessionend",Gd),this.render=function(R,H){if(H!==void 0&&H.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(S===!0)return;if(R.matrixWorldAutoUpdate===!0&&R.updateMatrixWorld(),H.parent===null&&H.matrixWorldAutoUpdate===!0&&H.updateMatrixWorld(),at.enabled===!0&&at.isPresenting===!0&&(at.cameraAutoUpdate===!0&&at.updateCamera(H),H=at.getCamera()),R.isScene===!0&&R.onBeforeRender(M,R,H,A),m=vt.get(R,b.length),m.init(H),b.push(m),lt.multiplyMatrices(H.projectionMatrix,H.matrixWorldInverse),ht.setFromProjectionMatrix(lt),et=this.localClippingEnabled,W=Ut.init(this.clippingPlanes,et),y=ft.get(R,v.length),y.init(),v.push(y),at.enabled===!0&&at.isPresenting===!0){let ct=M.xr.getDepthSensingMesh();ct!==null&&Ha(ct,H,-1/0,M.sortObjects)}Ha(R,H,0,M.sortObjects),y.finish(),M.sortObjects===!0&&y.sort(I,J),Dt=at.enabled===!1||at.isPresenting===!1||at.hasDepthSensing()===!1,Dt&&mt.addToRenderList(y,R),this.info.render.frame++,W===!0&&Ut.beginShadows();let q=m.state.shadowsArray;ot.render(q,R,H),W===!0&&Ut.endShadows(),this.info.autoReset===!0&&this.info.reset();let X=y.opaque,V=y.transmissive;if(m.setupLights(),H.isArrayCamera){let ct=H.cameras;if(V.length>0)for(let pt=0,_t=ct.length;pt<_t;pt++){let wt=ct[pt];Xd(X,V,R,wt)}Dt&&mt.render(R);for(let pt=0,_t=ct.length;pt<_t;pt++){let wt=ct[pt];qd(y,R,wt,wt.viewport)}}else V.length>0&&Xd(X,V,R,H),Dt&&mt.render(R),qd(y,R,H);A!==null&&(Nt.updateMultisampleRenderTarget(A),Nt.updateRenderTargetMipmap(A)),R.isScene===!0&&R.onAfterRender(M,R,H),zt.resetDefaultState(),_=-1,x=null,b.pop(),b.length>0?(m=b[b.length-1],W===!0&&Ut.setGlobalState(M.clippingPlanes,m.state.camera)):m=null,v.pop(),v.length>0?y=v[v.length-1]:y=null};function Ha(R,H,q,X){if(R.visible===!1)return;if(R.layers.test(H.layers)){if(R.isGroup)q=R.renderOrder;else if(R.isLOD)R.autoUpdate===!0&&R.update(H);else if(R.isLight)m.pushLight(R),R.castShadow&&m.pushShadow(R);else if(R.isSprite){if(!R.frustumCulled||ht.intersectsSprite(R)){X&&yt.setFromMatrixPosition(R.matrixWorld).applyMatrix4(lt);let pt=st.update(R),_t=R.material;_t.visible&&y.push(R,pt,_t,q,yt.z,null)}}else if((R.isMesh||R.isLine||R.isPoints)&&(!R.frustumCulled||ht.intersectsObject(R))){let pt=st.update(R),_t=R.material;if(X&&(R.boundingSphere!==void 0?(R.boundingSphere===null&&R.computeBoundingSphere(),yt.copy(R.boundingSphere.center)):(pt.boundingSphere===null&&pt.computeBoundingSphere(),yt.copy(pt.boundingSphere.center)),yt.applyMatrix4(R.matrixWorld).applyMatrix4(lt)),Array.isArray(_t)){let wt=pt.groups;for(let Tt=0,Ct=wt.length;Tt<Ct;Tt++){let Et=wt[Tt],Xt=_t[Et.materialIndex];Xt&&Xt.visible&&y.push(R,pt,Xt,q,yt.z,Et)}}else _t.visible&&y.push(R,pt,_t,q,yt.z,null)}}let ct=R.children;for(let pt=0,_t=ct.length;pt<_t;pt++)Ha(ct[pt],H,q,X)}function qd(R,H,q,X){let V=R.opaque,ct=R.transmissive,pt=R.transparent;m.setupLightsView(q),W===!0&&Ut.setGlobalState(M.clippingPlanes,q),X&&St.viewport(w.copy(X)),V.length>0&&zr(V,H,q),ct.length>0&&zr(ct,H,q),pt.length>0&&zr(pt,H,q),St.buffers.depth.setTest(!0),St.buffers.depth.setMask(!0),St.buffers.color.setMask(!0),St.setPolygonOffset(!1)}function Xd(R,H,q,X){if((q.isScene===!0?q.overrideMaterial:null)!==null)return;m.state.transmissionRenderTarget[X.id]===void 0&&(m.state.transmissionRenderTarget[X.id]=new Jn(1,1,{generateMipmaps:!0,type:Jt.has("EXT_color_buffer_half_float")||Jt.has("EXT_color_buffer_float")?Nr:Zn,minFilter:Ji,samples:4,stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:Qt.workingColorSpace}));let ct=m.state.transmissionRenderTarget[X.id],pt=X.viewport||w;ct.setSize(pt.z,pt.w);let _t=M.getRenderTarget();M.setRenderTarget(ct),M.getClearColor(O),F=M.getClearAlpha(),F<1&&M.setClearColor(16777215,.5),Dt?mt.render(q):M.clear();let wt=M.toneMapping;M.toneMapping=mi;let Tt=X.viewport;if(X.viewport!==void 0&&(X.viewport=void 0),m.setupLightsView(X),W===!0&&Ut.setGlobalState(M.clippingPlanes,X),zr(R,q,X),Nt.updateMultisampleRenderTarget(ct),Nt.updateRenderTargetMipmap(ct),Jt.has("WEBGL_multisampled_render_to_texture")===!1){let Ct=!1;for(let Et=0,Xt=H.length;Et<Xt;Et++){let ce=H[Et],de=ce.object,ze=ce.geometry,Yt=ce.material,bt=ce.group;if(Yt.side===dn&&de.layers.test(X.layers)){let Ce=Yt.side;Yt.side=Be,Yt.needsUpdate=!0,Yd(de,q,X,ze,Yt,bt),Yt.side=Ce,Yt.needsUpdate=!0,Ct=!0}}Ct===!0&&(Nt.updateMultisampleRenderTarget(ct),Nt.updateRenderTargetMipmap(ct))}M.setRenderTarget(_t),M.setClearColor(O,F),Tt!==void 0&&(X.viewport=Tt),M.toneMapping=wt}function zr(R,H,q){let X=H.isScene===!0?H.overrideMaterial:null;for(let V=0,ct=R.length;V<ct;V++){let pt=R[V],_t=pt.object,wt=pt.geometry,Tt=X===null?pt.material:X,Ct=pt.group;_t.layers.test(q.layers)&&Yd(_t,H,q,wt,Tt,Ct)}}function Yd(R,H,q,X,V,ct){R.onBeforeRender(M,H,q,X,V,ct),R.modelViewMatrix.multiplyMatrices(q.matrixWorldInverse,R.matrixWorld),R.normalMatrix.getNormalMatrix(R.modelViewMatrix),V.transparent===!0&&V.side===dn&&V.forceSinglePass===!1?(V.side=Be,V.needsUpdate=!0,M.renderBufferDirect(q,H,X,V,R,ct),V.side=vi,V.needsUpdate=!0,M.renderBufferDirect(q,H,X,V,R,ct),V.side=dn):M.renderBufferDirect(q,H,X,V,R,ct),R.onAfterRender(M,H,q,X,V,ct)}function Hr(R,H,q){H.isScene!==!0&&(H=gt);let X=It.get(R),V=m.state.lights,ct=m.state.shadowsArray,pt=V.state.version,_t=nt.getParameters(R,V.state,ct,H,q),wt=nt.getProgramCacheKey(_t),Tt=X.programs;X.environment=R.isMeshStandardMaterial?H.environment:null,X.fog=H.fog,X.envMap=(R.isMeshStandardMaterial?T:k).get(R.envMap||X.environment),X.envMapRotation=X.environment!==null&&R.envMap===null?H.environmentRotation:R.envMapRotation,Tt===void 0&&(R.addEventListener("dispose",At),Tt=new Map,X.programs=Tt);let Ct=Tt.get(wt);if(Ct!==void 0){if(X.currentProgram===Ct&&X.lightsStateVersion===pt)return Zd(R,_t),Ct}else _t.uniforms=nt.getUniforms(R),R.onBeforeCompile(_t,M),Ct=nt.acquireProgram(_t,wt),Tt.set(wt,Ct),X.uniforms=_t.uniforms;let Et=X.uniforms;return(!R.isShaderMaterial&&!R.isRawShaderMaterial||R.clipping===!0)&&(Et.clippingPlanes=Ut.uniform),Zd(R,_t),X.needsLights=Yp(R),X.lightsStateVersion=pt,X.needsLights&&(Et.ambientLightColor.value=V.state.ambient,Et.lightProbe.value=V.state.probe,Et.directionalLights.value=V.state.directional,Et.directionalLightShadows.value=V.state.directionalShadow,Et.spotLights.value=V.state.spot,Et.spotLightShadows.value=V.state.spotShadow,Et.rectAreaLights.value=V.state.rectArea,Et.ltc_1.value=V.state.rectAreaLTC1,Et.ltc_2.value=V.state.rectAreaLTC2,Et.pointLights.value=V.state.point,Et.pointLightShadows.value=V.state.pointShadow,Et.hemisphereLights.value=V.state.hemi,Et.directionalShadowMap.value=V.state.directionalShadowMap,Et.directionalShadowMatrix.value=V.state.directionalShadowMatrix,Et.spotShadowMap.value=V.state.spotShadowMap,Et.spotLightMatrix.value=V.state.spotLightMatrix,Et.spotLightMap.value=V.state.spotLightMap,Et.pointShadowMap.value=V.state.pointShadowMap,Et.pointShadowMatrix.value=V.state.pointShadowMatrix),X.currentProgram=Ct,X.uniformsList=null,Ct}function Kd(R){if(R.uniformsList===null){let H=R.currentProgram.getUniforms();R.uniformsList=Ws.seqWithValue(H.seq,R.uniforms)}return R.uniformsList}function Zd(R,H){let q=It.get(R);q.outputColorSpace=H.outputColorSpace,q.batching=H.batching,q.batchingColor=H.batchingColor,q.instancing=H.instancing,q.instancingColor=H.instancingColor,q.instancingMorph=H.instancingMorph,q.skinning=H.skinning,q.morphTargets=H.morphTargets,q.morphNormals=H.morphNormals,q.morphColors=H.morphColors,q.morphTargetsCount=H.morphTargetsCount,q.numClippingPlanes=H.numClippingPlanes,q.numIntersection=H.numClipIntersection,q.vertexAlphas=H.vertexAlphas,q.vertexTangents=H.vertexTangents,q.toneMapping=H.toneMapping}function qp(R,H,q,X,V){H.isScene!==!0&&(H=gt),Nt.resetTextureUnits();let ct=H.fog,pt=X.isMeshStandardMaterial?H.environment:null,_t=A===null?M.outputColorSpace:A.isXRRenderTarget===!0?A.texture.colorSpace:_i,wt=(X.isMeshStandardMaterial?T:k).get(X.envMap||pt),Tt=X.vertexColors===!0&&!!q.attributes.color&&q.attributes.color.itemSize===4,Ct=!!q.attributes.tangent&&(!!X.normalMap||X.anisotropy>0),Et=!!q.morphAttributes.position,Xt=!!q.morphAttributes.normal,ce=!!q.morphAttributes.color,de=mi;X.toneMapped&&(A===null||A.isXRRenderTarget===!0)&&(de=M.toneMapping);let ze=q.morphAttributes.position||q.morphAttributes.normal||q.morphAttributes.color,Yt=ze!==void 0?ze.length:0,bt=It.get(X),Ce=m.state.lights;if(W===!0&&(et===!0||R!==x)){let Ze=R===x&&X.id===_;Ut.setState(X,R,Ze)}let Kt=!1;X.version===bt.__version?(bt.needsLights&&bt.lightsStateVersion!==Ce.state.version||bt.outputColorSpace!==_t||V.isBatchedMesh&&bt.batching===!1||!V.isBatchedMesh&&bt.batching===!0||V.isBatchedMesh&&bt.batchingColor===!0&&V.colorTexture===null||V.isBatchedMesh&&bt.batchingColor===!1&&V.colorTexture!==null||V.isInstancedMesh&&bt.instancing===!1||!V.isInstancedMesh&&bt.instancing===!0||V.isSkinnedMesh&&bt.skinning===!1||!V.isSkinnedMesh&&bt.skinning===!0||V.isInstancedMesh&&bt.instancingColor===!0&&V.instanceColor===null||V.isInstancedMesh&&bt.instancingColor===!1&&V.instanceColor!==null||V.isInstancedMesh&&bt.instancingMorph===!0&&V.morphTexture===null||V.isInstancedMesh&&bt.instancingMorph===!1&&V.morphTexture!==null||bt.envMap!==wt||X.fog===!0&&bt.fog!==ct||bt.numClippingPlanes!==void 0&&(bt.numClippingPlanes!==Ut.numPlanes||bt.numIntersection!==Ut.numIntersection)||bt.vertexAlphas!==Tt||bt.vertexTangents!==Ct||bt.morphTargets!==Et||bt.morphNormals!==Xt||bt.morphColors!==ce||bt.toneMapping!==de||bt.morphTargetsCount!==Yt)&&(Kt=!0):(Kt=!0,bt.__version=X.version);let nn=bt.currentProgram;Kt===!0&&(nn=Hr(X,H,V));let cs=!1,He=!1,$a=!1,ve=nn.getUniforms(),Qn=bt.uniforms;if(St.useProgram(nn.program)&&(cs=!0,He=!0,$a=!0),X.id!==_&&(_=X.id,He=!0),cs||x!==R){ve.setValue(N,"projectionMatrix",R.projectionMatrix),ve.setValue(N,"viewMatrix",R.matrixWorldInverse);let Ze=ve.map.cameraPosition;Ze!==void 0&&Ze.setValue(N,rt.setFromMatrixPosition(R.matrixWorld)),ee.logarithmicDepthBuffer&&ve.setValue(N,"logDepthBufFC",2/(Math.log(R.far+1)/Math.LN2)),(X.isMeshPhongMaterial||X.isMeshToonMaterial||X.isMeshLambertMaterial||X.isMeshBasicMaterial||X.isMeshStandardMaterial||X.isShaderMaterial)&&ve.setValue(N,"isOrthographic",R.isOrthographicCamera===!0),x!==R&&(x=R,He=!0,$a=!0)}if(V.isSkinnedMesh){ve.setOptional(N,V,"bindMatrix"),ve.setOptional(N,V,"bindMatrixInverse");let Ze=V.skeleton;Ze&&(Ze.boneTexture===null&&Ze.computeBoneTexture(),ve.setValue(N,"boneTexture",Ze.boneTexture,Nt))}V.isBatchedMesh&&(ve.setOptional(N,V,"batchingTexture"),ve.setValue(N,"batchingTexture",V._matricesTexture,Nt),ve.setOptional(N,V,"batchingIdTexture"),ve.setValue(N,"batchingIdTexture",V._indirectTexture,Nt),ve.setOptional(N,V,"batchingColorTexture"),V._colorsTexture!==null&&ve.setValue(N,"batchingColorTexture",V._colorsTexture,Nt));let Va=q.morphAttributes;if((Va.position!==void 0||Va.normal!==void 0||Va.color!==void 0)&&Ht.update(V,q,nn),(He||bt.receiveShadow!==V.receiveShadow)&&(bt.receiveShadow=V.receiveShadow,ve.setValue(N,"receiveShadow",V.receiveShadow)),X.isMeshGouraudMaterial&&X.envMap!==null&&(Qn.envMap.value=wt,Qn.flipEnvMap.value=wt.isCubeTexture&&wt.isRenderTargetTexture===!1?-1:1),X.isMeshStandardMaterial&&X.envMap===null&&H.environment!==null&&(Qn.envMapIntensity.value=H.environmentIntensity),He&&(ve.setValue(N,"toneMappingExposure",M.toneMappingExposure),bt.needsLights&&Xp(Qn,$a),ct&&X.fog===!0&&Mt.refreshFogUniforms(Qn,ct),Mt.refreshMaterialUniforms(Qn,X,G,B,m.state.transmissionRenderTarget[R.id]),Ws.upload(N,Kd(bt),Qn,Nt)),X.isShaderMaterial&&X.uniformsNeedUpdate===!0&&(Ws.upload(N,Kd(bt),Qn,Nt),X.uniformsNeedUpdate=!1),X.isSpriteMaterial&&ve.setValue(N,"center",V.center),ve.setValue(N,"modelViewMatrix",V.modelViewMatrix),ve.setValue(N,"normalMatrix",V.normalMatrix),ve.setValue(N,"modelMatrix",V.matrixWorld),X.isShaderMaterial||X.isRawShaderMaterial){let Ze=X.uniformsGroups;for(let Wa=0,Kp=Ze.length;Wa<Kp;Wa++){let Jd=Ze[Wa];oe.update(Jd,nn),oe.bind(Jd,nn)}}return nn}function Xp(R,H){R.ambientLightColor.needsUpdate=H,R.lightProbe.needsUpdate=H,R.directionalLights.needsUpdate=H,R.directionalLightShadows.needsUpdate=H,R.pointLights.needsUpdate=H,R.pointLightShadows.needsUpdate=H,R.spotLights.needsUpdate=H,R.spotLightShadows.needsUpdate=H,R.rectAreaLights.needsUpdate=H,R.hemisphereLights.needsUpdate=H}function Yp(R){return R.isMeshLambertMaterial||R.isMeshToonMaterial||R.isMeshPhongMaterial||R.isMeshStandardMaterial||R.isShadowMaterial||R.isShaderMaterial&&R.lights===!0}this.getActiveCubeFace=function(){return C},this.getActiveMipmapLevel=function(){return E},this.getRenderTarget=function(){return A},this.setRenderTargetTextures=function(R,H,q){It.get(R.texture).__webglTexture=H,It.get(R.depthTexture).__webglTexture=q;let X=It.get(R);X.__hasExternalTextures=!0,X.__autoAllocateDepthBuffer=q===void 0,X.__autoAllocateDepthBuffer||Jt.has("WEBGL_multisampled_render_to_texture")===!0&&(console.warn("THREE.WebGLRenderer: Render-to-texture extension was disabled because an external texture was provided"),X.__useRenderToTexture=!1)},this.setRenderTargetFramebuffer=function(R,H){let q=It.get(R);q.__webglFramebuffer=H,q.__useDefaultFramebuffer=H===void 0},this.setRenderTarget=function(R,H=0,q=0){A=R,C=H,E=q;let X=!0,V=null,ct=!1,pt=!1;if(R){let wt=It.get(R);wt.__useDefaultFramebuffer!==void 0?(St.bindFramebuffer(N.FRAMEBUFFER,null),X=!1):wt.__webglFramebuffer===void 0?Nt.setupRenderTarget(R):wt.__hasExternalTextures&&Nt.rebindTextures(R,It.get(R.texture).__webglTexture,It.get(R.depthTexture).__webglTexture);let Tt=R.texture;(Tt.isData3DTexture||Tt.isDataArrayTexture||Tt.isCompressedArrayTexture)&&(pt=!0);let Ct=It.get(R).__webglFramebuffer;R.isWebGLCubeRenderTarget?(Array.isArray(Ct[H])?V=Ct[H][q]:V=Ct[H],ct=!0):R.samples>0&&Nt.useMultisampledRTT(R)===!1?V=It.get(R).__webglMultisampledFramebuffer:Array.isArray(Ct)?V=Ct[q]:V=Ct,w.copy(R.viewport),L.copy(R.scissor),U=R.scissorTest}else w.copy(Z).multiplyScalar(G).floor(),L.copy(j).multiplyScalar(G).floor(),U=Y;if(St.bindFramebuffer(N.FRAMEBUFFER,V)&&X&&St.drawBuffers(R,V),St.viewport(w),St.scissor(L),St.setScissorTest(U),ct){let wt=It.get(R.texture);N.framebufferTexture2D(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_CUBE_MAP_POSITIVE_X+H,wt.__webglTexture,q)}else if(pt){let wt=It.get(R.texture),Tt=H||0;N.framebufferTextureLayer(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0,wt.__webglTexture,q||0,Tt)}_=-1},this.readRenderTargetPixels=function(R,H,q,X,V,ct,pt){if(!(R&&R.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let _t=It.get(R).__webglFramebuffer;if(R.isWebGLCubeRenderTarget&&pt!==void 0&&(_t=_t[pt]),_t){St.bindFramebuffer(N.FRAMEBUFFER,_t);try{let wt=R.texture,Tt=wt.format,Ct=wt.type;if(!ee.textureFormatReadable(Tt)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!ee.textureTypeReadable(Ct)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}H>=0&&H<=R.width-X&&q>=0&&q<=R.height-V&&N.readPixels(H,q,X,V,kt.convert(Tt),kt.convert(Ct),ct)}finally{let wt=A!==null?It.get(A).__webglFramebuffer:null;St.bindFramebuffer(N.FRAMEBUFFER,wt)}}},this.readRenderTargetPixelsAsync=async function(R,H,q,X,V,ct,pt){if(!(R&&R.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let _t=It.get(R).__webglFramebuffer;if(R.isWebGLCubeRenderTarget&&pt!==void 0&&(_t=_t[pt]),_t){St.bindFramebuffer(N.FRAMEBUFFER,_t);try{let wt=R.texture,Tt=wt.format,Ct=wt.type;if(!ee.textureFormatReadable(Tt))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!ee.textureTypeReadable(Ct))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");if(H>=0&&H<=R.width-X&&q>=0&&q<=R.height-V){let Et=N.createBuffer();N.bindBuffer(N.PIXEL_PACK_BUFFER,Et),N.bufferData(N.PIXEL_PACK_BUFFER,ct.byteLength,N.STREAM_READ),N.readPixels(H,q,X,V,kt.convert(Tt),kt.convert(Ct),0),N.flush();let Xt=N.fenceSync(N.SYNC_GPU_COMMANDS_COMPLETE,0);await Vg(N,Xt,4);try{N.bindBuffer(N.PIXEL_PACK_BUFFER,Et),N.getBufferSubData(N.PIXEL_PACK_BUFFER,0,ct)}finally{N.deleteBuffer(Et),N.deleteSync(Xt)}return ct}}finally{let wt=A!==null?It.get(A).__webglFramebuffer:null;St.bindFramebuffer(N.FRAMEBUFFER,wt)}}},this.copyFramebufferToTexture=function(R,H=null,q=0){R.isTexture!==!0&&(console.warn("WebGLRenderer: copyFramebufferToTexture function signature has changed."),H=arguments[0]||null,R=arguments[1]);let X=Math.pow(2,-q),V=Math.floor(R.image.width*X),ct=Math.floor(R.image.height*X),pt=H!==null?H.x:0,_t=H!==null?H.y:0;Nt.setTexture2D(R,0),N.copyTexSubImage2D(N.TEXTURE_2D,q,0,0,pt,_t,V,ct),St.unbindTexture()},this.copyTextureToTexture=function(R,H,q=null,X=null,V=0){R.isTexture!==!0&&(console.warn("WebGLRenderer: copyTextureToTexture function signature has changed."),X=arguments[0]||null,R=arguments[1],H=arguments[2],V=arguments[3]||0,q=null);let ct,pt,_t,wt,Tt,Ct;q!==null?(ct=q.max.x-q.min.x,pt=q.max.y-q.min.y,_t=q.min.x,wt=q.min.y):(ct=R.image.width,pt=R.image.height,_t=0,wt=0),X!==null?(Tt=X.x,Ct=X.y):(Tt=0,Ct=0);let Et=kt.convert(H.format),Xt=kt.convert(H.type);Nt.setTexture2D(H,0),N.pixelStorei(N.UNPACK_FLIP_Y_WEBGL,H.flipY),N.pixelStorei(N.UNPACK_PREMULTIPLY_ALPHA_WEBGL,H.premultiplyAlpha),N.pixelStorei(N.UNPACK_ALIGNMENT,H.unpackAlignment);let ce=N.getParameter(N.UNPACK_ROW_LENGTH),de=N.getParameter(N.UNPACK_IMAGE_HEIGHT),ze=N.getParameter(N.UNPACK_SKIP_PIXELS),Yt=N.getParameter(N.UNPACK_SKIP_ROWS),bt=N.getParameter(N.UNPACK_SKIP_IMAGES),Ce=R.isCompressedTexture?R.mipmaps[V]:R.image;N.pixelStorei(N.UNPACK_ROW_LENGTH,Ce.width),N.pixelStorei(N.UNPACK_IMAGE_HEIGHT,Ce.height),N.pixelStorei(N.UNPACK_SKIP_PIXELS,_t),N.pixelStorei(N.UNPACK_SKIP_ROWS,wt),R.isDataTexture?N.texSubImage2D(N.TEXTURE_2D,V,Tt,Ct,ct,pt,Et,Xt,Ce.data):R.isCompressedTexture?N.compressedTexSubImage2D(N.TEXTURE_2D,V,Tt,Ct,Ce.width,Ce.height,Et,Ce.data):N.texSubImage2D(N.TEXTURE_2D,V,Tt,Ct,ct,pt,Et,Xt,Ce),N.pixelStorei(N.UNPACK_ROW_LENGTH,ce),N.pixelStorei(N.UNPACK_IMAGE_HEIGHT,de),N.pixelStorei(N.UNPACK_SKIP_PIXELS,ze),N.pixelStorei(N.UNPACK_SKIP_ROWS,Yt),N.pixelStorei(N.UNPACK_SKIP_IMAGES,bt),V===0&&H.generateMipmaps&&N.generateMipmap(N.TEXTURE_2D),St.unbindTexture()},this.copyTextureToTexture3D=function(R,H,q=null,X=null,V=0){R.isTexture!==!0&&(console.warn("WebGLRenderer: copyTextureToTexture3D function signature has changed."),q=arguments[0]||null,X=arguments[1]||null,R=arguments[2],H=arguments[3],V=arguments[4]||0);let ct,pt,_t,wt,Tt,Ct,Et,Xt,ce,de=R.isCompressedTexture?R.mipmaps[V]:R.image;q!==null?(ct=q.max.x-q.min.x,pt=q.max.y-q.min.y,_t=q.max.z-q.min.z,wt=q.min.x,Tt=q.min.y,Ct=q.min.z):(ct=de.width,pt=de.height,_t=de.depth,wt=0,Tt=0,Ct=0),X!==null?(Et=X.x,Xt=X.y,ce=X.z):(Et=0,Xt=0,ce=0);let ze=kt.convert(H.format),Yt=kt.convert(H.type),bt;if(H.isData3DTexture)Nt.setTexture3D(H,0),bt=N.TEXTURE_3D;else if(H.isDataArrayTexture||H.isCompressedArrayTexture)Nt.setTexture2DArray(H,0),bt=N.TEXTURE_2D_ARRAY;else{console.warn("THREE.WebGLRenderer.copyTextureToTexture3D: only supports THREE.DataTexture3D and THREE.DataTexture2DArray.");return}N.pixelStorei(N.UNPACK_FLIP_Y_WEBGL,H.flipY),N.pixelStorei(N.UNPACK_PREMULTIPLY_ALPHA_WEBGL,H.premultiplyAlpha),N.pixelStorei(N.UNPACK_ALIGNMENT,H.unpackAlignment);let Ce=N.getParameter(N.UNPACK_ROW_LENGTH),Kt=N.getParameter(N.UNPACK_IMAGE_HEIGHT),nn=N.getParameter(N.UNPACK_SKIP_PIXELS),cs=N.getParameter(N.UNPACK_SKIP_ROWS),He=N.getParameter(N.UNPACK_SKIP_IMAGES);N.pixelStorei(N.UNPACK_ROW_LENGTH,de.width),N.pixelStorei(N.UNPACK_IMAGE_HEIGHT,de.height),N.pixelStorei(N.UNPACK_SKIP_PIXELS,wt),N.pixelStorei(N.UNPACK_SKIP_ROWS,Tt),N.pixelStorei(N.UNPACK_SKIP_IMAGES,Ct),R.isDataTexture||R.isData3DTexture?N.texSubImage3D(bt,V,Et,Xt,ce,ct,pt,_t,ze,Yt,de.data):H.isCompressedArrayTexture?N.compressedTexSubImage3D(bt,V,Et,Xt,ce,ct,pt,_t,ze,de.data):N.texSubImage3D(bt,V,Et,Xt,ce,ct,pt,_t,ze,Yt,de),N.pixelStorei(N.UNPACK_ROW_LENGTH,Ce),N.pixelStorei(N.UNPACK_IMAGE_HEIGHT,Kt),N.pixelStorei(N.UNPACK_SKIP_PIXELS,nn),N.pixelStorei(N.UNPACK_SKIP_ROWS,cs),N.pixelStorei(N.UNPACK_SKIP_IMAGES,He),V===0&&H.generateMipmaps&&N.generateMipmap(bt),St.unbindTexture()},this.initRenderTarget=function(R){It.get(R).__webglFramebuffer===void 0&&Nt.setupRenderTarget(R)},this.initTexture=function(R){R.isCubeTexture?Nt.setTextureCube(R,0):R.isData3DTexture?Nt.setTexture3D(R,0):R.isDataArrayTexture||R.isCompressedArrayTexture?Nt.setTexture2DArray(R,0):Nt.setTexture2D(R,0),St.unbindTexture()},this.resetState=function(){C=0,E=0,A=null,St.reset(),zt.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Kn}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(t){this._outputColorSpace=t;let e=this.getContext();e.drawingBufferColorSpace=t===Td?"display-p3":"srgb",e.unpackColorSpace=Qt.workingColorSpace===Ra?"display-p3":"srgb"}};var Rr=class n{constructor(t,e=1,i=1e3){this.isFog=!0,this.name="",this.color=new Lt(t),this.near=e,this.far=i}clone(){return new n(this.color,this.near,this.far)}toJSON(){return{type:"Fog",name:this.name,color:this.color.getHex(),near:this.near,far:this.far}}},Lr=class extends Ee{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Cn,this.environmentIntensity=1,this.environmentRotation=new Cn,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(t,e){return super.copy(t,e),t.background!==null&&(this.background=t.background.clone()),t.environment!==null&&(this.environment=t.environment.clone()),t.fog!==null&&(this.fog=t.fog.clone()),this.backgroundBlurriness=t.backgroundBlurriness,this.backgroundIntensity=t.backgroundIntensity,this.backgroundRotation.copy(t.backgroundRotation),this.environmentIntensity=t.environmentIntensity,this.environmentRotation.copy(t.environmentRotation),t.overrideMaterial!==null&&(this.overrideMaterial=t.overrideMaterial.clone()),this.matrixAutoUpdate=t.matrixAutoUpdate,this}toJSON(t){let e=super.toJSON(t);return this.fog!==null&&(e.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(e.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(e.object.backgroundIntensity=this.backgroundIntensity),e.object.backgroundRotation=this.backgroundRotation.toArray(),this.environmentIntensity!==1&&(e.object.environmentIntensity=this.environmentIntensity),e.object.environmentRotation=this.environmentRotation.toArray(),e}},id=class{constructor(t,e){this.isInterleavedBuffer=!0,this.array=t,this.stride=e,this.count=t!==void 0?t.length/e:0,this.usage=Bc,this._updateRange={offset:0,count:-1},this.updateRanges=[],this.version=0,this.uuid=gi()}onUploadCallback(){}set needsUpdate(t){t===!0&&this.version++}get updateRange(){return Cd("THREE.InterleavedBuffer: updateRange() is deprecated and will be removed in r169. Use addUpdateRange() instead."),this._updateRange}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.array=new t.array.constructor(t.array),this.count=t.count,this.stride=t.stride,this.usage=t.usage,this}copyAt(t,e,i){t*=this.stride,i*=e.stride;for(let s=0,r=this.stride;s<r;s++)this.array[t+s]=e.array[i+s];return this}set(t,e=0){return this.array.set(t,e),this}clone(t){t.arrayBuffers===void 0&&(t.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=gi()),t.arrayBuffers[this.array.buffer._uuid]===void 0&&(t.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);let e=new this.array.constructor(t.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(e,this.stride);return i.setUsage(this.usage),i}onUpload(t){return this.onUploadCallback=t,this}toJSON(t){return t.arrayBuffers===void 0&&(t.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=gi()),t.arrayBuffers[this.array.buffer._uuid]===void 0&&(t.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}},Ne=new $,pa=class n{constructor(t,e,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=t,this.itemSize=e,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(t){this.data.needsUpdate=t}applyMatrix4(t){for(let e=0,i=this.data.count;e<i;e++)Ne.fromBufferAttribute(this,e),Ne.applyMatrix4(t),this.setXYZ(e,Ne.x,Ne.y,Ne.z);return this}applyNormalMatrix(t){for(let e=0,i=this.count;e<i;e++)Ne.fromBufferAttribute(this,e),Ne.applyNormalMatrix(t),this.setXYZ(e,Ne.x,Ne.y,Ne.z);return this}transformDirection(t){for(let e=0,i=this.count;e<i;e++)Ne.fromBufferAttribute(this,e),Ne.transformDirection(t),this.setXYZ(e,Ne.x,Ne.y,Ne.z);return this}getComponent(t,e){let i=this.array[t*this.data.stride+this.offset+e];return this.normalized&&(i=Tn(i,this.array)),i}setComponent(t,e,i){return this.normalized&&(i=ne(i,this.array)),this.data.array[t*this.data.stride+this.offset+e]=i,this}setX(t,e){return this.normalized&&(e=ne(e,this.array)),this.data.array[t*this.data.stride+this.offset]=e,this}setY(t,e){return this.normalized&&(e=ne(e,this.array)),this.data.array[t*this.data.stride+this.offset+1]=e,this}setZ(t,e){return this.normalized&&(e=ne(e,this.array)),this.data.array[t*this.data.stride+this.offset+2]=e,this}setW(t,e){return this.normalized&&(e=ne(e,this.array)),this.data.array[t*this.data.stride+this.offset+3]=e,this}getX(t){let e=this.data.array[t*this.data.stride+this.offset];return this.normalized&&(e=Tn(e,this.array)),e}getY(t){let e=this.data.array[t*this.data.stride+this.offset+1];return this.normalized&&(e=Tn(e,this.array)),e}getZ(t){let e=this.data.array[t*this.data.stride+this.offset+2];return this.normalized&&(e=Tn(e,this.array)),e}getW(t){let e=this.data.array[t*this.data.stride+this.offset+3];return this.normalized&&(e=Tn(e,this.array)),e}setXY(t,e,i){return t=t*this.data.stride+this.offset,this.normalized&&(e=ne(e,this.array),i=ne(i,this.array)),this.data.array[t+0]=e,this.data.array[t+1]=i,this}setXYZ(t,e,i,s){return t=t*this.data.stride+this.offset,this.normalized&&(e=ne(e,this.array),i=ne(i,this.array),s=ne(s,this.array)),this.data.array[t+0]=e,this.data.array[t+1]=i,this.data.array[t+2]=s,this}setXYZW(t,e,i,s,r){return t=t*this.data.stride+this.offset,this.normalized&&(e=ne(e,this.array),i=ne(i,this.array),s=ne(s,this.array),r=ne(r,this.array)),this.data.array[t+0]=e,this.data.array[t+1]=i,this.data.array[t+2]=s,this.data.array[t+3]=r,this}clone(t){if(t===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let e=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return new Xe(new this.array.constructor(e),this.itemSize,this.normalized)}else return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.clone(t)),new n(t.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(t){if(t===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let e=[];for(let i=0;i<this.count;i++){let s=i*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:e,normalized:this.normalized}}else return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.toJSON(t)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}},Pr=class extends Rn{constructor(t){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new Lt(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.alphaMap=t.alphaMap,this.rotation=t.rotation,this.sizeAttenuation=t.sizeAttenuation,this.fog=t.fog,this}},Ns,_r=new $,Us=new $,Os=new $,Fs=new Pt,wr=new Pt,Kf=new ae,No=new $,br=new $,Uo=new $,mf=new Pt,ic=new Pt,gf=new Pt,ma=class extends Ee{constructor(t=new Pr){if(super(),this.isSprite=!0,this.type="Sprite",Ns===void 0){Ns=new Ae;let e=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new id(e,5);Ns.setIndex([0,1,2,0,2,3]),Ns.setAttribute("position",new pa(i,3,0,!1)),Ns.setAttribute("uv",new pa(i,2,3,!1))}this.geometry=Ns,this.material=t,this.center=new Pt(.5,.5)}raycast(t,e){t.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),Us.setFromMatrixScale(this.matrixWorld),Kf.copy(t.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(t.camera.matrixWorldInverse,this.matrixWorld),Os.setFromMatrixPosition(this.modelViewMatrix),t.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&Us.multiplyScalar(-Os.z);let i=this.material.rotation,s,r;i!==0&&(r=Math.cos(i),s=Math.sin(i));let o=this.center;Oo(No.set(-.5,-.5,0),Os,o,Us,s,r),Oo(br.set(.5,-.5,0),Os,o,Us,s,r),Oo(Uo.set(.5,.5,0),Os,o,Us,s,r),mf.set(0,0),ic.set(1,0),gf.set(1,1);let a=t.ray.intersectTriangle(No,br,Uo,!1,_r);if(a===null&&(Oo(br.set(-.5,.5,0),Os,o,Us,s,r),ic.set(0,1),a=t.ray.intersectTriangle(No,Uo,br,!1,_r),a===null))return;let l=t.ray.origin.distanceTo(_r);l<t.near||l>t.far||e.push({distance:l,point:_r.clone(),uv:ji.getInterpolation(_r,No,br,Uo,mf,ic,gf,new Pt),face:null,object:this})}copy(t,e){return super.copy(t,e),t.center!==void 0&&this.center.copy(t.center),this.material=t.material,this}};function Oo(n,t,e,i,s,r){Fs.subVectors(n,e).addScalar(.5).multiply(i),s!==void 0?(wr.x=r*Fs.x-s*Fs.y,wr.y=s*Fs.x+r*Fs.y):wr.copy(Fs),n.copy(t),n.x+=wr.x,n.y+=wr.y,n.applyMatrix4(Kf)}var ga=class extends Rn{constructor(t){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new Lt(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.linewidth=t.linewidth,this.linecap=t.linecap,this.linejoin=t.linejoin,this.fog=t.fog,this}},va=new $,ya=new $,vf=new ae,Sr=new Tr,Fo=new es,sc=new $,yf=new $,sd=class extends Ee{constructor(t=new Ae,e=new ga){super(),this.isLine=!0,this.type="Line",this.geometry=t,this.material=e,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}computeLineDistances(){let t=this.geometry;if(t.index===null){let e=t.attributes.position,i=[0];for(let s=1,r=e.count;s<r;s++)va.fromBufferAttribute(e,s-1),ya.fromBufferAttribute(e,s),i[s]=i[s-1],i[s]+=va.distanceTo(ya);t.setAttribute("lineDistance",new Zt(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(t,e){let i=this.geometry,s=this.matrixWorld,r=t.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),Fo.copy(i.boundingSphere),Fo.applyMatrix4(s),Fo.radius+=r,t.ray.intersectsSphere(Fo)===!1)return;vf.copy(s).invert(),Sr.copy(t.ray).applyMatrix4(vf);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=this.isLineSegments?2:1,d=i.index,h=i.attributes.position;if(d!==null){let p=Math.max(0,o.start),f=Math.min(d.count,o.start+o.count);for(let y=p,m=f-1;y<m;y+=c){let v=d.getX(y),b=d.getX(y+1),M=Bo(this,t,Sr,l,v,b);M&&e.push(M)}if(this.isLineLoop){let y=d.getX(f-1),m=d.getX(p),v=Bo(this,t,Sr,l,y,m);v&&e.push(v)}}else{let p=Math.max(0,o.start),f=Math.min(h.count,o.start+o.count);for(let y=p,m=f-1;y<m;y+=c){let v=Bo(this,t,Sr,l,y,y+1);v&&e.push(v)}if(this.isLineLoop){let y=Bo(this,t,Sr,l,f-1,p);y&&e.push(y)}}}updateMorphTargets(){let e=this.geometry.morphAttributes,i=Object.keys(e);if(i.length>0){let s=e[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function Bo(n,t,e,i,s,r){let o=n.geometry.attributes.position;if(va.fromBufferAttribute(o,s),ya.fromBufferAttribute(o,r),e.distanceSqToSegment(va,ya,sc,yf)>i)return;sc.applyMatrix4(n.matrixWorld);let l=t.ray.origin.distanceTo(sc);if(!(l<t.near||l>t.far))return{distance:l,point:yf.clone().applyMatrix4(n.matrixWorld),index:s,face:null,faceIndex:null,object:n}}var xf=new $,_f=new $,rd=class extends sd{constructor(t,e){super(t,e),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let t=this.geometry;if(t.index===null){let e=t.attributes.position,i=[];for(let s=0,r=e.count;s<r;s+=2)xf.fromBufferAttribute(e,s),_f.fromBufferAttribute(e,s+1),i[s]=s===0?0:i[s-1],i[s+1]=i[s]+xf.distanceTo(_f);t.setAttribute("lineDistance",new Zt(i,1))}else console.warn("THREE.LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}};var Ir=class extends Rn{constructor(t){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new Lt(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.alphaMap=t.alphaMap,this.size=t.size,this.sizeAttenuation=t.sizeAttenuation,this.fog=t.fog,this}},wf=new ae,od=new Tr,zo=new es,Ho=new $,xa=class extends Ee{constructor(t=new Ae,e=new Ir){super(),this.isPoints=!0,this.type="Points",this.geometry=t,this.material=e,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}raycast(t,e){let i=this.geometry,s=this.matrixWorld,r=t.params.Points.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),zo.copy(i.boundingSphere),zo.applyMatrix4(s),zo.radius+=r,t.ray.intersectsSphere(zo)===!1)return;wf.copy(s).invert(),od.copy(t.ray).applyMatrix4(wf);let a=r/((this.scale.x+this.scale.y+this.scale.z)/3),l=a*a,c=i.index,u=i.attributes.position;if(c!==null){let h=Math.max(0,o.start),p=Math.min(c.count,o.start+o.count);for(let f=h,y=p;f<y;f++){let m=c.getX(f);Ho.fromBufferAttribute(u,m),bf(Ho,m,l,s,t,e,this)}}else{let h=Math.max(0,o.start),p=Math.min(u.count,o.start+o.count);for(let f=h,y=p;f<y;f++)Ho.fromBufferAttribute(u,f),bf(Ho,f,l,s,t,e,this)}}updateMorphTargets(){let e=this.geometry.morphAttributes,i=Object.keys(e);if(i.length>0){let s=e[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let a=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=r}}}}};function bf(n,t,e,i,s,r,o){let a=od.distanceSqToPoint(n);if(a<e){let l=new $;od.closestPointToPoint(n,l),l.applyMatrix4(i);let c=s.ray.origin.distanceTo(l);if(c<s.near||c>s.far)return;r.push({distance:c,distanceToRay:Math.sqrt(a),point:l,index:t,face:null,object:o})}}var _a=class extends Ye{constructor(t,e,i,s,r,o,a,l,c){super(t,e,i,s,r,o,a,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}};var wa=class n extends Ae{constructor(t=1,e=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:t,segments:e,thetaStart:i,thetaLength:s},e=Math.max(3,e);let r=[],o=[],a=[],l=[],c=new $,d=new Pt;o.push(0,0,0),a.push(0,0,1),l.push(.5,.5);for(let u=0,h=3;u<=e;u++,h+=3){let p=i+u/e*s;c.x=t*Math.cos(p),c.y=t*Math.sin(p),o.push(c.x,c.y,c.z),a.push(0,0,1),d.x=(o[h]/t+1)/2,d.y=(o[h+1]/t+1)/2,l.push(d.x,d.y)}for(let u=1;u<=e;u++)r.push(u,u+1,0);this.setIndex(r),this.setAttribute("position",new Zt(o,3)),this.setAttribute("normal",new Zt(a,3)),this.setAttribute("uv",new Zt(l,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.radius,t.segments,t.thetaStart,t.thetaLength)}},kr=class n extends Ae{constructor(t=1,e=1,i=1,s=32,r=1,o=!1,a=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:t,radiusBottom:e,height:i,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:a,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let d=[],u=[],h=[],p=[],f=0,y=[],m=i/2,v=0;b(),o===!1&&(t>0&&M(!0),e>0&&M(!1)),this.setIndex(d),this.setAttribute("position",new Zt(u,3)),this.setAttribute("normal",new Zt(h,3)),this.setAttribute("uv",new Zt(p,2));function b(){let S=new $,C=new $,E=0,A=(e-t)/i;for(let _=0;_<=r;_++){let x=[],w=_/r,L=w*(e-t)+t;for(let U=0;U<=s;U++){let O=U/s,F=O*l+a,P=Math.sin(F),B=Math.cos(F);C.x=L*P,C.y=-w*i+m,C.z=L*B,u.push(C.x,C.y,C.z),S.set(P,A,B).normalize(),h.push(S.x,S.y,S.z),p.push(O,1-w),x.push(f++)}y.push(x)}for(let _=0;_<s;_++)for(let x=0;x<r;x++){let w=y[x][_],L=y[x+1][_],U=y[x+1][_+1],O=y[x][_+1];d.push(w,L,O),d.push(L,U,O),E+=6}c.addGroup(v,E,0),v+=E}function M(S){let C=f,E=new Pt,A=new $,_=0,x=S===!0?t:e,w=S===!0?1:-1;for(let U=1;U<=s;U++)u.push(0,m*w,0),h.push(0,w,0),p.push(.5,.5),f++;let L=f;for(let U=0;U<=s;U++){let F=U/s*l+a,P=Math.cos(F),B=Math.sin(F);A.x=x*B,A.y=m*w,A.z=x*P,u.push(A.x,A.y,A.z),h.push(0,w,0),E.x=P*.5+.5,E.y=B*.5*w+.5,p.push(E.x,E.y),f++}for(let U=0;U<s;U++){let O=C+U,F=L+U;S===!0?d.push(F,F+1,O):d.push(F+1,F,O),_+=3}c.addGroup(v,_,S===!0?1:2),v+=_}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.radiusTop,t.radiusBottom,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}};var ad=class n extends Ae{constructor(t=[],e=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:t,indices:e,radius:i,detail:s};let r=[],o=[];a(s),c(i),d(),this.setAttribute("position",new Zt(r,3)),this.setAttribute("normal",new Zt(r.slice(),3)),this.setAttribute("uv",new Zt(o,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(b){let M=new $,S=new $,C=new $;for(let E=0;E<e.length;E+=3)p(e[E+0],M),p(e[E+1],S),p(e[E+2],C),l(M,S,C,b)}function l(b,M,S,C){let E=C+1,A=[];for(let _=0;_<=E;_++){A[_]=[];let x=b.clone().lerp(S,_/E),w=M.clone().lerp(S,_/E),L=E-_;for(let U=0;U<=L;U++)U===0&&_===E?A[_][U]=x:A[_][U]=x.clone().lerp(w,U/L)}for(let _=0;_<E;_++)for(let x=0;x<2*(E-_)-1;x++){let w=Math.floor(x/2);x%2===0?(h(A[_][w+1]),h(A[_+1][w]),h(A[_][w])):(h(A[_][w+1]),h(A[_+1][w+1]),h(A[_+1][w]))}}function c(b){let M=new $;for(let S=0;S<r.length;S+=3)M.x=r[S+0],M.y=r[S+1],M.z=r[S+2],M.normalize().multiplyScalar(b),r[S+0]=M.x,r[S+1]=M.y,r[S+2]=M.z}function d(){let b=new $;for(let M=0;M<r.length;M+=3){b.x=r[M+0],b.y=r[M+1],b.z=r[M+2];let S=m(b)/2/Math.PI+.5,C=v(b)/Math.PI+.5;o.push(S,1-C)}f(),u()}function u(){for(let b=0;b<o.length;b+=6){let M=o[b+0],S=o[b+2],C=o[b+4],E=Math.max(M,S,C),A=Math.min(M,S,C);E>.9&&A<.1&&(M<.2&&(o[b+0]+=1),S<.2&&(o[b+2]+=1),C<.2&&(o[b+4]+=1))}}function h(b){r.push(b.x,b.y,b.z)}function p(b,M){let S=b*3;M.x=t[S+0],M.y=t[S+1],M.z=t[S+2]}function f(){let b=new $,M=new $,S=new $,C=new $,E=new Pt,A=new Pt,_=new Pt;for(let x=0,w=0;x<r.length;x+=9,w+=6){b.set(r[x+0],r[x+1],r[x+2]),M.set(r[x+3],r[x+4],r[x+5]),S.set(r[x+6],r[x+7],r[x+8]),E.set(o[w+0],o[w+1]),A.set(o[w+2],o[w+3]),_.set(o[w+4],o[w+5]),C.copy(b).add(M).add(S).divideScalar(3);let L=m(C);y(E,w+0,b,L),y(A,w+2,M,L),y(_,w+4,S,L)}}function y(b,M,S,C){C<0&&b.x===1&&(o[M]=b.x-1),S.x===0&&S.z===0&&(o[M]=C/2/Math.PI+.5)}function m(b){return Math.atan2(b.z,-b.x)}function v(b){return Math.atan2(-b.y,Math.sqrt(b.x*b.x+b.z*b.z))}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.vertices,t.indices,t.radius,t.details)}};var Dr=class n extends ad{constructor(t=1,e=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,t,e),this.type="OctahedronGeometry",this.parameters={radius:t,detail:e}}static fromJSON(t){return new n(t.radius,t.detail)}};var Pn=class n extends Ae{constructor(t=1,e=32,i=16,s=0,r=Math.PI*2,o=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:t,widthSegments:e,heightSegments:i,phiStart:s,phiLength:r,thetaStart:o,thetaLength:a},e=Math.max(3,Math.floor(e)),i=Math.max(2,Math.floor(i));let l=Math.min(o+a,Math.PI),c=0,d=[],u=new $,h=new $,p=[],f=[],y=[],m=[];for(let v=0;v<=i;v++){let b=[],M=v/i,S=0;v===0&&o===0?S=.5/e:v===i&&l===Math.PI&&(S=-.5/e);for(let C=0;C<=e;C++){let E=C/e;u.x=-t*Math.cos(s+E*r)*Math.sin(o+M*a),u.y=t*Math.cos(o+M*a),u.z=t*Math.sin(s+E*r)*Math.sin(o+M*a),f.push(u.x,u.y,u.z),h.copy(u).normalize(),y.push(h.x,h.y,h.z),m.push(E+S,1-M),b.push(c++)}d.push(b)}for(let v=0;v<i;v++)for(let b=0;b<e;b++){let M=d[v][b+1],S=d[v][b],C=d[v+1][b],E=d[v+1][b+1];(v!==0||o>0)&&p.push(M,S,E),(v!==i-1||l<Math.PI)&&p.push(S,C,E)}this.setIndex(p),this.setAttribute("position",new Zt(f,3)),this.setAttribute("normal",new Zt(y,3)),this.setAttribute("uv",new Zt(m,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.radius,t.widthSegments,t.heightSegments,t.phiStart,t.phiLength,t.thetaStart,t.thetaLength)}};var is=class n extends Ae{constructor(t=1,e=.4,i=12,s=48,r=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:t,tube:e,radialSegments:i,tubularSegments:s,arc:r},i=Math.floor(i),s=Math.floor(s);let o=[],a=[],l=[],c=[],d=new $,u=new $,h=new $;for(let p=0;p<=i;p++)for(let f=0;f<=s;f++){let y=f/s*r,m=p/i*Math.PI*2;u.x=(t+e*Math.cos(m))*Math.cos(y),u.y=(t+e*Math.cos(m))*Math.sin(y),u.z=e*Math.sin(m),a.push(u.x,u.y,u.z),d.x=t*Math.cos(y),d.y=t*Math.sin(y),h.subVectors(u,d).normalize(),l.push(h.x,h.y,h.z),c.push(f/s),c.push(p/i)}for(let p=1;p<=i;p++)for(let f=1;f<=s;f++){let y=(s+1)*p+f-1,m=(s+1)*(p-1)+f-1,v=(s+1)*(p-1)+f,b=(s+1)*p+f;o.push(y,m,b),o.push(m,v,b)}this.setIndex(o),this.setAttribute("position",new Zt(a,3)),this.setAttribute("normal",new Zt(l,3)),this.setAttribute("uv",new Zt(c,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new n(t.radius,t.tube,t.radialSegments,t.tubularSegments,t.arc)}};var _e=class extends Rn{constructor(t){super(),this.isMeshStandardMaterial=!0,this.defines={STANDARD:""},this.type="MeshStandardMaterial",this.color=new Lt(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new Lt(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Bf,this.normalScale=new Pt(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Cn,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.defines={STANDARD:""},this.color.copy(t.color),this.roughness=t.roughness,this.metalness=t.metalness,this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.emissive.copy(t.emissive),this.emissiveMap=t.emissiveMap,this.emissiveIntensity=t.emissiveIntensity,this.bumpMap=t.bumpMap,this.bumpScale=t.bumpScale,this.normalMap=t.normalMap,this.normalMapType=t.normalMapType,this.normalScale.copy(t.normalScale),this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.roughnessMap=t.roughnessMap,this.metalnessMap=t.metalnessMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.envMapIntensity=t.envMapIntensity,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.flatShading=t.flatShading,this.fog=t.fog,this}};function $o(n,t,e){return!n||!e&&n.constructor===t?n:typeof t.BYTES_PER_ELEMENT=="number"?new t(n):Array.prototype.slice.call(n)}function U_(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}var Zs=class{constructor(t,e,i,s){this.parameterPositions=t,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new e.constructor(i),this.sampleValues=e,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(t){let e=this.parameterPositions,i=this._cachedIndex,s=e[i],r=e[i-1];n:{t:{let o;e:{i:if(!(t<s)){for(let a=i+2;;){if(s===void 0){if(t<r)break i;return i=e.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===a)break;if(r=s,s=e[++i],t<s)break t}o=e.length;break e}if(!(t>=r)){let a=e[1];t<a&&(i=2,r=a);for(let l=i-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===l)break;if(s=r,r=e[--i-1],t>=r)break t}o=i,i=0;break e}break n}for(;i<o;){let a=i+o>>>1;t<e[a]?o=a:i=a+1}if(s=e[i],r=e[i-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return i=e.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,r,s)}return this.interpolate_(i,r,t,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(t){let e=this.resultBuffer,i=this.sampleValues,s=this.valueSize,r=t*s;for(let o=0;o!==s;++o)e[o]=i[r+o];return e}interpolate_(){throw new Error("call to abstract method")}intervalChanged_(){}},ld=class extends Zs{constructor(t,e,i,s){super(t,e,i,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:wh,endingEnd:wh}}intervalChanged_(t,e,i){let s=this.parameterPositions,r=t-2,o=t+1,a=s[r],l=s[o];if(a===void 0)switch(this.getSettings_().endingStart){case bh:r=t,a=2*e-i;break;case Sh:r=s.length-2,a=e+s[r]-s[r+1];break;default:r=t,a=i}if(l===void 0)switch(this.getSettings_().endingEnd){case bh:o=t,l=2*i-e;break;case Sh:o=1,l=i+s[1]-s[0];break;default:o=t-1,l=e}let c=(i-e)*.5,d=this.valueSize;this._weightPrev=c/(e-a),this._weightNext=c/(l-i),this._offsetPrev=r*d,this._offsetNext=o*d}interpolate_(t,e,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=t*a,c=l-a,d=this._offsetPrev,u=this._offsetNext,h=this._weightPrev,p=this._weightNext,f=(i-e)/(s-e),y=f*f,m=y*f,v=-h*m+2*h*y-h*f,b=(1+h)*m+(-1.5-2*h)*y+(-.5+h)*f+1,M=(-1-p)*m+(1.5+p)*y+.5*f,S=p*m-p*y;for(let C=0;C!==a;++C)r[C]=v*o[d+C]+b*o[c+C]+M*o[l+C]+S*o[u+C];return r}},cd=class extends Zs{constructor(t,e,i,s){super(t,e,i,s)}interpolate_(t,e,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=t*a,c=l-a,d=(i-e)/(s-e),u=1-d;for(let h=0;h!==a;++h)r[h]=o[c+h]*u+o[l+h]*d;return r}},dd=class extends Zs{constructor(t,e,i,s){super(t,e,i,s)}interpolate_(t){return this.copySampleValue_(t-1)}},fn=class{constructor(t,e,i,s){if(t===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(e===void 0||e.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+t);this.name=t,this.times=$o(e,this.TimeBufferType),this.values=$o(i,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(t){let e=t.constructor,i;if(e.toJSON!==this.toJSON)i=e.toJSON(t);else{i={name:t.name,times:$o(t.times,Array),values:$o(t.values,Array)};let s=t.getInterpolation();s!==t.DefaultInterpolation&&(i.interpolation=s)}return i.type=t.ValueTypeName,i}InterpolantFactoryMethodDiscrete(t){return new dd(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodLinear(t){return new cd(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodSmooth(t){return new ld(this.times,this.values,this.getValueSize(),t)}setInterpolation(t){let e;switch(t){case Ko:e=this.InterpolantFactoryMethodDiscrete;break;case Fc:e=this.InterpolantFactoryMethodLinear;break;case Ll:e=this.InterpolantFactoryMethodSmooth;break}if(e===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(t!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return console.warn("THREE.KeyframeTrack:",i),this}return this.createInterpolant=e,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return Ko;case this.InterpolantFactoryMethodLinear:return Fc;case this.InterpolantFactoryMethodSmooth:return Ll}}getValueSize(){return this.values.length/this.times.length}shift(t){if(t!==0){let e=this.times;for(let i=0,s=e.length;i!==s;++i)e[i]+=t}return this}scale(t){if(t!==1){let e=this.times;for(let i=0,s=e.length;i!==s;++i)e[i]*=t}return this}trim(t,e){let i=this.times,s=i.length,r=0,o=s-1;for(;r!==s&&i[r]<t;)++r;for(;o!==-1&&i[o]>e;)--o;if(++o,r!==0||o!==s){r>=o&&(o=Math.max(o,1),r=o-1);let a=this.getValueSize();this.times=i.slice(r,o),this.values=this.values.slice(r*a,o*a)}return this}validate(){let t=!0,e=this.getValueSize();e-Math.floor(e)!==0&&(console.error("THREE.KeyframeTrack: Invalid value size in track.",this),t=!1);let i=this.times,s=this.values,r=i.length;r===0&&(console.error("THREE.KeyframeTrack: Track is empty.",this),t=!1);let o=null;for(let a=0;a!==r;a++){let l=i[a];if(typeof l=="number"&&isNaN(l)){console.error("THREE.KeyframeTrack: Time is not a valid number.",this,a,l),t=!1;break}if(o!==null&&o>l){console.error("THREE.KeyframeTrack: Out of order keys.",this,a,l,o),t=!1;break}o=l}if(s!==void 0&&U_(s))for(let a=0,l=s.length;a!==l;++a){let c=s[a];if(isNaN(c)){console.error("THREE.KeyframeTrack: Value is not a valid number.",this,a,c),t=!1;break}}return t}optimize(){let t=this.times.slice(),e=this.values.slice(),i=this.getValueSize(),s=this.getInterpolation()===Ll,r=t.length-1,o=1;for(let a=1;a<r;++a){let l=!1,c=t[a],d=t[a+1];if(c!==d&&(a!==1||c!==t[0]))if(s)l=!0;else{let u=a*i,h=u-i,p=u+i;for(let f=0;f!==i;++f){let y=e[u+f];if(y!==e[h+f]||y!==e[p+f]){l=!0;break}}}if(l){if(a!==o){t[o]=t[a];let u=a*i,h=o*i;for(let p=0;p!==i;++p)e[h+p]=e[u+p]}++o}}if(r>0){t[o]=t[r];for(let a=r*i,l=o*i,c=0;c!==i;++c)e[l+c]=e[a+c];++o}return o!==t.length?(this.times=t.slice(0,o),this.values=e.slice(0,o*i)):(this.times=t,this.values=e),this}clone(){let t=this.times.slice(),e=this.values.slice(),i=this.constructor,s=new i(this.name,t,e);return s.createInterpolant=this.createInterpolant,s}};fn.prototype.TimeBufferType=Float32Array;fn.prototype.ValueBufferType=Float32Array;fn.prototype.DefaultInterpolation=Fc;var ss=class extends fn{constructor(t,e,i){super(t,e,i)}};ss.prototype.ValueTypeName="bool";ss.prototype.ValueBufferType=Array;ss.prototype.DefaultInterpolation=Ko;ss.prototype.InterpolantFactoryMethodLinear=void 0;ss.prototype.InterpolantFactoryMethodSmooth=void 0;var ud=class extends fn{};ud.prototype.ValueTypeName="color";var hd=class extends fn{};hd.prototype.ValueTypeName="number";var fd=class extends Zs{constructor(t,e,i,s){super(t,e,i,s)}interpolate_(t,e,i,s){let r=this.resultBuffer,o=this.sampleValues,a=this.valueSize,l=(i-e)/(s-e),c=t*a;for(let d=c+a;c!==d;c+=4)xi.slerpFlat(r,0,o,c-a,o,c,l);return r}},ba=class extends fn{InterpolantFactoryMethodLinear(t){return new fd(this.times,this.values,this.getValueSize(),t)}};ba.prototype.ValueTypeName="quaternion";ba.prototype.InterpolantFactoryMethodSmooth=void 0;var rs=class extends fn{constructor(t,e,i){super(t,e,i)}};rs.prototype.ValueTypeName="string";rs.prototype.ValueBufferType=Array;rs.prototype.DefaultInterpolation=Ko;rs.prototype.InterpolantFactoryMethodLinear=void 0;rs.prototype.InterpolantFactoryMethodSmooth=void 0;var pd=class extends fn{};pd.prototype.ValueTypeName="vector";var md=class{constructor(t,e,i){let s=this,r=!1,o=0,a=0,l,c=[];this.onStart=void 0,this.onLoad=t,this.onProgress=e,this.onError=i,this.itemStart=function(d){a++,r===!1&&s.onStart!==void 0&&s.onStart(d,o,a),r=!0},this.itemEnd=function(d){o++,s.onProgress!==void 0&&s.onProgress(d,o,a),o===a&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(d){s.onError!==void 0&&s.onError(d)},this.resolveURL=function(d){return l?l(d):d},this.setURLModifier=function(d){return l=d,this},this.addHandler=function(d,u){return c.push(d,u),this},this.removeHandler=function(d){let u=c.indexOf(d);return u!==-1&&c.splice(u,2),this},this.getHandler=function(d){for(let u=0,h=c.length;u<h;u+=2){let p=c[u],f=c[u+1];if(p.global&&(p.lastIndex=0),p.test(d))return f}return null}}},O_=new md,gd=class{constructor(t){this.manager=t!==void 0?t:O_,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={}}load(){}loadAsync(t,e){let i=this;return new Promise(function(s,r){i.load(t,s,e,r)})}parse(){}setCrossOrigin(t){return this.crossOrigin=t,this}setWithCredentials(t){return this.withCredentials=t,this}setPath(t){return this.path=t,this}setResourcePath(t){return this.resourcePath=t,this}setRequestHeader(t){return this.requestHeader=t,this}};gd.DEFAULT_MATERIAL_NAME="__DEFAULT";var Sa=class extends Ee{constructor(t,e=1){super(),this.isLight=!0,this.type="Light",this.color=new Lt(t),this.intensity=e}dispose(){}copy(t,e){return super.copy(t,e),this.color.copy(t.color),this.intensity=t.intensity,this}toJSON(t){let e=super.toJSON(t);return e.object.color=this.color.getHex(),e.object.intensity=this.intensity,this.groundColor!==void 0&&(e.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(e.object.distance=this.distance),this.angle!==void 0&&(e.object.angle=this.angle),this.decay!==void 0&&(e.object.decay=this.decay),this.penumbra!==void 0&&(e.object.penumbra=this.penumbra),this.shadow!==void 0&&(e.object.shadow=this.shadow.toJSON()),this.target!==void 0&&(e.object.target=this.target.uuid),e}},Ma=class extends Sa{constructor(t,e,i){super(t,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Ee.DEFAULT_UP),this.updateMatrix(),this.groundColor=new Lt(e)}copy(t,e){return super.copy(t,e),this.groundColor.copy(t.groundColor),this}},rc=new ae,Sf=new $,Mf=new $,vd=class{constructor(t){this.camera=t,this.intensity=1,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new Pt(512,512),this.map=null,this.mapPass=null,this.matrix=new ae,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Cr,this._frameExtents=new Pt(1,1),this._viewportCount=1,this._viewports=[new we(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(t){let e=this.camera,i=this.matrix;Sf.setFromMatrixPosition(t.matrixWorld),e.position.copy(Sf),Mf.setFromMatrixPosition(t.target.matrixWorld),e.lookAt(Mf),e.updateMatrixWorld(),rc.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),this._frustum.setFromProjectionMatrix(rc),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(rc)}getViewport(t){return this._viewports[t]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(t){return this.camera=t.camera.clone(),this.intensity=t.intensity,this.bias=t.bias,this.radius=t.radius,this.mapSize.copy(t.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){let t={};return this.intensity!==1&&(t.intensity=this.intensity),this.bias!==0&&(t.bias=this.bias),this.normalBias!==0&&(t.normalBias=this.normalBias),this.radius!==1&&(t.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(t.mapSize=this.mapSize.toArray()),t.camera=this.camera.toJSON(!1).object,delete t.camera.matrix,t}};var yd=class extends vd{constructor(){super(new da(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Ea=class extends Sa{constructor(t,e){super(t,e),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Ee.DEFAULT_UP),this.updateMatrix(),this.target=new Ee,this.shadow=new yd}dispose(){this.shadow.dispose()}copy(t){return super.copy(t),this.target=t.target.clone(),this.shadow=t.shadow.clone(),this}};var Aa=class{constructor(t=!0){this.autoStart=t,this.startTime=0,this.oldTime=0,this.elapsedTime=0,this.running=!1}start(){this.startTime=Ef(),this.oldTime=this.startTime,this.elapsedTime=0,this.running=!0}stop(){this.getElapsedTime(),this.running=!1,this.autoStart=!1}getElapsedTime(){return this.getDelta(),this.elapsedTime}getDelta(){let t=0;if(this.autoStart&&!this.running)return this.start(),0;if(this.running){let e=Ef();t=(e-this.oldTime)/1e3,this.oldTime=e,this.elapsedTime+=t}return t}};function Ef(){return(typeof performance>"u"?Date:performance).now()}var Ld="\\[\\]\\.:\\/",F_=new RegExp("["+Ld+"]","g"),Pd="[^"+Ld+"]",B_="[^"+Ld.replace("\\.","")+"]",z_=/((?:WC+[\/:])*)/.source.replace("WC",Pd),H_=/(WCOD+)?/.source.replace("WCOD",B_),$_=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",Pd),V_=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",Pd),W_=new RegExp("^"+z_+H_+$_+V_+"$"),G_=["material","materials","bones","map"],xd=class{constructor(t,e,i){let s=i||se.parseTrackName(e);this._targetGroup=t,this._bindings=t.subscribe_(e,s)}getValue(t,e){this.bind();let i=this._targetGroup.nCachedObjects_,s=this._bindings[i];s!==void 0&&s.getValue(t,e)}setValue(t,e){let i=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=i.length;s!==r;++s)i[s].setValue(t,e)}bind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,i=t.length;e!==i;++e)t[e].bind()}unbind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,i=t.length;e!==i;++e)t[e].unbind()}},se=class n{constructor(t,e,i){this.path=e,this.parsedPath=i||n.parseTrackName(e),this.node=n.findNode(t,this.parsedPath.nodeName),this.rootNode=t,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(t,e,i){return t&&t.isAnimationObjectGroup?new n.Composite(t,e,i):new n(t,e,i)}static sanitizeNodeName(t){return t.replace(/\s/g,"_").replace(F_,"")}static parseTrackName(t){let e=W_.exec(t);if(e===null)throw new Error("PropertyBinding: Cannot parse trackName: "+t);let i={nodeName:e[2],objectName:e[3],objectIndex:e[4],propertyName:e[5],propertyIndex:e[6]},s=i.nodeName&&i.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=i.nodeName.substring(s+1);G_.indexOf(r)!==-1&&(i.nodeName=i.nodeName.substring(0,s),i.objectName=r)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("PropertyBinding: can not parse propertyName from trackName: "+t);return i}static findNode(t,e){if(e===void 0||e===""||e==="."||e===-1||e===t.name||e===t.uuid)return t;if(t.skeleton){let i=t.skeleton.getBoneByName(e);if(i!==void 0)return i}if(t.children){let i=function(r){for(let o=0;o<r.length;o++){let a=r[o];if(a.name===e||a.uuid===e)return a;let l=i(a.children);if(l)return l}return null},s=i(t.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(t,e){t[e]=this.targetObject[this.propertyName]}_getValue_array(t,e){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)t[e++]=i[s]}_getValue_arrayElement(t,e){t[e]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(t,e){this.resolvedProperty.toArray(t,e)}_setValue_direct(t,e){this.targetObject[this.propertyName]=t[e]}_setValue_direct_setNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(t,e){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=t[e++]}_setValue_array_setNeedsUpdate(t,e){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=t[e++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(t,e){let i=this.resolvedProperty;for(let s=0,r=i.length;s!==r;++s)i[s]=t[e++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(t,e){this.resolvedProperty[this.propertyIndex]=t[e]}_setValue_arrayElement_setNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(t,e){this.resolvedProperty.fromArray(t,e)}_setValue_fromArray_setNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(t,e){this.bind(),this.getValue(t,e)}_setValue_unbound(t,e){this.bind(),this.setValue(t,e)}bind(){let t=this.node,e=this.parsedPath,i=e.objectName,s=e.propertyName,r=e.propertyIndex;if(t||(t=n.findNode(this.rootNode,e.nodeName),this.node=t),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!t){console.warn("THREE.PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=e.objectIndex;switch(i){case"materials":if(!t.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.materials){console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}t=t.material.materials;break;case"bones":if(!t.skeleton){console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}t=t.skeleton.bones;for(let d=0;d<t.length;d++)if(t[d].name===c){c=d;break}break;case"map":if("map"in t){t=t.map;break}if(!t.material){console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.map){console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}t=t.material.map;break;default:if(t[i]===void 0){console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.",this);return}t=t[i]}if(c!==void 0){if(t[c]===void 0){console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,t);return}t=t[c]}}let o=t[s];if(o===void 0){let c=e.nodeName;console.error("THREE.PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",t);return}let a=this.Versioning.None;this.targetObject=t,t.needsUpdate!==void 0?a=this.Versioning.NeedsUpdate:t.matrixWorldNeedsUpdate!==void 0&&(a=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!t.geometry){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!t.geometry.morphAttributes){console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}t.morphTargetDictionary[r]!==void 0&&(r=t.morphTargetDictionary[r])}l=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else o.fromArray!==void 0&&o.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(l=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][a]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};se.Composite=xd;se.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};se.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};se.prototype.GetterByBindingType=[se.prototype._getValue_direct,se.prototype._getValue_array,se.prototype._getValue_arrayElement,se.prototype._getValue_toArray];se.prototype.SetterByBindingTypeAndVersioning=[[se.prototype._setValue_direct,se.prototype._setValue_direct_setNeedsUpdate,se.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[se.prototype._setValue_array,se.prototype._setValue_array_setNeedsUpdate,se.prototype._setValue_array_setMatrixWorldNeedsUpdate],[se.prototype._setValue_arrayElement,se.prototype._setValue_arrayElement_setNeedsUpdate,se.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[se.prototype._setValue_fromArray,se.prototype._setValue_fromArray_setNeedsUpdate,se.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var aS=new Float32Array(1);var Ta=class extends rd{constructor(t=10,e=10,i=4473924,s=8947848){i=new Lt(i),s=new Lt(s);let r=e/2,o=t/e,a=t/2,l=[],c=[];for(let h=0,p=0,f=-a;h<=e;h++,f+=o){l.push(-a,0,f,a,0,f),l.push(f,0,-a,f,0,a);let y=h===r?i:s;y.toArray(c,p),p+=3,y.toArray(c,p),p+=3,y.toArray(c,p),p+=3,y.toArray(c,p),p+=3}let d=new Ae;d.setAttribute("position",new Zt(l,3)),d.setAttribute("color",new Zt(c,3));let u=new ga({vertexColors:!0,toneMapped:!1});super(d,u),this.type="GridHelper"}dispose(){this.geometry.dispose(),this.material.dispose()}};typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:_d}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=_d);var Id={community:5999871,education:3134660,commerce:16765531,entertainment:16747099,science:10181631,gallery:16739229,meeting:7066879};function Jf(n){return Id[n]||5999871}function jf(n,t=857382,e=60){let i=new te(new wa(e,48),new _e({color:t,roughness:1}));i.rotation.x=-Math.PI/2,n.add(i);let s=new Ta(e*2,40,2572398,1450815);s.position.y=.01,n.add(s)}function Qf(n){let t=new Ae,e=[];for(let s=0;s<400;s++)e.push((Math.random()-.5)*300,25+Math.random()*120,(Math.random()-.5)*300);t.setAttribute("position",new Zt(e,3));let i=new Ir({color:11191551,size:.35,transparent:!0});return n.add(new xa(t,i)),i}function tp(n){n.add(new Ma(9417727,1708080,1.15));let t=new Ea(16777215,.7);t.position.set(5,10,4),n.add(t)}function ue(n,t,e,i,s,r,o,a,l=0){let c=new te(new ns(t,e,i),new _e({color:a,emissive:a,emissiveIntensity:l}));return c.position.set(s,r,o),n.add(c),c}function pn(n,t,e,i,s,r,o,a,l=20){let c=new te(new kr(t,e,i,l),new _e({color:a}));return c.position.set(s,r,o),n.add(c),c}function ep(n,t){n.background=new Lt(659230),n.fog=new Rr(659230,25,80),tp(n),Qf(n);let e=Jf(t.kind);jf(n,791330,34);let i=[],s=new te(new kr(33,33,4,48,1,!0),new _e({color:e,emissive:e,emissiveIntensity:.25,transparent:!0,opacity:.28,side:dn}));s.position.y=2,n.add(s);let r=t.kind;if(r==="community"){pn(n,4,4.6,.5,0,.25,0,1713986);let o=new te(new Dr(1.2),new _e({color:e,emissive:e,emissiveIntensity:.8,wireframe:!0}));o.position.y=3,n.add(o),i.push(a=>{o.rotation.y+=a*.6});for(let a=0;a<8;a++){let l=a/8*Math.PI*2;pn(n,.35,.45,3.2,Math.cos(l)*10,1.6,Math.sin(l)*10,2241628),ue(n,.7,.7,.7,Math.cos(l)*10,3.6,Math.sin(l)*10,e,.7)}}else if(r==="education"){ue(n,8,.4,5,0,.2,-8,1713986),ue(n,7,3,.25,0,2.4,-10.2,923696),ue(n,6.4,2.4,.1,0,2.4,-10.05,e,.5);for(let o=0;o<3;o++)for(let a=-2;a<=2;a++)ue(n,1.1,.5,.8,a*2.1,.25,-2+o*2.2,2241628);for(let o=-2;o<=2;o++)pn(n,.18,.18,4.5,o*4,2.25,8,2241628)}else if(r==="commerce"){for(let a=0;a<6;a++){let l=a/6*Math.PI*2,c=Math.cos(l)*9,d=Math.sin(l)*9;ue(n,3,2.2,2,c,1.1,d,1713986),ue(n,3.4,.25,2.4,c,2.4,d,e,.5).lookAt(0,2.4,0),ue(n,2.2,.9,.4,c*.82,.45,d*.82,2241628)}let o=new te(new Pn(1.4,24,18),new _e({color:e,emissive:e,emissiveIntensity:.55}));o.position.y=4,n.add(o),i.push(a=>{o.rotation.y+=a,o.position.y=4+Math.sin(Date.now()/700)*.25}),pn(n,2,2.4,.4,0,.2,0,1713986)}else if(r==="entertainment"){ue(n,10,.5,6,0,.25,-9,1713986),ue(n,10.5,4.5,.3,0,2.5,-12,923696);let o=ue(n,9.4,3.6,.15,0,2.5,-11.8,e,.9);i.push(a=>{o.material.emissiveIntensity=.6+Math.sin(Date.now()/300)*.3});for(let a=0;a<4;a++){let l=new te(new Pn(.35,14,10),new _e({color:[16747099,5999871,3134660,16765531][a],emissiveIntensity:.9,emissive:[16747099,5999871,3134660,16765531][a]}));n.add(l),i.push(c=>{let d=Date.now()/900+a*1.7;l.position.set(Math.cos(d)*7,4.5+Math.sin(d*1.4)*1.2,Math.sin(d)*7)})}}else if(r==="science"){pn(n,3,3.4,.5,0,.25,0,1713986);let o=new te(new is(2.2,.12,10,40),new _e({color:e,emissive:e,emissiveIntensity:.8}));o.position.y=3,n.add(o);let a=o.clone();a.rotation.x=Math.PI/2.4,n.add(a);let l=new te(new Pn(.8,18,14),new _e({color:16777215,emissive:e,emissiveIntensity:1}));l.position.y=3,n.add(l),i.push(c=>{o.rotation.z+=c,a.rotation.z-=c*.7});for(let c=0;c<5;c++){let d=c/5*Math.PI*2;ue(n,1.6,1,.9,Math.cos(d)*8,.5,Math.sin(d)*8,2241628),pn(n,.22,.22,1.4,Math.cos(d)*8,1.7,Math.sin(d)*8,e)}}else{pn(n,2.4,2.8,.5,0,.25,0,1713986);for(let o=0;o<6;o++){let a=o/6*Math.PI*2,l=Math.cos(a)*11,c=Math.sin(a)*11;ue(n,2.6,1.8,.15,l,2,c,e,.35).lookAt(0,2,0),ue(n,3,2.2,.1,l,2,c,923696).lookAt(0,2,0)}}for(let o of t.layout||[])q_(n,o,e);return{update(o){for(let a of i)a(o)}}}function q_(n,t,e){let i=t.color||e||5999871;switch(t.type){case"stage":ue(n,4,.4,3,t.x,.2,t.z,1713986),ue(n,4.4,.15,3.4,t.x,.47,t.z,i,.4);break;case"seats":for(let s=-1;s<=1;s++)ue(n,.9,.45,.7,t.x+s*1.3,.23,t.z,2241628);break;case"stall":ue(n,2.4,1.8,1.6,t.x,.9,t.z,1713986),ue(n,2.8,.2,2,t.x,2,t.z,i,.5);break;case"screen":ue(n,3,2,.12,t.x,1.6,t.z,i,.7);break;case"pillar":pn(n,.25,.3,3.4,t.x,1.7,t.z,2241628),ue(n,.6,.6,.6,t.x,3.7,t.z,i,.7);break;case"plant":pn(n,.3,.4,.5,t.x,.25,t.z,2898526);{let s=new te(new Pn(.55,10,8),new _e({color:3120750}));s.position.set(t.x,.95,t.z),n.add(s)}break;case"light":pn(n,.08,.08,2.6,t.x,1.3,t.z,2898526);{let s=new te(new Pn(.28,10,8),new _e({color:i,emissive:i,emissiveIntensity:1}));s.position.set(t.x,2.8,t.z),n.add(s)}break;default:ue(n,1,1,1,t.x,.5,t.z,i,.3)}}function X_(n,t="#aac4ff"){let e=document.createElement("canvas");e.width=512,e.height=128;let i=e.getContext("2d");i.font="bold 56px system-ui, sans-serif",i.textAlign="center",i.textBaseline="middle",i.shadowColor="rgba(0,0,0,.8)",i.shadowBlur=12,i.fillStyle=t,i.fillText(n.slice(0,24),256,64);let s=new _a(e),r=new ma(new Pr({map:s,transparent:!0,depthWrite:!1}));return r.scale.set(4,1,1),r}function np(n,t){n.background=new Lt(461590),n.fog=new Rr(461590,20,90),tp(n);let e=Qf(n);jf(n);let i=new te(new Pn(2.2,20,20),new _e({color:16765531,emissive:16765531,emissiveIntensity:1})),s=new te(new Pn(1.6,20,20),new _e({color:14674175,emissive:9414877,emissiveIntensity:.7}));n.add(i),n.add(s);let r=new Lt(2574982),o=new Lt(461590),a=0;function l(h){a+=h*.02;let p=a%(Math.PI*2);i.position.set(Math.cos(p)*70,Math.sin(p)*45,-40),s.position.set(Math.cos(p+Math.PI)*70,Math.sin(p+Math.PI)*45,-40);let f=Math.max(0,Math.sin(p));n.background.copy(o).lerp(r,f*.85),n.fog&&n.fog.color.copy(n.background),e.opacity=1-f*.9}l(0);let c=[],d=Math.max(7,t.length*2.2);t.forEach((h,p)=>{let f=p/t.length*Math.PI*2,y=Math.cos(f)*d,m=Math.sin(f)*d,v=Jf(h.kind),b=new te(new is(1.4,.18,12,40),new _e({color:v,emissive:v,emissiveIntensity:.7}));b.position.set(y,1.9,m),b.lookAt(0,1.9,0),n.add(b);let M=pn(n,1.1,1.3,.25,y,.12,m,1713986,24),S=X_(h.name);S.position.set(y,4.1,m),n.add(S),c.push({mesh:b,world:h})});let u=new te(new Dr(1),new _e({color:5999871,emissive:5999871,emissiveIntensity:.9,wireframe:!0}));return u.position.y=3.2,n.add(u),{portals:c,beacon:u,update:l}}function ip(n,t={},e){let i=t.world?"3d":"map",s=null,r=t.world||null,o=()=>{let l=ii();n.innerHTML=`
    <div class="world-app">
      <div class="wa-tabs">
        <button class="wa-tab ${i==="map"?"cur":""}" data-m="map">\u{1F5FA} ${g("2D Map")}</button>
        <button class="wa-tab ${i==="3d"?"cur":""}" data-m="3d">\u{1F30D} ${g("3D World")}</button>
      </div>
      <div class="wa-body" id="wa-body"></div>
      <p class="muted small pad">${g("Worlds render on this device. The shared directory is live in Browser; multiplayer presence comes later.")}</p>
    </div>`,n.querySelectorAll(".wa-tab").forEach(d=>d.onclick=()=>{i=d.dataset.m,r=null,s&&(s(),s=null),o()});let c=n.querySelector("#wa-body");i==="map"?a(c,l):s=Y_(c,l,r),r=null},a=(l,c)=>{l.innerHTML=`<div class="wmap">
      ${c.map(d=>`
        <button class="wmap-card" data-address="${d.address}">
          <span class="wc-kind">${We(d.kind)}</span><b>${d.name}</b>
          <span class="wc-addr">${d.address}</span>
          ${d.demo?`<span class="badge demo">${g("DEMO")}</span>`:`<span class="badge local">${g("LOCAL")}</span>`}
        </button>`).join("")}
    </div>`,l.querySelectorAll("[data-address]").forEach(d=>d.onclick=()=>{window.__omni.openAddress(d.dataset.address)})};return o(),l=>{l&&l.world&&(i="3d",r=l.world),s&&(s(),s=null),o()}}function Y_(n,t,e){n.innerHTML=`
    <div class="w3d-wrap">
      <canvas class="w3d"></canvas>
      <div class="w3d-hud">
        <span class="badge demo" id="w3d-badge">${g("HUB")}</span>
        <span id="w3d-msg"></span>
      </div>
      <canvas class="w3d-minimap" width="132" height="132"></canvas>
      <div class="w3d-controls">
        <button data-dir="f">\u25B2</button>
        <div><button data-dir="l">\u25C0</button><button data-dir="b">\u25BC</button><button data-dir="r">\u25B6</button></div>
      </div>
      <p class="w3d-help muted small">${g("Drag to look around. Use the arrows or WASD to walk. Step into a portal to travel.")}</p>
    </div>`;let i=n.querySelector("canvas"),s=n.querySelector(".w3d-minimap"),r=s.getContext("2d"),o=n.querySelector("#w3d-badge"),a=n.querySelector("#w3d-msg"),l=new fa({canvas:i,antialias:!0}),c=new Oe(70,1,.1,200);c.position.set(0,1.7,8);let d=null,u=[],h=null,p=null,f=null,y=null;function m(){d&&(d.traverse(Y=>{Y.geometry&&Y.geometry.dispose(),Y.material&&(Array.isArray(Y.material)?Y.material:[Y.material]).forEach(ht=>ht.dispose())}),d=null)}function v(){m(),d=new Lr,y=null;let Y=np(d,t);u=Y.portals,h=Y.beacon,f=Y.update||null,p=null,c.position.set(0,1.7,8),o.textContent=g("HUB")}function b(Y){m(),d=new Lr,y=Y,f=null,p=ep(d,Y).update;let W=new te(new is(1.1,.15,12,36),new _e({color:16777215,emissive:9417727,emissiveIntensity:.8}));W.position.set(0,1.7,12),d.add(W),u=[{mesh:W,world:null,back:!0}],h=null,c.position.set(0,1.7,17),o.textContent=Y.name,Xr(Y.id)}if(e){let Y=t.find(ht=>ht.id===e);Y?b(Y):v()}else v();let M=0,S=0,C={f:!1,b:!1,l:!1,r:!1},E=(Y,ht)=>{C[Y]=ht};n.querySelectorAll("[data-dir]").forEach(Y=>{let ht=Y.dataset.dir;Y.addEventListener("pointerdown",()=>E(ht,!0)),Y.addEventListener("pointerup",()=>E(ht,!1)),Y.addEventListener("pointerleave",()=>E(ht,!1))});let A=Y=>x(Y,!0),_=Y=>x(Y,!1);function x(Y,ht){let W={KeyW:"f",ArrowUp:"f",KeyS:"b",ArrowDown:"b",KeyA:"l",ArrowLeft:"l",KeyD:"r",ArrowRight:"r"}[Y.code];W&&(C[W]=ht,Y.preventDefault())}window.addEventListener("keydown",A),window.addEventListener("keyup",_);let w=!1,L=0,U=0;i.addEventListener("pointerdown",Y=>{w=!0,L=Y.clientX,U=Y.clientY}),window.addEventListener("pointerup",()=>w=!1),i.addEventListener("pointermove",Y=>{w&&(M-=(Y.clientX-L)*.004,S=Math.max(-1.2,Math.min(1.2,S-(Y.clientY-U)*.004)),L=Y.clientX,U=Y.clientY)});let O=0,F=!0,P=new Aa;function B(){let Y=n.clientWidth||600,ht=Math.max(320,n.clientHeight-40)||420;l.setSize(Y,ht,!1),c.aspect=Y/ht,c.updateProjectionMatrix()}B(),window.addEventListener("resize",B);let G=0,I=null;function J(){let Y=s.width,ht=y?30:55,W=(Y/2-8)/ht,et=gt=>Y/2+gt*W,lt=gt=>Y/2+gt*W;if(r.clearRect(0,0,Y,Y),r.fillStyle="rgba(8,14,30,.72)",r.beginPath(),r.arc(Y/2,Y/2,Y/2-1,0,Math.PI*2),r.fill(),r.strokeStyle="rgba(120,150,220,.35)",r.beginPath(),r.arc(Y/2,Y/2,Y/2-4,0,Math.PI*2),r.stroke(),y&&Array.isArray(y.layout)){r.fillStyle="rgba(160,190,255,.75)";for(let gt of y.layout)r.fillRect(et(gt.x)-2,lt(gt.z)-2,4,4)}for(let gt of u)r.fillStyle=gt.back?"#ffffff":"#7fd4ff",r.beginPath(),r.arc(et(gt.mesh.position.x),lt(gt.mesh.position.z),3.5,0,Math.PI*2),r.fill();let rt=et(c.position.x),yt=lt(c.position.z);r.save(),r.translate(rt,yt),r.rotate(-M),r.fillStyle="#ffd25b",r.beginPath(),r.moveTo(0,-6),r.lineTo(4,5),r.lineTo(-4,5),r.closePath(),r.fill(),r.restore()}function Z(){if(!F)return;O=requestAnimationFrame(Z);let Y=Math.min(.05,P.getDelta());G=Math.max(0,G-Y);let ht=6*Y,W=Math.sin(M),et=Math.cos(M);C.f&&(c.position.x-=W*ht,c.position.z-=et*ht),C.b&&(c.position.x+=W*ht,c.position.z+=et*ht),C.l&&(c.position.x-=et*ht,c.position.z+=W*ht),C.r&&(c.position.x+=et*ht,c.position.z-=W*ht);let lt=y?30:55,rt=Math.hypot(c.position.x,c.position.z);rt>lt&&(c.position.x*=lt/rt,c.position.z*=lt/rt),c.position.y=1.7,c.rotation.set(0,0,0),c.rotateY(M),c.rotateX(S),h&&(h.rotation.y+=Y*.6);for(let gt of u)gt.mesh.rotation.z+=Y*.4;p&&p(Y),f&&f(Y),J();let yt=null;for(let gt of u)if(c.position.distanceTo(gt.mesh.position)<2.2){yt=gt;break}if(yt!==I)if(I=yt,yt){let gt=yt.back?"":yt.world.desc||(yt.world.descKey?g(yt.world.descKey):"");a.innerHTML=`<button class="cta small" id="w3d-enter">${yt.back?g("Return to hub"):g("Enter")+" "+yt.world.name}</button>`+(gt?`<p class="w3d-portal-desc muted small">${gt}</p>`:""),a.querySelector("#w3d-enter").onclick=()=>j(yt)}else a.textContent="";l.render(d,c)}function j(Y){G>0||(G=1,I=null,a.textContent="",Y.back?v():b(Y.world))}return Z(),()=>{F=!1,cancelAnimationFrame(O),window.removeEventListener("keydown",A),window.removeEventListener("keyup",_),window.removeEventListener("resize",B),m(),l.dispose()}}Wt();jt();function sp(n,t,e){let i=()=>{let o=D.get("identity",null),a=Ve(),l=a&&o&&a.handle===o.handle;o?(n.innerHTML=`
      <div class="pad">
        <div class="id-card">
          <div class="id-avatar">${(o.name||"?").slice(0,1).toUpperCase()}</div>
          <h2>${o.name}</h2>
          <p class="mono">cortex://user/${o.handle}</p>
          ${l?`<p class="badge net">${g("NETWORK IDENTITY - listed in the CORTEX directory")}</p>`:`<p class="badge local">${g("LOCAL IDENTITY - this device")}</p>`}
        </div>
        <p class="muted">${l?g("Your identity and published spaces are listed in the early Network directory. The key that controls them stays on this device; full sign-in across devices comes later."):g("This identity lives only in this browser. A shared account with single sign-on across CORTEX services comes with the Identity server milestone.")}</p>
        <div class="row">
          <button class="ghost" id="id-copy">${g("Copy address")}</button>
          <button class="danger" id="id-del">${g("Delete local identity")}</button>
        </div>
      </div>`,n.querySelector("#id-copy").onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(`cortex://user/${o.handle}`),n.querySelector("#id-copy").textContent=g("Copied")},n.querySelector("#id-del").onclick=()=>{D.remove("identity"),i()}):(n.innerHTML=`
      <div class="pad">
        <h2>${g("Create your CORTEX identity")}</h2>
        <p class="muted">${g("One identity for every world and service. In this build it is saved on this device only.")}</p>
        <label>${g("Display name")}<input id="id-name" maxlength="40" placeholder="AETHON Explorer"></label>
        <label>${g("Handle (your cortex:// address)")}<input id="id-handle" maxlength="24" placeholder="explorer"></label>
        <button class="cta" id="id-save">${g("Create identity")}</button>
        <p class="badge local">${g("LOCAL \u2014 no server account yet")}</p>
      </div>`,n.querySelector("#id-save").onclick=()=>{let c=n.querySelector("#id-name").value.trim(),d=n.querySelector("#id-handle").value.trim().toLowerCase().replace(/[^a-z0-9_-]/g,"");if(!c||!d){n.querySelector("#id-save").textContent=g("Name and handle are required");return}if(!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(d)){n.querySelector("#id-save").textContent=g("Handle needs 3 to 24 letters or numbers");return}D.set("identity",{name:c,handle:d,created:Date.now()}),nl(c,d).then(u=>{u.ok&&(D.get("worlds",[]).forEach(h=>yn(h)),i())}),i()})};i();let s=D.get("identity",null),r=Ve();return s&&/^[a-z0-9][a-z0-9_-]{2,23}$/.test(s.handle||"")&&(!r||r.handle!==s.handle)&&nl(s.name,s.handle).then(o=>{o.ok&&(D.get("worlds",[]).forEach(a=>yn(a)),i())}),i}Wt();jt();var rp=[{id:"community",icon:"\u{1F3DB}",nameKey:"Community space",descKey:"A gathering place with rooms and announcements."},{id:"commerce",icon:"\u{1F6CD}",nameKey:"Storefront",descKey:"A shop front for products. Trading is not enabled in this build."},{id:"education",icon:"\u{1F393}",nameKey:"Classroom",descKey:"A teaching space with a stage and seats."},{id:"gallery",icon:"\u{1F5BC}",nameKey:"Gallery",descKey:"A showroom for images and creations."},{id:"meeting",icon:"\u{1F4AC}",nameKey:"Meeting room",descKey:"A private room for your team."}],op=[{id:"stage",icon:"\u{1F3A4}",nameKey:"Stage"},{id:"seats",icon:"\u{1FA91}",nameKey:"Seats"},{id:"stall",icon:"\u{1F6CD}",nameKey:"Stall"},{id:"screen",icon:"\u{1F5A5}",nameKey:"Screen"},{id:"pillar",icon:"\u{1F3DB}",nameKey:"Pillar"},{id:"plant",icon:"\u{1F33F}",nameKey:"Plant"},{id:"light",icon:"\u{1F4A1}",nameKey:"Light"}],In=12,Pa=30;function ap(n,t={},e){e.setBadge(g("QUICK BUILDER"));let i=()=>{if(t.edit)return r(t.edit);let o=D.get("worlds",[]);n.innerHTML=`
    <div class="pad">
      <h2>${g("Create a space")}</h2>
      <p class="muted">${g("Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.")}</p>
      <div class="tpl-grid">
        ${rp.map(a=>`<button class="tpl" data-tp="${a.id}">
          <span class="tpl-icon">${a.icon}</span><b>${g(a.nameKey)}</b><p>${g(a.descKey)}</p>
        </button>`).join("")}
      </div>
      <h3>${g("Your spaces")}</h3>
      ${o.length?`<div class="mine">${o.map(a=>`
        <div class="mine-row" data-addr="${a.address}">
          <span>${We(a.kind)}</span><b>${a.name}</b>
          <span class="mono small">${a.address}</span>
          <span class="badge local" data-role="netstate">${g("LOCAL")}</span>
          ${Ve()?`<button class="ghost small" data-pub="${a.id}">${g("Publish")}</button>`:""}
          <button class="ghost small" data-edit="${a.id}">${g("Edit")}</button>
          <button class="ghost small" data-open="${a.address}">${g("Open")}</button>
          <button class="danger small" data-del="${a.id}">${g("Delete")}</button>
        </div>`).join("")}</div>`:`<p class="muted">${g("Nothing created yet.")}</p>`}
      <p class="muted small">${g("Visual Studio is an early top-down editor; Developer Studio (SDK/API) is a planned milestone.")}</p>
    </div>`,n.querySelectorAll("[data-tp]").forEach(a=>a.onclick=()=>s(a.dataset.tp)),n.querySelectorAll("[data-open]").forEach(a=>a.onclick=()=>window.__omni.openAddress(a.dataset.open)),n.querySelectorAll("[data-edit]").forEach(a=>a.onclick=()=>r(a.dataset.edit)),n.querySelectorAll("[data-del]").forEach(a=>a.onclick=()=>{if(!confirm(g("Delete this space and its layout?")))return;let l=o.find(c=>c.id===a.dataset.del);l&&Ve()&&rr(l.address),Ru(a.dataset.del),i()}),n.querySelectorAll("[data-pub]").forEach(a=>a.onclick=async()=>{let l=o.find(p=>p.id===a.dataset.pub);if(!l)return;let c=n.querySelector(`[data-addr="${l.address}"]`),d=c&&c.querySelector('[data-role="netstate"]'),u=d&&d.dataset.pub==="1";a.disabled=!0;let h=u?await rr(l.address):await yn(l);if(a.disabled=!1,h.ok){i();return}d&&(d.textContent=u?g("NETWORK"):g("LOCAL"))}),Ve()&&o.length&&fs().then(a=>{if(!a)return;let l=Ve();for(let c of o){let d=n.querySelector(`[data-addr="${c.address}"]`);if(!d)continue;let u=d.querySelector('[data-role="netstate"]'),h=a.find(p=>p.address===c.address);if(h){u.className="badge net",u.dataset.pub="1",u.textContent=g("NETWORK")+" \xB7 "+(h.visits||0)+" "+g("visits");let p=d.querySelector("[data-pub]");p&&(p.textContent=g("Unpublish"))}else u.className="badge local",u.dataset.pub="",u.textContent=g("LOCAL")}})},s=o=>{let a=rp.find(l=>l.id===o);n.innerHTML=`
    <div class="pad">
      <h2>${a.icon} ${g(a.nameKey)}</h2>
      <label>${g("Name your space")}<input id="cw-name" maxlength="40"></label>
      <div class="row">
        <button class="cta" id="cw-create">${g("Create")}</button>
        <button class="ghost" id="cw-back">${g("Back")}</button>
      </div>
    </div>`,n.querySelector("#cw-back").onclick=()=>{t.edit=null,i()},n.querySelector("#cw-create").onclick=()=>{let l=n.querySelector("#cw-name").value.trim();if(!l){n.querySelector("#cw-create").textContent=g("A name is required");return}let c=qr({name:l,template:o});n.innerHTML=`<div class="pad">
        <h2>\u2705 ${g("Space created")}</h2>
        <p class="mono">${c.address}</p>
        <p class="badge local" id="cw-badge">${Ve()?g("Publishing to the Network..."):g("LOCAL \u2014 saved on this device")}</p>
        <div class="row">
          <button class="cta" id="cw-edit">${g("Build it in Visual Studio")}</button>
          <button class="ghost" id="cw-more">${g("Create another")}</button>
        </div>
      </div>`,Ve()&&yn(c).then(d=>{let u=n.querySelector("#cw-badge");u&&(d.ok?(u.className="badge net",u.textContent=g("NETWORK - listed in the shared directory")):u.textContent=g("Saved on this device; network publish will retry on the next edit."))}),n.querySelector("#cw-edit").onclick=()=>r(c.id),n.querySelector("#cw-more").onclick=()=>{t.edit=null,i()}}},r=o=>{let a=il(o);if(!a)return t.edit=null,i();let l=[...a.layout||[]],c="stage",d=!1,u="#"+(Id[a.kind]||5999871).toString(16).padStart(6,"0");e.setBadge(g("VISUAL STUDIO")),n.innerHTML=`
    <div class="pad vs">
      <h2>\u{1F6E0} ${a.name}</h2>
      <label>${g("Name")}<input id="vs-name" maxlength="40" value="${a.name.replace(/"/g,"&quot;")}"></label>
      <label>${g("Description")}<input id="vs-desc" maxlength="120" value="${(a.desc||"").replace(/"/g,"&quot;")}" placeholder="${g("What is this space about?")}"></label>
      <div class="vs-tools">
        ${op.map(S=>`<button class="vs-tool" data-tool="${S.id}" title="${g(S.nameKey)}">${S.icon}</button>`).join("")}
        <button class="vs-tool" data-erase="1" title="${g("Erase")}">\u{1F9FD}</button>
        <input type="color" id="vs-color" value="${u}" title="${g("Accent color")}">
      </div>
      <canvas id="vs-canvas" class="vs-canvas" width="480" height="480"></canvas>
      <div class="row">
        <button class="cta small" id="vs-save">${g("Save layout")}</button>
        <button class="ghost small" id="vs-clear">${g("Clear all")}</button>
        <button class="ghost small" id="vs-view">\u{1F30D} ${g("View in 3D")}</button>
        <button class="ghost small" id="vs-back">${g("Back")}</button>
      </div>
      <p class="muted small" id="vs-count"></p>
    </div>`;let h=n.querySelector("#vs-canvas"),p=h.getContext("2d"),f=h.width/In,y=S=>(S+.5)/In*Pa-Pa/2,m=S=>Math.floor((S+Pa/2)/Pa*In);function v(){p.fillStyle="#0b1226",p.fillRect(0,0,h.width,h.height),p.strokeStyle="rgba(120,150,220,.18)";for(let S=0;S<=In;S++)p.beginPath(),p.moveTo(S*f,0),p.lineTo(S*f,h.height),p.stroke(),p.beginPath(),p.moveTo(0,S*f),p.lineTo(h.width,S*f),p.stroke();for(let S of l){let C=m(S.x),E=m(S.z);p.fillStyle=S.color||u,p.globalAlpha=.85,p.fillRect(C*f+3,E*f+3,f-6,f-6),p.globalAlpha=1,p.font=`${f*.55}px serif`,p.textAlign="center",p.textBaseline="middle";let A=op.find(_=>_.id===S.type);p.fillText(A?A.icon:"\u25A6",C*f+f/2,E*f+f/2+1)}n.querySelector("#vs-count").textContent=l.length+" "+g("objects placed")}v(),n.querySelectorAll("[data-tool]").forEach(S=>S.onclick=()=>{c=S.dataset.tool,d=!1,n.querySelectorAll(".vs-tool").forEach(C=>C.classList.remove("cur")),S.classList.add("cur")}),n.querySelector("[data-erase]").onclick=S=>{d=!0,n.querySelectorAll(".vs-tool").forEach(C=>C.classList.remove("cur")),S.target.classList.add("cur")},n.querySelector(`[data-tool="${c}"]`).classList.add("cur"),n.querySelector("#vs-color").oninput=S=>{u=S.target.value};let b=-1;h.addEventListener("pointerdown",S=>{let C=h.getBoundingClientRect(),E=Math.floor((S.clientX-C.left)/C.width*In),A=Math.floor((S.clientY-C.top)/C.height*In),_=y(E),x=y(A),w=l.findIndex(O=>m(O.x)===E&&m(O.z)===A);d?w>=0&&l.splice(w,1):w>=0?b=w:(l.push({type:c,x:_,z:x,color:u}),b=l.length-1),v();let L=O=>{if(b<0)return;let F=Math.floor((O.clientX-C.left)/C.width*In),P=Math.floor((O.clientY-C.top)/C.height*In);F<0||P<0||F>=In||P>=In||(l[b].x=y(F),l[b].z=y(P),v())},U=()=>{b=-1,window.removeEventListener("pointermove",L),window.removeEventListener("pointerup",U)};window.addEventListener("pointermove",L),window.addEventListener("pointerup",U)}),n.querySelector("#vs-save").onclick=()=>{let S=n.querySelector("#vs-name").value.trim()||a.name,C=n.querySelector("#vs-desc").value.trim();sl(a.id,{layout:l,name:S,desc:C}),M(S,C),n.querySelector("#vs-save").textContent=g("Saved")},n.querySelector("#vs-clear").onclick=()=>{l=[],v()},n.querySelector("#vs-view").onclick=()=>{let S=n.querySelector("#vs-name").value.trim()||a.name,C=n.querySelector("#vs-desc").value.trim();sl(a.id,{layout:l,name:S,desc:C}),window.__omni.wm.openApp("world",{params:{world:a.id}})};let M=(S,C)=>{if(!Ve())return;let E=n.querySelector("#vs-count");yn({...a,name:S,desc:C}).then(A=>{E&&(E.textContent+=A.ok?" \xB7 "+g("Synced to the network"):" \xB7 "+g("Saved on this device"))})};n.querySelector("#vs-back").onclick=()=>{t.edit=null,e.setBadge(g("QUICK BUILDER")),i()}};return i(),o=>{t={...t,...o||{}},i()}}Wt();jt();var lp=[{id:"tpl-stage",icon:"\u{1F3A4}",nameKey:"Event Stage",price:"Free",kind:"entertainment"},{id:"tpl-office",icon:"\u{1F3E2}",nameKey:"Office Hub",price:"Free",kind:"community"},{id:"tpl-lab",icon:"\u{1F52C}",nameKey:"Science Lab",price:"Free",kind:"science"},{id:"tpl-arena",icon:"\u{1F3DF}",nameKey:"Game Arena",price:"Creator Pro",kind:"entertainment",locked:!0},{id:"tpl-campus",icon:"\u{1F3EB}",nameKey:"Full Campus",price:"Business",kind:"education",locked:!0}],K_=[{id:"free",nameKey:"Free",descKey:"Account, exploration, basic creation, community."},{id:"pro",nameKey:"Creator Pro",descKey:"Advanced tools, larger spaces, statistics."},{id:"biz",nameKey:"Business",descKey:"Team management, brand identity, advanced tools."},{id:"ent",nameKey:"Enterprise",descKey:"Extended administration, integrations, institutional support."}];function cp(n){let t=()=>{n.innerHTML=`
    <div class="pad">
      <div class="banner demo-banner">\u{1F6A7} ${g("Design preview \u2014 payments are not enabled and nothing is charged.")}</div>
      <h2>${g("Templates")}</h2>
      <div class="tpl-grid">
        ${lp.map(e=>`<div class="tpl">
          <span class="tpl-icon">${e.icon}</span><b>${g(e.nameKey)}</b>
          <p><span class="badge ${e.locked?"plan":"free"}">${e.locked?g("Plan")+": "+e.price:g("Free")}</span></p>
          <button class="${e.locked?"ghost":"cta"} small" data-it="${e.id}" ${e.locked?"disabled":""}>
            ${e.locked?g("Not available yet"):g("Use in Creator")}
          </button>
        </div>`).join("")}
      </div>
      <h2>${g("Freemium plans")}</h2>
      <p class="muted small">${g("The free tier will always include basic access. Paid plans buy extra tools and resources, never basic access.")}</p>
      <div class="plans">
        ${K_.map((e,i)=>`<div class="plan-card ${i===0?"cur":""}">
          <h3>${g(e.nameKey)}</h3><p>${g(e.descKey)}</p>
          ${i===0?`<span class="badge free">${g("Active in this build")}</span>`:`<span class="badge plan">${g("Not enabled")}</span>`}
        </div>`).join("")}
      </div>
    </div>`,n.querySelectorAll("[data-it]:not([disabled])").forEach(e=>e.onclick=()=>{let i=lp.find(r=>r.id===e.dataset.it),s=qr({name:g(i.nameKey),template:i.kind});window.__omni.openAddress(s.address)})};return t(),t}Wt();jt();Wt();var up=()=>window.OmniNative||null,wi=(n,...t)=>{try{let e=up();return e&&typeof e[n]=="function"?e[n](...t):void 0}catch{return}},Ia=n=>{let t=up();return!!(t&&typeof t[n]=="function")};function ka(){let n=[],t=typeof Notification<"u";n.push({id:"notif",label:g("Notifications"),why:g("Show alerts from CORTEX on this device."),state:()=>t?Notification.permission==="granted"?"on":Notification.permission==="denied"?"denied":"off":"na",ask:async()=>{if(t)try{await Notification.requestPermission()}catch{}},settings:()=>Ia("openAppSettings")?wi("openAppSettings"):!1,hint:g("Blocked. Open the site or app settings and allow notifications, then tap Retry.")}),Re()&&Ia("listNotifications")&&n.push({id:"nacc",label:g("Notification access"),why:g("Read your phone notifications in the CORTEX notification panel."),state:()=>wi("hasNotificationAccess")?"on":"off",ask:()=>wi("requestNotificationAccess"),settings:()=>wi("requestNotificationAccess"),hint:g("Turn on CORTEX in the Notification access screen, then come back.")}),Re()&&cr()?n.push({id:"files",label:g("All files access"),why:g("Browse phone storage in Files."),state:()=>jr()?"on":"off",ask:()=>dr(),settings:()=>dr(),hint:g("Allow access to manage all files for CORTEX, then come back.")}):n.push({id:"files",label:g("Files and photos"),why:g("The browser file picker asks each time you pick a file or photo. No permanent permission is needed."),state:()=>"always",ask:()=>{},settings:()=>!1,hint:""}),Re()&&n.push({id:"home",label:g("Default home app"),why:g("Use CORTEX as your phone home screen."),state:()=>Zr()?"on":"off",ask:()=>lr(),settings:()=>lr(),hint:g("Choose CORTEX in the Home app screen, then come back.")});let e={},i=o=>{try{navigator.permissions&&!e[o]&&(e[o]="off",navigator.permissions.query({name:o}).then(a=>{let l=()=>{e[o]=a.state==="granted"?"on":a.state==="denied"?"denied":"off"};l(),a.onchange=l}).catch(()=>{e[o]="unk"}))}catch{}return e[o]||"off"},s=o=>{let a=wi("permState",o);return a==="on"||a==="denied"||a==="off"?a:"na"},r=(o,a,l,c,d,u)=>{let h=Re();n.push({id:o,label:a,why:l,state:()=>h?Ia("permState")?s(d):"na":c?i(c)==="unk"?"off":i(c):"na",ask:async()=>{if(h)wi("requestPerm",d);else if(u)try{await u()}catch{}},settings:()=>h?Ia("openPermSettings")?wi("openPermSettings",d):wi("openAppSettings"):!1,hint:g("Blocked. Open the site or app settings, allow it, then tap Retry.")})};return r("cam",g("Camera"),g("Take photos and scan with the camera."),"camera","camera",async()=>{(await navigator.mediaDevices.getUserMedia({video:!0})).getTracks().forEach(a=>a.stop())}),r("mic",g("Microphone"),g("Record audio and voice."),"microphone","microphone",async()=>{(await navigator.mediaDevices.getUserMedia({audio:!0})).getTracks().forEach(a=>a.stop())}),r("loc",g("Location"),g("Use your location for maps and weather."),"geolocation","location",()=>new Promise(o=>navigator.geolocation.getCurrentPosition(o,o))),Re()&&(r("contacts",g("Contacts"),g("Pick people from your contacts."),null,"contacts"),r("overlay",g("Display over other apps"),g("Show floating panels above other apps."),null,"overlay"),r("battery",g("Battery optimization"),g("Keep CORTEX running in the background."),null,"battery"),r("usage",g("Usage access"),g("Show app usage and screen time."),null,"usage")),n}var dp=()=>({on:[g("ON"),"ok"],off:[g("OFF"),"off"],denied:[g("BLOCKED"),"off"],na:[g("NOT SUPPORTED"),"na"],always:[g("NO PERMISSION NEEDED"),"ok"]});function hp(n){let t=!1,e=!1,i=0,s=0,r="",o=()=>ka().map(h=>h.id+":"+h.state()).join("|"),a=()=>{if(!n.isConnected)return;let h=o();h!==r&&(r=h,n.innerHTML=ka().map(p=>{let f=p.state(),[y,m]=dp()[f]||dp().off,v=f==="on"||f==="always"||f==="na"?"":`<button class="cta small" data-pg="${p.id}">${f==="denied"?g("Retry"):g("Allow")}</button> ${f==="denied"?`<button class="ghost small" data-ps="${p.id}">${g("Open settings")}</button>`:""}`;return`<div class="perm-row"><div class="perm-t"><b>${p.label}</b><span class="perm-b ${m}">${y}</span></div><p class="muted small">${p.why}</p>${f==="denied"?`<p class="small perm-hint">${p.hint}</p>`:""}${v}</div>`}).join(""),n.querySelectorAll("[data-pg]").forEach(p=>p.onclick=async()=>{let f=ka().find(y=>y.id===p.dataset.pg);f&&(await f.ask(),setTimeout(l,400),setTimeout(l,2500))}),n.querySelectorAll("[data-ps]").forEach(p=>p.onclick=()=>{let f=ka().find(y=>y.id===p.dataset.ps);f&&f.settings(),setTimeout(l,1500)}))},l=()=>{if(t){e=!0;return}clearTimeout(i),i=setTimeout(()=>{t||a()},150)},c=()=>{t=!0,clearTimeout(i),clearTimeout(s),s=setTimeout(()=>{t=!1,e&&(e=!1,l())},4e3)},d=()=>{t=!1,clearTimeout(s),e&&(e=!1,l())};n.addEventListener("pointerdown",c,!0),n.addEventListener("mousedown",c,!0),window.addEventListener("pointerup",d,!0),window.addEventListener("pointercancel",d,!0),window.addEventListener("mouseup",d,!0),a();let u=()=>{n.isConnected?l():(document.removeEventListener("visibilitychange",u),window.removeEventListener("focus",u))};return document.addEventListener("visibilitychange",u),window.addEventListener("focus",u),a}Wt();jt();hs();var Z_=()=>{try{return matchMedia("(display-mode: standalone)").matches||!!window.OmniNative}catch{return!1}};function kd(){let n=D.get("lockScreen",null);return n===null?Z_():!!n}function Dd(n){if(document.getElementById("lockscreen")||!n&&(!kd()||location.hash.length>2||document.body.dataset.ui==="desktop"||document.body.classList.contains("tv")||sessionStorage.getItem("omni.unlocked")))return;let t=(()=>{try{return[ds()]}catch{return[]}})(),e=document.createElement("div");e.id="lockscreen",e.innerHTML=`<div class="lk-top"><span class="lk-bat"></span></div><div class="lk-mid"><div class="lk-time"></div><div class="lk-date"></div><div class="lk-n"></div></div><div class="lk-hint"><span class="lk-bar"></span><p>${g("Swipe up to unlock")}</p><button class="lk-btn" type="button">${g("Unlock")}</button></div>`;let i=null,s=()=>{let d=new Date;e.querySelector(".lk-time").textContent=d.toLocaleTimeString(t,{hour:"2-digit",minute:"2-digit",hour12:!1}),e.querySelector(".lk-date").textContent=d.toLocaleDateString(t,{weekday:"long",day:"numeric",month:"long"});let u=Ci().filter(h=>!h.read).length;e.querySelector(".lk-n").textContent=u?`\u{1F514} ${u}`:"",e.querySelector(".lk-bat").textContent=i?Math.round(i.level*100)+"%"+(i.charging?" \u26A1":""):""};try{navigator.getBattery&&navigator.getBattery().then(d=>{i=d,s()}).catch(()=>{})}catch{}s();let r=setInterval(s,5e3),o=null,a=0,l=()=>{clearInterval(r),sessionStorage.setItem("omni.unlocked","1"),e.style.transition="transform .3s ease, opacity .3s",e.style.transform="translateY(-100%)",e.style.opacity="0",setTimeout(()=>e.remove(),320)};e.addEventListener("pointerdown",d=>{o=d.clientY,a=0}),e.addEventListener("pointermove",d=>{o!=null&&(a=Math.min(0,d.clientY-o),e.style.transition="none",e.style.transform=`translateY(${a}px)`)});let c=()=>{o!=null&&(o=null,a<-90?l():(e.style.transition="transform .25s",e.style.transform=""))};e.addEventListener("pointerup",c),e.addEventListener("pointercancel",c),e.querySelector(".lk-btn").onclick=l,e.addEventListener("keydown",d=>{(d.key==="Enter"||d.key===" ")&&l()}),document.body.appendChild(e),e.querySelector(".lk-btn").focus({preventScroll:!0})}window.__omniLock=()=>{sessionStorage.removeItem("omni.unlocked"),Dd(!0)};var Nn=null;function Q_(n){return eo(n.id,90,160)}function tw(n){return`<div class="ph-ed"><div class="ph-prev" id="ph-prev"></div><div class="ph-ctl">
    <div class="row">${[["cover","Fill"],["contain","Fit"]].map(([t,e])=>`<button class="chip ${n.fit===t?"cur":""}" data-fit="${t}">${g(e)}</button>`).join("")}</div>
    <label class="muted small">${g("Zoom")}<input type="range" id="ph-zoom" min="100" max="300" value="${n.zoom}"></label>
    <label class="muted small">${g("Left / right")}<input type="range" id="ph-x" min="0" max="100" value="${n.x}"></label>
    <label class="muted small">${g("Up / down")}<input type="range" id="ph-y" min="0" max="100" value="${n.y}"></label>
    <button class="cta small" id="ph-home">${g("Use as home wallpaper")}</button>
    <p class="muted small">${g("Use on page")}</p>
    <div class="row">${[0,1,2,3,4,5].map(t=>`<button class="chip ${(D.get("pageWallMap",{})||{})[t]==="my:"+n.id?"cur":""}" data-pp="${t}">${t+1}</button>`).join("")}</div>
    <button class="ghost small" id="ph-del">${g("Delete this photo")}</button></div></div>`}var yp=["#10b981","#f5c542","#2fd4c4","#5b8cff","#9b5bff","#ff8a5b"],ew=[["emerald","Emerald Gold","#10b981,#f5c542"],["glass","Aurora Glass","#274a86,#14c8b4"],["neon","Midnight Neon","#8a2bff,#ff2e93"],["frost","Light Frost","#cfe0ff,#bff5ea"],["sunset","Sunset","#ff7a45,#c2185b"],["forest","Forest","#1f8a5b,#0b3d2e"],["ocean","Ocean","#0a6cff,#00d4ff"],["amoled","AMOLED Black","#000000,#1a1a1a"],["sakura","Sakura","#ff8fb8,#b86bff"],["crimson","Crimson Arena","#ff2d55,#5a0a1c"],["gold","Royal Gold","#ffcf4d,#6a4a00"],["mint","Mint Fresh","#2fe0b4,#0b8fd6"],["lavender","Lavender","#b9a2ff,#6a4bd8"],["graphite","Graphite","#5a6275,#1b1f2a"],["cyber","Cyber Yellow","#fff200,#1a1a00"],["desert","Desert Sand","#e0a85a,#6a3a0a"],["arctic","Arctic Blue","#bfe6ff,#3a86c8"]];function xp(n){let t=()=>{let e=D.get("accent",yp[0]),i=D.get("wallpaper","aurora"),s=D.get("uiMode","auto"),r=D.get("theme","emerald"),o=D.get("startApp","home"),a=["home",...Object.keys(window.__omni.APPS).filter(_=>_!=="home"&&_!=="about")],l=D.get("favApps",["browser","world","files","creator","market","identity"]);n.innerHTML=`
    <div class="pad">
      <h2>${g("Settings")}</h2>
      <h3>${g("Language")}</h3>
      <button class="ghost" id="st-lang"><b class="lang-glyph">A<small>\u6587</small></b> ${g("Change language")}</button>
      <h3>${g("Home screen")}</h3>
      <p class="muted small">${g("Choose the style of the home screen and which app opens first.")}</p>
      <div class="row">${ew.map(([_,x,w])=>`<button class="chip ${_===r?"cur":""}" data-theme="${_}"><i class="chip-dot" style="background:linear-gradient(135deg,${w.split(",")[0]},${w.split(",")[1]})"></i>${g(x)}</button>`).join("")}</div>
      <label class="muted small" style="display:block;margin-top:10px">${g("Open at start")}
        <select id="st-start" class="start-sel">${a.map(_=>`<option value="${_}" ${_===o?"selected":""}>${_==="home"?g("Home screen"):g(window.__omni.APPS[_].nameKey)}</option>`).join("")}</select></label>
      <h3>${g("Interface")}</h3>
      <p class="muted small">${g("Desktop mode has movable windows, a Start menu and keyboard shortcuts. Phone mode has full-screen apps and an app switcher. CORTEX is a web OS in your browser, not a native operating system.")}</p>
      <div class="row">${[["auto","Auto"],["desktop","Desktop"],["phone","Phone"],["tv","TV"]].map(([_,x])=>`<button class="chip ${_===s?"cur":""}" data-ui="${_}">${g(x)}</button>`).join("")}</div>
      <p class="muted small">${g("Desktop style")}</p>
      <div class="row">${[["classic","Classic"],["orbit","Orbit"],["lanes","Lanes"],["deck","Deck"],["mosaic","Mosaic"],["carousel","Carousel"],["panels","Panels"]].map(([_,x])=>`<button class="chip ${_===D.get("deskMode","classic")?"cur":""}" data-dk="${_}">${g(x)}</button>`).join("")}</div>
      <p class="muted small">${g("Orbit: floating cards on an endless canvas. Lanes: windows in horizontal lanes. Deck: a hand of cards. Applies in desktop mode.")}</p>
      <p class="muted small">${g("Shortcuts: Ctrl+K Start and search, Alt+W close window, Alt+Q next window, double-click a title bar to maximize.")}</p>
      ${Re()?`<button class="ghost" id="st-homeapp">${g("Set CORTEX as the default home app")}</button>
        <p class="muted small">${Zr()?g("CORTEX is running as a launcher shell."):g("Opens Android settings so you can choose CORTEX as the home app.")}</p>`:""}
      <h3>${g("Apps layout")}</h3>
      <p class="muted small">${g("Choose how your phone apps are arranged on the home screen.")}</p>
      <div class="row">${[["all","All apps on home"],["picked","Only my picked apps"],["drawer","Drawer only"]].map(([_,x])=>`<button class="chip ${_===D.get("appsLayout","all")?"cur":""}" data-al="${_}">${g(x)}</button>`).join("")}</div>
      <p class="muted small">${g("Dock position")}</p>
      <div class="row">${[["bottom","Bottom"],["top","Top"]].map(([_,x])=>`<button class="chip ${_===D.get("dockPos","bottom")?"cur":""}" data-dp="${_}">${g(x)}</button>`).join("")}</div>
      <h3>${g("Home scroll")}</h3>
      <p class="muted small">${g("Scroll your apps up and down, or swipe sideways between pages.")}</p>
      <div class="row">${[["vertical","Vertical"],["pages","Horizontal pages"]].map(([_,x])=>`<button class="chip ${_===D.get("homeScroll","vertical")?"cur":""}" data-hsc="${_}">${g(x)}</button>`).join("")}</div>
      <p class="muted small">${g("Page effect")}</p>
      <div class="row">${ih.map(([_,x])=>`<button class="chip ${_===D.get("pageEffect","slide")?"cur":""}" data-pe="${_}">${g(x)}</button>`).join("")}</div>
      <p class="muted small">${g("Icon size")}</p>
      <div class="row">${[["s","Small"],["m","Medium"],["l","Large"]].map(([_,x])=>`<button class="chip ${_===D.get("pgSize","m")?"cur":""}" data-pgz="${_}">${g(x)}</button>`).join("")}</div>
      <p class="muted small">${g("Columns")}</p>
      <div class="row">${[3,4,5,6].map(_=>`<button class="chip ${_===D.get("pgCols",4)?"cur":""}" data-pgc="${_}">${_}</button>`).join("")}</div>
      <p class="muted small">${g("Rows per page")}</p>
      <div class="row">${["auto",4,5,6,7,8].map(_=>`<button class="chip ${String(_)===String(D.get("pgRows","auto"))?"cur":""}" data-pgr="${_}">${_==="auto"?g("Auto (fill screen)"):_}</button>`).join("")}</div>
      <p class="muted small">${g("Changing backgrounds")}</p>
      <div class="row">${[["same","Off"],["perpage","Different on each page"],["custom","My choice per page"],["auto","Slideshow"]].map(([_,x])=>`<button class="chip ${_===D.get("pageWall","same")?"cur":""}" data-pw="${_}">${g(x)}</button>`).join("")}</div>
      <div class="row">${[8,15,30,60].map(_=>`<button class="chip ${_===D.get("pageWallSec",15)?"cur":""}" data-ps="${_}">${_} ${g("sec")}</button>`).join("")}</div>
      <h3>${g("My photos as wallpaper")}</h3>
      <p class="muted small">${g("Pick photos from your phone gallery. They stay on this device. Tap a photo to adjust it and choose where to use it.")}</p>
      <div class="row">${Pi().map(_=>`<span class="mw"><button class="wall-th ${Nn===_.id?"cur":""}" data-ph="${_.id}"></button></span>`).join("")}${Fi({id:"st-mywall",label:g("Add photos"),accept:"image/*",multiple:!0,icon:"plus"})}${window.OmniNative&&(window.OmniNative.pickImage||window.OmniNative.getSystemWallpaper)?`<button class="chip" id="ph-native">${g("Pick from gallery")}</button>`:""}</div>
      <div class="at-chips" id="ph-chips"></div>
      <div class="row"><input id="ph-url" class="ph-url" dir="ltr" placeholder="https://... ${g("image link")}"><button class="ghost small" id="ph-url-go">${g("Use link")}</button></div><p class="muted small" id="ph-msg"></p>
      ${Nn&&ur(Nn)?tw(ur(Nn)):""}
      <div class="row"><button class="ghost small" id="ph-reset">${g("Reset to default wallpaper")}</button>${Pi().length?`<button class="ghost small" id="ph-clear">${g("Delete all my photos")}</button>`:""}</div>
      <h3>${g("Pinned sites")}</h3>
      <p class="muted small">${g("Pinned sites appear as icons on your home screen. CORTEX cannot read the pins or bookmarks inside Chrome, Firefox or other browsers. Export your bookmarks from that browser and import the file here, paste links, or add a site by address.")}</p>
      <div class="row"><input id="ps-url" placeholder="${g("Site address, for example youm7.com")}" autocomplete="off"><button class="cta small" id="ps-add">${g("Pin")}</button></div>
      <div class="row">${Fi({id:"ps-file",label:g("Import bookmarks file"),accept:".html,.htm,.txt,text/html,text/plain"})}</div>
      <div class="at-chips" id="ps-chips"></div>
      <textarea id="ps-paste" rows="3" placeholder="${g("Or paste links here, one per line")}"></textarea>
      <div class="row"><button class="ghost small" id="ps-imp">${g("Import pasted links")}</button> <span class="muted small" id="ps-msg"></span></div>
      <div class="ps-list">${wn().map((_,x)=>`<div class="ps-it"><b></b><span class="mono small"></span><u data-pr="${x}">\u2715</u></div>`).join("")}</div>
      <h3>${g("Volume panel")}</h3>
      <p class="muted small">${g("The look of the panel that appears when you change the volume. It follows the home screen style.")}</p>
      <div class="row">${[["pill","Pill"],["side","Side bar"],["ring","Ring"]].map(([_,x])=>`<button class="chip ${_===D.get("volstyle","pill")?"cur":""}" data-vs="${_}">${g(x)}</button>`).join("")}<button class="ghost small" id="st-volprev">${g("Preview")}</button></div>
      <h3>${g("Accent color")}</h3>
      <div class="row">${yp.map(_=>`<button class="swatch ${_===e?"cur":""}" style="--sw:${_}" data-c="${_}"></button>`).join("")}</div>
      <h3>${g("Wallpaper")}</h3>
      <div class="row"><button class="chip ${i==="aurora"||!_n(i)?"cur":""}" data-w="aurora">${g("Theme default")}</button></div>
      ${[...new Set(Ii.map(_=>_[2]))].map(_=>`<div class="wall-cat">${g(_)}</div><div class="wall-grid">${Ii.filter(x=>x[2]===_).map(([x,w])=>`<button class="wall-th ${x===i?"cur":""}" data-w="${x}"><span>${g(w)}</span></button>`).join("")}</div>`).join("")}
      <h3>${g("Icon shape")}</h3>
      <div class="row">${[["auto","Theme default"],["circle","Circle"],["squircle","Squircle"],["square","Square"],["leaf","Leaf"],["hex","Hexagon"]].map(([_,x])=>`<button class="chip ${_===D.get("iconShape","auto")?"cur":""}" data-is="${_}">${g(x)}</button>`).join("")}</div>
      <h3>${g("TV hero panel")}</h3>
      <div class="row">${[["gradient","Gradient"],["pitch","Match night pitch"],["arena","Arena (red and white)"],["victory","Victory rays"],["nebula","Nebula"],["city-night","City night"],["mount-dusk","Mountains dusk"]].map(([_,x])=>`<button class="chip ${_===D.get("heroStyle","gradient")?"cur":""}" data-hs="${_}">${g(x)}</button>`).join("")}</div>
      <h3>${g("App")}</h3>
      <p class="muted small">${g("CORTEX works offline: the apps you opened and your language stay available without a connection.")}</p>
      <button class="ghost" id="st-install" ${_p()?"":"disabled"}>${g("Install as an app")}</button>
      <p class="muted small" id="st-install-note">${nw()}</p>
      <h3>${g("Permissions")}</h3>
      <div id="st-perms"></div>
      <h3>${g("Favorite apps")}</h3>
      <div class="fav-edit">
        ${Object.entries(window.__omni.APPS).map(([_,x])=>`
          <label class="fav-row"><input type="checkbox" data-fav="${_}" ${l.includes(_)?"checked":""}> ${Gt(_,"mini")} ${g(x.nameKey)}</label>
        `).join("")}
      </div>
      ${Fn().length?`<h3>${g("Hidden apps")}</h3>
      <p class="muted small">${g("These apps were removed from the home screen. They are still in the app list and in search.")}</p>
      <div class="row">${Fn().map(_=>window.__omni.APPS[_]?`<button class="chip" data-showapp="${_}">${g(window.__omni.APPS[_].nameKey)} \xB7 ${g("Restore")}</button>`:"").join("")}</div>`:""}
      <h3>${g("Lock screen")}</h3>
      <p class="muted small">${g("Show the lock screen when the app starts.")}</p>
      <label class="fav-row"><input type="checkbox" id="st-lock" ${kd()?"checked":""}> ${g("Lock screen")}</label>
      <button class="ghost small" id="st-lock-now">${g("Lock now")}</button>
      <h3>${g("Account")}</h3>
      <p class="muted small">${g("Sign in to your AETHON account.")}</p>
      <button class="cta small" id="st-signin">${g("Sign in")}</button>
      <h3>${g("Data")}</h3>
      <p class="muted small">${g("All CORTEX data in this build is stored in this browser only.")}</p>
      <button class="danger" id="st-reset">${g("Erase all local CORTEX data")}</button>
    </div>`,hp(n.querySelector("#st-perms"));{let _=n.querySelector("#st-lock");_&&(_.onchange=()=>D.set("lockScreen",_.checked));let x=n.querySelector("#st-lock-now");x&&(x.onclick=()=>window.__omniLock&&window.__omniLock())}{let _=n.querySelector("#st-signin");_&&(_.onclick=()=>{try{window.AethonAuth.open()}catch{}})}n.querySelector("#st-lang").onclick=()=>{document.getElementById("lang-modal").hidden=!1},n.querySelectorAll("[data-theme]").forEach(_=>_.onclick=()=>{D.set("theme",_.dataset.theme),D.set("accent",""),document.dispatchEvent(new CustomEvent("omni:theme")),t()}),n.querySelectorAll("[data-al]").forEach(_=>_.onclick=()=>{D.set("appsLayout",_.dataset.al),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),t()}),n.querySelectorAll("[data-dp]").forEach(_=>_.onclick=()=>{D.set("dockPos",_.dataset.dp),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),t()}),n.querySelectorAll("[data-vs]").forEach(_=>_.onclick=()=>{D.set("volstyle",_.dataset.vs),t(),Promise.resolve().then(()=>(Da(),Hd)).then(x=>x.showVolume(.6))}),n.querySelector("#st-volprev").onclick=()=>Promise.resolve().then(()=>(Da(),Hd)).then(_=>_.showVolume(.6)),n.querySelectorAll("[data-dk]").forEach(_=>_.onclick=()=>{D.set("deskMode",_.dataset.dk),document.dispatchEvent(new CustomEvent("omni:ui"))}),n.querySelectorAll("[data-ui]").forEach(_=>_.onclick=()=>{D.set("uiMode",_.dataset.ui),document.dispatchEvent(new CustomEvent("omni:ui"))});let c=n.querySelector("#st-homeapp");c&&(c.onclick=()=>lr()),n.querySelector("#st-start").onchange=_=>D.set("startApp",_.target.value),n.querySelectorAll(".swatch").forEach(_=>_.onclick=()=>{D.set("accent",_.dataset.c),document.dispatchEvent(new CustomEvent("omni:accent")),t()}),n.querySelectorAll(".wall-th").forEach(_=>{_.style.background=_n(_.dataset.w)});let d=(_,x,w)=>{D.set(_,x),document.dispatchEvent(new CustomEvent(w?"omni:ui":"omni:wallpaper",{detail:{keep:!0}})),t()};n.querySelectorAll("[data-hsc]").forEach(_=>_.onclick=()=>d("homeScroll",_.dataset.hsc,!0)),n.querySelectorAll("[data-pe]").forEach(_=>_.onclick=()=>d("pageEffect",_.dataset.pe,!0)),n.querySelectorAll("[data-pgz]").forEach(_=>_.onclick=()=>d("pgSize",_.dataset.pgz,!0)),n.querySelectorAll("[data-pgc]").forEach(_=>_.onclick=()=>d("pgCols",+_.dataset.pgc,!0)),n.querySelectorAll("[data-pgr]").forEach(_=>_.onclick=()=>d("pgRows",_.dataset.pgr==="auto"?"auto":+_.dataset.pgr,!0)),n.querySelectorAll("[data-pw]").forEach(_=>_.onclick=()=>d("pageWall",_.dataset.pw,!0)),n.querySelectorAll("[data-ps]").forEach(_=>_.onclick=()=>d("pageWallSec",+_.dataset.ps,!0)),n.querySelectorAll(".wall-th[data-ph]").forEach(_=>{let x=ur(_.dataset.ph);x&&(_.style.background=`url("${x.url}") center/cover`),_.onclick=()=>{Nn=Nn===+_.dataset.ph?null:+_.dataset.ph,t()}});let u=ur(Nn),h=()=>document.dispatchEvent(new CustomEvent("omni:wallpaper")),p=n.querySelector("#ph-prev"),f=()=>{p&&u&&(p.style.background=Q_(u))};f(),n.querySelectorAll("[data-fit]").forEach(_=>_.onclick=async()=>{await al(u.id,{fit:_.dataset.fit}),h(),t()}),["zoom","x","y"].forEach(_=>{let x=n.querySelector("#ph-"+_);x&&(x.oninput=()=>{u[_]=+x.value,f(),D.get("wallpaper","")==="my:"+u.id&&h()},x.onchange=()=>al(u.id,{[_]:+x.value}))});let y=n.querySelector("#ph-home");y&&(y.onclick=()=>{D.set("wallpaper","my:"+u.id),h(),t()}),n.querySelectorAll("[data-pp]").forEach(_=>_.onclick=()=>{let x=D.get("pageWallMap",{})||{},w=_.dataset.pp;x[w]==="my:"+u.id?delete x[w]:x[w]="my:"+u.id,D.set("pageWallMap",x),D.get("pageWall","same")!=="custom"&&D.set("pageWall","custom"),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),t()});let m=n.querySelector("#ph-del");m&&(m.onclick=async()=>{await ll(u.id),Nn=null,h(),t()}),n.querySelector("#ph-reset").onclick=()=>{D.set("wallpaper","aurora"),D.set("pageWall","same"),D.set("pageWallMap",{}),h(),document.dispatchEvent(new CustomEvent("omni:ui",{detail:{keep:!0}})),t()};let v=n.querySelector("#ph-clear");v&&(v.onclick=async()=>{await Wu(),Nn=null,h(),t()});let b=n.querySelector("#st-mywall"),M=_=>{let x=n.querySelector("#ph-msg");x&&(x.textContent=_)},S=async _=>{let x=null,w=0;for(let L of _)try{x=await Vu(L)}catch{w++}x&&(Nn=x.id,D.set("wallpaper","my:"+x.id),h()),t(),Bi(n.querySelector("#ph-chips"),_),w&&!x&&setTimeout(()=>M(g("Could not read that image.")),0)};b&&(b.onchange=()=>S([...b.files]));let C=n.querySelector("#ph-url-go");C&&(C.onclick=async()=>{let _=n.querySelector("#ph-url").value.trim();if(!/^https:\/\//i.test(_)){M(g("Use a full https link to an image."));return}try{let x=await fetch(_);if(!x.ok)throw 0;let w=await x.blob();if(!/^image\//.test(w.type))throw 0;await S([new File([w],"link.jpg",{type:w.type})])}catch{M(g("That link could not be loaded as an image. Download the picture and use Add photos instead."))}});let E=n.querySelector("#ph-native");E&&(E.onclick=()=>{window.__omniImage=(_,x)=>{try{let w=atob(_),L=new Uint8Array(w.length);for(let U=0;U<w.length;U++)L[U]=w.charCodeAt(U);S([new File([L],"photo.jpg",{type:x||"image/jpeg"})])}catch{M(g("Could not read that image."))}};try{window.OmniNative.pickImage?window.OmniNative.pickImage():window.__omniImage(window.OmniNative.getSystemWallpaper(),"image/jpeg")}catch{M(g("Could not read that image."))}});let A=_=>{let x=n.querySelector("#ps-msg");x&&(x.textContent=_+" "+g("sites pinned"))};n.querySelectorAll(".ps-it").forEach((_,x)=>{let w=wn()[x];_.querySelector("b").textContent=w.name,_.querySelector("span").textContent=w.url}),n.querySelectorAll("[data-pr]").forEach(_=>_.onclick=()=>{Di(wn()[+_.dataset.pr].url),t()}),n.querySelector("#ps-add").onclick=()=>{ki(n.querySelector("#ps-url").value)?t():A(0)},n.querySelector("#ps-imp").onclick=()=>{let _=vl(n.querySelector("#ps-paste").value);t(),setTimeout(()=>A(_),0)},n.querySelector("#ps-file").onchange=_=>{let x=_.target.files[0];if(!x)return;let w=new FileReader;w.onload=()=>{let L=vl(String(w.result));t(),Bi(n.querySelector("#ps-chips"),[x]),setTimeout(()=>A(L),0)},w.readAsText(x)},n.querySelectorAll("[data-is]").forEach(_=>_.onclick=()=>{D.set("iconShape",_.dataset.is),document.dispatchEvent(new CustomEvent("omni:wallpaper")),t()}),n.querySelectorAll("[data-hs]").forEach(_=>_.onclick=()=>{D.set("heroStyle",_.dataset.hs),t()}),n.querySelectorAll(".wallpick, [data-w]").forEach(_=>_.onclick=()=>{D.set("wallpaper",_.dataset.w),document.dispatchEvent(new CustomEvent("omni:wallpaper")),t()}),n.querySelectorAll("[data-showapp]").forEach(_=>_.onclick=()=>{mr(_.dataset.showapp),t()}),n.querySelectorAll("[data-fav]").forEach(_=>_.onchange=()=>{let x=[...n.querySelectorAll("[data-fav]:checked")].map(w=>w.dataset.fav);D.set("favApps",x.length?x:["browser"])}),n.querySelector("#st-install").onclick=async()=>{let _=window.__omni.installPrompt;_&&(_.prompt(),await _.userChoice.catch(()=>null),window.__omni.installPrompt=null,t())},n.querySelector("#st-reset").onclick=()=>{confirm(g("Erase every local world, file, identity and setting?"))&&(Object.keys(localStorage).filter(_=>_.startsWith("omni.")).forEach(_=>localStorage.removeItem(_)),location.reload())}};return t(),t}function _p(){return!!window.__omni.installPrompt}function nw(){return D.get("pwaInstalled",!1)?g("Installed on this device."):_p()?g("Your browser can install CORTEX to the home screen."):g("Install is offered by the browser when it is ready; on most phones: browser menu, then Add to Home screen.")}Wt();jt();var iw="omni-tv";function bp(){return new Promise((n,t)=>{let e=indexedDB.open(iw,1);e.onupgradeneeded=()=>e.result.createObjectStore("kv"),e.onsuccess=()=>n(e.result),e.onerror=()=>t(e.error)})}async function sw(n){try{let t=await bp();return await new Promise(e=>{let i=t.transaction("kv").objectStore("kv").get(n);i.onsuccess=()=>e(i.result),i.onerror=()=>e(null)})}catch{return null}}async function wp(n,t){try{let e=await bp();await new Promise(i=>{let s=e.transaction("kv","readwrite");s.objectStore("kv").put(t,n),s.oncomplete=i,s.onerror=i})}catch{}}function rw(n){n=String(n||"").replace(/^\uFEFF/,"");let t=[],e=n.trim();if(e[0]==="["||e[0]==="{")try{let r=JSON.parse(e);return Array.isArray(r)||(r=r.channels||r.items||[]),r.forEach(o=>{let a=o.url||o.stream||o.link;a&&t.push({n:String(o.name||o.title||a),u:String(a),g:String(o.group||o.category||""),l:String(o.logo||o.icon||"")})}),t}catch{}let i=null,s="";for(let r of n.split(/\r?\n/)){let o=r.trim();if(o)if(o.startsWith("#EXTINF")){let a=o.includes(",")?o.slice(o.lastIndexOf(",")+1).trim():"",l=c=>{let d=o.match(new RegExp(c+'="([^"]*)"',"i"));return d?d[1]:""};i={n:a||l("tvg-name")||"",g:l("group-title")||s,l:l("tvg-logo")}}else if(o.startsWith("#EXTGRP:"))s=o.slice(8).trim(),i&&(i.g=i.g||s);else{if(o[0]==="#")continue;if(/^[a-z][a-z0-9+.-]*:\/\//i.test(o))t.push({n:i&&i.n||o.split("/").pop().slice(0,40)||o,u:o,g:i&&i.g||"",l:i&&i.l||""}),i=null;else if(o.includes(",")&&/https?:\/\//i.test(o)){let a=o.indexOf(","),l=o.slice(0,a),c=o.slice(a+1),[d,u]=/^https?:/i.test(l)?[c,l]:[l,c];t.push({n:d.trim(),u:u.trim(),g:"",l:""})}}}return t}var $d=null;function ow(){return window.Hls?Promise.resolve(window.Hls):($d||($d=new Promise((n,t)=>{let e=document.createElement("script");e.src="/hls.min.js",e.onload=()=>n(window.Hls),e.onerror=t,document.head.appendChild(e)})),$d)}function Sp(n){let t=[],e="all",i="",s=150,r=null,o=()=>new Set(D.get("tvfav",[])),a=b=>{let M=o();M.has(b)?M.delete(b):M.add(b),D.set("tvfav",[...M])},l=()=>{let b=new Map;return t.forEach(M=>b.set(M.g||g("Other"),(b.get(M.g||g("Other"))||0)+1)),[...b.entries()]},c=()=>{let b=o(),M=i.trim().toLowerCase();return t.filter(S=>(e==="all"||(e==="fav"?b.has(S.u):(S.g||g("Other"))===e))&&(!M||S.n.toLowerCase().includes(M)))};async function d(b,M){let S=rw(b);if(!S.length){u(g("No channels found in this file."));return}t=S,await wp("channels",S),await wp("name",M||""),D.set("tvname",M||""),e="all",s=150,h()}function u(b){let M=n.querySelector(".tv-msg");M&&(M.textContent=b)}function h(){let b=o(),M=c(),S=l();n.innerHTML=`<div class="iptv">
      <div class="ip-top"><b>${g("TV")}</b><span class="muted small tv-name">${D.get("tvname","")||""}</span></div>
      <div class="ip-top ip-tools"><input class="ip-q" placeholder="${g("Search channels")}" autocomplete="off"></div>
      <div class="ip-top ip-acts">${Fi({id:"ip-file",label:g("Import"),accept:".m3u,.m3u8,.txt,.json,audio/x-mpegurl,application/vnd.apple.mpegurl",title:g("Import playlist")})}<button class="ghost small" id="ip-url">${g("From link")}</button><button class="ghost small" id="ip-paste">${g("Paste text")}</button></div>
      <div class="at-chips" id="ip-chips"></div>
      <div class="tv-msg muted small"></div>
      ${t.length?`<div class="ip-body">
        <div class="ip-cats"><button class="ip-cat ${e==="all"?"cur":""}" data-cat="all">${g("All channels")} <i>${t.length}</i></button>
          <button class="ip-cat ${e==="fav"?"cur":""}" data-cat="fav">\u2605 ${g("Favorites")} <i>${b.size}</i></button>
          ${S.map(([C,E])=>`<button class="ip-cat ${e===C?"cur":""}" data-g="${encodeURIComponent(C)}"><span class="ip-gn"></span> <i>${E}</i></button>`).join("")}</div>
        <div class="ip-list">${M.slice(0,s).map((C,E)=>`<button class="ip-ch" data-i="${E}"><span class="ip-no">${t.indexOf(C)+1}</span><img class="ip-logo" alt="" loading="lazy"><b class="ip-n"></b>${b.has(C.u)?'<span class="ip-star">\u2605</span>':""}</button>`).join("")||`<p class="muted pad">${g("No channels here.")}</p>`}
          ${M.length>s?`<button class="ghost ip-more">${g("Show more")} (${M.length-s})</button>`:""}</div></div>`:`<div class="ip-empty"><h2>${g("Add your channels")}</h2>
          <p class="muted">${g("TV plays your own playlist (M3U, M3U8 or JSON). CORTEX does not provide any channels. Import a file, paste a link, or paste the playlist text.")}</p>
          <div class="ip-bundled"></div></div>`}
    </div>`,n.querySelector(".ip-q").value=i,n.querySelector(".ip-q").oninput=C=>{i=C.target.value,s=150,p()},n.querySelector("#ip-file").onchange=C=>{let E=C.target.files[0];if(!E)return;let A=new FileReader;A.onload=async()=>{await d(A.result,E.name),Bi(n.querySelector("#ip-chips"),[E])},A.readAsText(E)},n.querySelector("#ip-url").onclick=async()=>{let C=prompt(g("Playlist link (https://...)"));if(C)try{let E=await fetch(C);if(!E.ok)throw 0;d(await E.text(),C)}catch{u(g("Could not load this link (blocked or offline). Import the file instead."))}},n.querySelector("#ip-paste").onclick=()=>{let C=prompt(g("Paste the playlist text"));C&&d(C,g("Pasted playlist"))},f(M,S),t.length||y()}function p(){h();let b=n.querySelector(".ip-q");b.focus(),b.setSelectionRange(b.value.length,b.value.length)}function f(b,M){n.querySelectorAll("[data-cat]").forEach(C=>C.onclick=()=>{e=C.dataset.cat,s=150,h()}),n.querySelectorAll("[data-g]").forEach(C=>{let E=decodeURIComponent(C.dataset.g);C.querySelector(".ip-gn").textContent=E,C.onclick=()=>{e=E,s=150,h()}}),n.querySelectorAll(".ip-ch").forEach(C=>{let E=b[+C.dataset.i];C.querySelector(".ip-n").textContent=E.n;let A=C.querySelector("img");E.l&&/^https?:/i.test(E.l)?(A.src=E.l,A.onerror=()=>A.remove()):A.remove(),C.onclick=()=>m(b,+C.dataset.i)});let S=n.querySelector(".ip-more");S&&(S.onclick=()=>{s+=300,h()})}async function y(){try{let b=await fetch("/playlists/index.json",{cache:"no-store"});if(!b.ok)return;let M=await b.json(),S=n.querySelector(".ip-bundled");if(!S||!Array.isArray(M)||!M.length)return;S.innerHTML=`<h3>${g("Included with this install")}</h3>`+M.map((C,E)=>`<button class="cta" data-b="${E}"></button>`).join(" "),S.querySelectorAll("[data-b]").forEach(C=>{let E=M[+C.dataset.b];C.textContent=E.name||E.file,C.onclick=async()=>{let A=await fetch("/playlists/"+E.file);d(await A.text(),E.name||E.file)}})}catch{}}function m(b,M){v();let S=document.createElement("div");S.className="ip-player",S.innerHTML=`<video playsinline autoplay></video><div class="ip-hud"><div class="ip-info"><b class="ip-pn"></b><span class="ip-pg muted"></span><span class="ip-st muted"></span></div>
      <div class="ip-ctl"><button class="ghost" data-a="prev">\u25B2 ${g("Prev")}</button><button class="ghost" data-a="next">\u25BC ${g("Next")}</button><button class="ghost" data-a="fav">\u2605</button><button class="ghost" data-a="full">\u26F6</button><button class="ghost" data-a="x">\u2715</button></div></div><div class="ip-num" hidden></div>`,n.appendChild(S);let C=S.querySelector("video"),E=S.querySelector(".ip-hud"),A=S.querySelector(".ip-num"),_=null,x="",w=null,L=null,U=M,O=()=>{E.classList.add("on"),clearTimeout(_),_=setTimeout(()=>E.classList.remove("on"),3500)},F=G=>{S.querySelector(".ip-st").textContent=G||""},P=async G=>{U=(G+b.length)%b.length;let I=b[U];S.querySelector(".ip-pn").textContent=t.indexOf(I)+1+"  "+I.n,S.querySelector(".ip-pg").textContent=I.g||"",D.set("tvlast",I.u),F(g("Loading...")),O(),L&&(L.destroy(),L=null);let J=/\.m3u8(\?|$)/i.test(I.u);try{if(J&&!C.canPlayType("application/vnd.apple.mpegurl")){let Z=await ow();Z&&Z.isSupported()?(L=new Z({lowLatencyMode:!0}),L.on(Z.Events.ERROR,(j,Y)=>{Y.fatal&&F(g("Stream failed. Press next."))}),L.loadSource(I.u),L.attachMedia(C)):C.src=I.u}else C.src=I.u;await C.play()}catch{F(g("Cannot play this stream."))}};C.onplaying=()=>F(""),C.onwaiting=()=>F(g("Buffering...")),C.onerror=()=>F(g("Stream failed. Press next.")),S.onclick=G=>{let I=G.target.closest("[data-a]");if(!I){E.classList.contains("on")?E.classList.remove("on"):O();return}let J=I.dataset.a;O(),J==="next"?P(U+1):J==="prev"?P(U-1):J==="x"?v():J==="fav"?a(b[U].u):J==="full"&&(S.requestFullscreen?S.requestFullscreen():C.webkitEnterFullscreen&&C.webkitEnterFullscreen())};let B=G=>{if(!S.isConnected)return document.removeEventListener("keydown",B,!0);let I=G.key,J=!0;if(I==="ArrowUp"||I==="ChannelUp"||I==="PageUp")P(U+1);else if(I==="ArrowDown"||I==="ChannelDown"||I==="PageDown")P(U-1);else if(I==="Enter"||I===" ")E.classList.contains("on")?document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.a?document.activeElement.click():E.classList.remove("on"):O();else if(I==="ArrowLeft"||I==="ArrowRight"){O();let Z=[...S.querySelectorAll("[data-a]")],j=Z.indexOf(document.activeElement),Y=j<0?0:(j+(I==="ArrowRight"?1:-1)+Z.length)%Z.length;Z[Y].focus()}else I==="Escape"||I==="Backspace"||I==="BrowserBack"||I==="GoBack"?v():I==="f"||I==="F"?(a(b[U].u),O()):/^\d$/.test(I)?(x+=I,A.hidden=!1,A.textContent=x,clearTimeout(w),w=setTimeout(()=>{let Z=+x-1;x="",A.hidden=!0;let j=b.findIndex(Y=>t.indexOf(Y)===Z);j>=0&&P(j)},1400)):J=!1;J&&(G.preventDefault(),G.stopImmediatePropagation())};document.addEventListener("keydown",B,!0),r={el:S,v:C,close(){document.removeEventListener("keydown",B,!0),L&&L.destroy();try{C.pause(),C.removeAttribute("src"),C.load()}catch{}S.remove(),document.fullscreenElement&&document.exitFullscreen().catch(()=>{})}},P(M)}function v(){r&&(r.close(),r=null,h())}return(async()=>{let b=await sw("channels");Array.isArray(b)&&b.length&&(t=b),h()})(),h}Wt();jt();Wt();jt();function aw(n){let t=()=>{let e=D.get("calcHist",[]);n.innerHTML=`
    <div class="pad calc">
      <div class="calc-hist" id="calc-hist">${e.length?e.slice(0,3).map(f=>`<button class="calc-h" data-h="${f.r}"><span>${f.e}</span> = <b>${f.r}</b></button>`).join(""):""}</div>
      <div class="calc-display" id="calc-out" dir="ltr">0</div>
      <div class="calc-pre muted small" id="calc-pre" dir="ltr">&nbsp;</div>
      <div class="calc-grid">
        ${["C","(",")","\xF7","7","8","9","\xD7","4","5","6","\u2212","1","2","3","+","\xB1","0",".","\u232B","%"].map(f=>`<button class="calc-key${"\xF7\xD7\u2212+".includes(f)?" op":""}" data-k="${f}">${f}</button>`).join("")}
        <button class="calc-key eq" data-k="=">=</button>
      </div>
      <div class="row calc-tools"><button class="ghost small" id="calc-copy">${g("Copy result")}</button><button class="ghost small" id="calc-clear-h">${g("Clear history")}</button></div>
    </div>`;let i=n.querySelector("#calc-out"),s=n.querySelector("#calc-pre"),r="",o="",a=f=>f.replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-").replace(/(\d+\.?\d*)%/g,"($1/100)"),l=f=>{let y=f.match(/(\d+\.?\d*)|[+\-*/()]/g);if(!y)throw 0;let m=0,v=()=>y[m],b=()=>{let E=M();for(;v()==="*"||v()==="/";){let A=y[m++],_=M();E=A==="*"?E*_:E/_}return E},M=()=>{if(v()==="("){m++;let A=S();return v()===")"&&m++,A}if(v()==="-")return m++,-M();let E=y[m++];if(E===void 0||isNaN(+E))throw 0;return+E},S=()=>{let E=b();for(;v()==="+"||v()==="-";){let A=y[m++],_=b();E=A==="+"?E+_:E-_}return E},C=S();if(m!==y.length||!isFinite(C))throw 0;return Math.round(C*1e10)/1e10},c=()=>{i.textContent=r||"0";let f="\xA0";if(r&&/[+\-*/×÷−%]/.test(r.slice(1)))try{f="= "+l(a(r))}catch{}s.textContent=f},d=f=>{if(f==="C")r="";else if(f==="\u232B")r=r.slice(0,-1);else if(f==="\xB1")r=r.startsWith("\u2212")?r.slice(1):r&&"\u2212"+r;else if(f==="="){if(!r)return;try{let y=String(l(a(r))),m=D.get("calcHist",[]);m.unshift({e:r,r:y}),D.set("calcHist",m.slice(0,20)),o=y,r=y,u();return}catch{r="",i.textContent=g("Error"),s.textContent="\xA0";return}}else r+=f;c()},u=()=>{let f=D.get("calcHist",[]);n.querySelector("#calc-hist").innerHTML=f.slice(0,3).map(y=>`<button class="calc-h" data-h="${y.r}"><span>${y.e}</span> = <b>${y.r}</b></button>`).join(""),h(),c()},h=()=>n.querySelectorAll(".calc-h").forEach(f=>f.onclick=()=>{r=f.dataset.h,c()});n.querySelectorAll(".calc-key").forEach(f=>f.onclick=()=>d(f.dataset.k)),h(),n.querySelector("#calc-copy").onclick=()=>{try{navigator.clipboard.writeText(r||o||"0")}catch{}},n.querySelector("#calc-clear-h").onclick=()=>{D.set("calcHist",[]),u()};let p=f=>{if(!n.isConnected)return document.removeEventListener("keydown",p);if(f.target&&/INPUT|TEXTAREA/.test(f.target.tagName))return;let m={"*":"\xD7","/":"\xF7","-":"\u2212",Enter:"=",Backspace:"\u232B",Escape:"C"}[f.key]||f.key;(/^[0-9+().%]$/.test(m)||["\xD7","\xF7","\u2212","=","\u232B","C"].includes(m))&&(f.preventDefault(),d(m))};document.addEventListener("keydown",p),c()};return t(),t}var Ua=n=>String(n).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");function lw(n){let t="",e=-1,i=()=>{let s=D.get("notes",[]).map(c=>({...c,text:String(c.text).replace(/&lt;/g,"<").replace(/&amp;/g,"&")})),r=s.map((c,d)=>d).filter(c=>!t||s[c].text.toLowerCase().includes(t.toLowerCase())).sort((c,d)=>(s[d].pin?1:0)-(s[c].pin?1:0));n.innerHTML=`
    <div class="pad notes">
      <div class="row"><input id="note-new" maxlength="500" placeholder="${g("Write a note...")}"><button class="cta small" id="note-add">${g("Add")}</button></div>
      ${s.length>3?`<input id="note-q" class="note-q" value="${Ua(t)}" placeholder="${g("Search notes")}">`:""}
      <div class="note-list">
        ${r.map(c=>{let d=s[c];return e===c?`<div class="note-item"><textarea id="note-ed" maxlength="500" rows="3">${Ua(d.text)}</textarea><div class="row"><button class="cta small" data-save="${c}">${g("Save")}</button><button class="ghost small" data-cancel="1">${g("Cancel")}</button></div></div>`:`<div class="note-item${d.pin?" pinned":""}"><p>${d.pin?"\u{1F4CC} ":""}${Ua(d.text)}</p><span class="np-time">${new Date(d.time).toLocaleDateString()}</span>
            <div class="row"><button class="ghost small" data-pin="${c}">${d.pin?g("Unpin"):g("Pin")}</button><button class="ghost small" data-edit="${c}">${g("Edit")}</button><button class="ghost small" data-copy="${c}">${g("Copy")}</button><button class="ghost small" data-del="${c}">${g("Delete")}</button></div></div>`}).join("")||`<p class="muted">${t?g("No matching notes."):g("No notes yet.")}</p>`}
      </div>
      <p class="muted small">${g("Notes are saved on this device only.")}</p>
    </div>`;let o=c=>{D.set("notes",c.slice(0,200)),i()},a=()=>{let c=n.querySelector("#note-new").value.trim();c&&o([{text:c,time:Date.now()},...s])};n.querySelector("#note-add").onclick=a,n.querySelector("#note-new").onkeydown=c=>{c.key==="Enter"&&a()};let l=n.querySelector("#note-q");l&&(l.oninput=()=>{t=l.value;let c=l.selectionStart;i();let d=n.querySelector("#note-q");d.focus(),d.setSelectionRange(c,c)}),n.querySelectorAll("[data-del]").forEach(c=>c.onclick=()=>{let d=s.slice();d.splice(+c.dataset.del,1),o(d)}),n.querySelectorAll("[data-pin]").forEach(c=>c.onclick=()=>{let d=s.slice();d[+c.dataset.pin]={...d[+c.dataset.pin],pin:!d[+c.dataset.pin].pin},o(d)}),n.querySelectorAll("[data-edit]").forEach(c=>c.onclick=()=>{e=+c.dataset.edit,i();let d=n.querySelector("#note-ed");d&&d.focus()}),n.querySelectorAll("[data-copy]").forEach(c=>c.onclick=()=>{try{navigator.clipboard.writeText(s[+c.dataset.copy].text),c.textContent=g("Copied")}catch{}}),n.querySelectorAll("[data-save]").forEach(c=>c.onclick=()=>{let d=n.querySelector("#note-ed").value.trim(),u=s.slice();d&&(u[+c.dataset.save]={...u[+c.dataset.save],text:d}),e=-1,o(u)}),n.querySelectorAll("[data-cancel]").forEach(c=>c.onclick=()=>{e=-1,i()})};return i(),i}var Na=[{nameKey:"Cairo",tz:"Africa/Cairo"},{nameKey:"London",tz:"Europe/London"},{nameKey:"New York",tz:"America/New_York"},{nameKey:"Dubai",tz:"Asia/Dubai"},{nameKey:"Tokyo",tz:"Asia/Tokyo"},{nameKey:"Riyadh",tz:"Asia/Riyadh"},{nameKey:"Istanbul",tz:"Europe/Istanbul"},{nameKey:"Paris",tz:"Europe/Paris"},{nameKey:"Berlin",tz:"Europe/Berlin"},{nameKey:"Moscow",tz:"Europe/Moscow"},{nameKey:"Mumbai",tz:"Asia/Kolkata"},{nameKey:"Singapore",tz:"Asia/Singapore"},{nameKey:"Beijing",tz:"Asia/Shanghai"},{nameKey:"Sydney",tz:"Australia/Sydney"},{nameKey:"Los Angeles",tz:"America/Los_Angeles"},{nameKey:"Sao Paulo",tz:"America/Sao_Paulo"},{nameKey:"Lagos",tz:"Africa/Lagos"},{nameKey:"Johannesburg",tz:"Africa/Johannesburg"}];function cw(n){let t=0,e=!1,i=()=>{let s=D.get("clockCities",[0,1,2,3,4]).filter(a=>Na[a]),r=D.get("clock24",!1);n.innerHTML=`
    <div class="pad">
      <div class="row"><button class="ghost small" id="ck-fmt">${r?g("24-hour"):g("12-hour")}</button><button class="cta small" id="ck-add">${e?g("Done"):g("Add city")}</button></div>
      <div class="clock-list">
        ${s.map(a=>{let l=Na[a];return`<div class="clock-row"><div><b>${g(l.nameKey)}</b><div class="muted small ck-sub" data-s="${a}"></div></div><span class="clock-time" data-i="${a}" dir="ltr">--:--</span>${e?`<button class="ghost small" data-rm="${a}">\u2715</button>`:""}</div>`}).join("")||`<p class="muted">${g("No cities. Tap Add city.")}</p>`}
      </div>
      ${e?`<div class="ck-pick">${Na.map((a,l)=>s.includes(l)?"":`<button class="ghost small" data-add="${l}">+ ${g(a.nameKey)}</button>`).join("")}</div>`:""}
    </div>`;let o=()=>{let a=new Date,l=-a.getTimezoneOffset();n.querySelectorAll(".clock-time").forEach(c=>{let d=Na[+c.dataset.i];try{c.textContent=a.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",hour12:!r,timeZone:d.tz});let u=n.querySelector(`.ck-sub[data-s="${c.dataset.i}"]`),p=new Intl.DateTimeFormat("en-US",{timeZone:d.tz,timeZoneName:"longOffset"}).formatToParts(a).find(v=>v.type==="timeZoneName").value.match(/([+-])(\d+)(?::(\d+))?/),f=p?(p[1]==="-"?-1:1)*(+p[2]*60+(+p[3]||0)):0,y=Math.round((f-l)/60*10)/10,m=a.toLocaleDateString([],{weekday:"short",timeZone:d.tz});u.textContent=`${m} \xB7 ${y===0?g("Same as you"):(y>0?"+":"")+y+"h"}`}catch{c.textContent="--:--"}})};o(),clearInterval(t),t=setInterval(()=>{if(!n.isConnected)return clearInterval(t);o()},1e4),n.querySelector("#ck-fmt").onclick=()=>{D.set("clock24",!r),i()},n.querySelector("#ck-add").onclick=()=>{e=!e,i()},n.querySelectorAll("[data-rm]").forEach(a=>a.onclick=()=>{D.set("clockCities",s.filter(l=>l!==+a.dataset.rm)),i()}),n.querySelectorAll("[data-add]").forEach(a=>a.onclick=()=>{D.set("clockCities",[...s,+a.dataset.add]),i()})};return i(),i}function dw(n){let t="sw",e={run:!1,base:0,start:0,laps:[]},i={run:!1,end:0,left:3e5},s=0,r=(a,l)=>{let c=Math.max(0,a)/1e3,d=Math.floor(c/60),u=c-d*60;return(Math.floor(d/60)>0?Math.floor(d/60)+":":"")+String(d%60).padStart(2,"0")+":"+(l?u.toFixed(2).padStart(5,"0"):String(Math.floor(u)).padStart(2,"0"))},o=()=>{n.innerHTML=`<div class="pad tm">
      <div class="row"><button class="${t==="sw"?"cta":"ghost"} small" data-m="sw">${g("Stopwatch")}</button><button class="${t==="cd"?"cta":"ghost"} small" data-m="cd">${g("Countdown")}</button></div>
      <div class="tm-big" id="tm-big" dir="ltr">0:00</div>
      ${t==="cd"?`<div class="row tm-presets">${[1,5,10,25].map(p=>`<button class="ghost small" data-p="${p}">${p} ${g("min")}</button>`).join("")}</div>`:""}
      <div class="row"><button class="cta" id="tm-go">${g("Start")}</button><button class="ghost" id="tm-rs">${t==="sw"?g("Lap"):g("Reset")}</button>${t==="sw"?`<button class="ghost" id="tm-clr">${g("Reset")}</button>`:""}</div>
      <div class="tm-laps" dir="ltr">${t==="sw"?e.laps.map((p,f)=>`<div class="tm-lap"><span>#${e.laps.length-f}</span><b>${r(p,!0)}</b></div>`).join(""):""}</div>
    </div>`;let a=n.querySelector("#tm-big"),l=n.querySelector("#tm-go"),c=()=>t==="sw"?e.base+(e.run?performance.now()-e.start:0):i.run?i.end-performance.now():i.left,d=()=>{if(!n.isConnected)return;let p=c();if(t==="cd"&&i.run&&p<=0){i.run=!1,i.left=0;try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch{}a.textContent=g("Time is up"),l.textContent=g("Start");return}a.textContent=r(p,t==="sw"),s=e.run||i.run?requestAnimationFrame(d):0},u=()=>{l.textContent=(t==="sw"?e.run:i.run)?g("Pause"):g("Start")};u(),a.textContent=r(c(),t==="sw"),(e.run||i.run)&&d(),n.querySelectorAll("[data-m]").forEach(p=>p.onclick=()=>{cancelAnimationFrame(s),t=p.dataset.m,o()}),n.querySelectorAll("[data-p]").forEach(p=>p.onclick=()=>{i={run:!1,end:0,left:+p.dataset.p*6e4},o()}),l.onclick=()=>{t==="sw"?e.run?(e.base+=performance.now()-e.start,e.run=!1):(e.start=performance.now(),e.run=!0):i.run?(i.left=i.end-performance.now(),i.run=!1):i.left>0&&(i.end=performance.now()+i.left,i.run=!0),cancelAnimationFrame(s),u(),d()},n.querySelector("#tm-rs").onclick=()=>{t==="sw"?e.run&&(e.laps.unshift(c()-e.laps.reduce((p,f)=>p+f,0)),o()):(i={run:!1,end:0,left:3e5},o())};let h=n.querySelector("#tm-clr");h&&(h.onclick=()=>{e={run:!1,base:0,start:0,laps:[]},o()})};return o(),o}var Mp={length:{m:1,km:1e3,cm:.01,mm:.001,mi:1609.344,ft:.3048,in:.0254,yd:.9144},mass:{kg:1,g:.001,mg:1e-6,lb:.45359237,oz:.028349523125},volume:{L:1,mL:.001,gal:3.785411784,cup:.2365882365},speed:{"m/s":1,"km/h":1/3.6,mph:.44704,kn:.514444},data:{B:1,KB:1024,MB:1048576,GB:1073741824,TB:1099511627776}};function uw(n){let t="length",e="m",i="km",s="1",r=()=>{if(t==="temp"){let d=parseFloat(s);if(isNaN(d))return"";let u=e==="C"?d:e==="F"?(d-32)*5/9:d-273.15,h=i==="C"?u:i==="F"?u*9/5+32:u+273.15;return String(Math.round(h*1e6)/1e6)}let l=parseFloat(s);if(isNaN(l))return"";let c=Mp[t];return String(Math.round(l*c[e]/c[i]*1e8)/1e8)},o=()=>t==="temp"?["C","F","K"]:Object.keys(Mp[t]),a=()=>{let l=o();n.innerHTML=`<div class="pad cv">
      <div class="cv-cats">${[["length",g("Length")],["mass",g("Mass")],["volume",g("Volume")],["speed",g("Speed")],["data",g("Data")],["temp",g("Temperature")]].map(([d,u])=>`<button class="${t===d?"cta":"ghost"} small" data-c="${d}">${u}</button>`).join("")}</div>
      <div class="cv-row"><input id="cv-v" type="number" inputmode="decimal" value="${s}" dir="ltr"><select id="cv-f">${l.map(d=>`<option${d===e?" selected":""}>${d}</option>`).join("")}</select></div>
      <div class="row"><button class="ghost small" id="cv-sw">\u21C5 ${g("Swap")}</button></div>
      <div class="cv-row"><output id="cv-o" class="cv-out" dir="ltr">${r()}</output><select id="cv-t">${l.map(d=>`<option${d===i?" selected":""}>${d}</option>`).join("")}</select></div>
    </div>`;let c=()=>{n.querySelector("#cv-o").textContent=r()};n.querySelector("#cv-v").oninput=d=>{s=d.target.value,c()},n.querySelector("#cv-f").onchange=d=>{e=d.target.value,c()},n.querySelector("#cv-t").onchange=d=>{i=d.target.value,c()},n.querySelector("#cv-sw").onclick=()=>{[e,i]=[i,e],a()},n.querySelectorAll("[data-c]").forEach(d=>d.onclick=()=>{t=d.dataset.c;let u=o();e=u[0],i=u[1],a()})};return a(),a}function hw(n){let t="all",e=()=>{let i=D.get("todos",[]),s=i.map((l,c)=>({...l,i:c})).filter(l=>t==="all"||(t==="done"?l.done:!l.done)),r=i.filter(l=>!l.done).length;n.innerHTML=`<div class="pad todo">
      <div class="row"><input id="td-new" maxlength="120" placeholder="${g("Add a task...")}"><button class="cta small" id="td-add">${g("Add")}</button></div>
      <div class="row td-f">${[["all",g("All")],["open",g("Open")],["done",g("Done")]].map(([l,c])=>`<button class="${t===l?"cta":"ghost"} small" data-f="${l}">${c}</button>`).join("")}<span class="muted small td-left">${r} ${g("open")}</span></div>
      <div class="note-list">${s.map(l=>`<div class="note-item td-item${l.done?" done":""}"><label><input type="checkbox" data-t="${l.i}"${l.done?" checked":""}> <span>${Ua(l.text)}</span></label><button class="ghost small" data-d="${l.i}">\u2715</button></div>`).join("")||`<p class="muted">${g("Nothing here.")}</p>`}</div>
      ${i.some(l=>l.done)?`<button class="ghost small" id="td-clr">${g("Clear done")}</button>`:""}
      <p class="muted small">${g("Tasks are saved on this device only.")}</p></div>`;let o=()=>{let l=n.querySelector("#td-new").value.trim();l&&(D.set("todos",[{text:l,done:!1,time:Date.now()},...i].slice(0,300)),e())};n.querySelector("#td-add").onclick=o,n.querySelector("#td-new").onkeydown=l=>{l.key==="Enter"&&o()},n.querySelectorAll("[data-f]").forEach(l=>l.onclick=()=>{t=l.dataset.f,e()}),n.querySelectorAll("[data-t]").forEach(l=>l.onchange=()=>{let c=i.slice();c[+l.dataset.t]={...c[+l.dataset.t],done:l.checked},D.set("todos",c),e()}),n.querySelectorAll("[data-d]").forEach(l=>l.onclick=()=>{let c=i.slice();c.splice(+l.dataset.d,1),D.set("todos",c),e()});let a=n.querySelector("#td-clr");a&&(a.onclick=()=>{D.set("todos",i.filter(l=>!l.done)),e()})};return e(),e}var Oa={calc:{icon:"\u{1F9EE}",nameKey:"Calculator",descKey:"A safe on-device calculator.",render:aw},notes:{icon:"\u{1F4DD}",nameKey:"Notes",descKey:"Quick notes saved on this device.",render:lw},timer:{icon:"\u23F1",nameKey:"Timer",descKey:"Stopwatch with laps and a countdown timer.",render:dw},convert:{icon:"\u21C4",nameKey:"Converter",descKey:"Convert length, mass, volume, speed, data and temperature.",render:uw},todo:{icon:"\u2705",nameKey:"Tasks",descKey:"A simple to-do list saved on this device.",render:hw},clock:{icon:"\u{1F550}",nameKey:"World Clock",descKey:"Time in five cities, live.",render:cw}};function Ep(n){let t=()=>{let e=D.get("installedApplets",[]);n.innerHTML=`
    <div class="pad">
      <h2>\u{1F3EA} ${g("Store")}</h2>
      <p class="muted">${g("Install built-in apps onto your Home. Free; everything runs on this device.")}</p>
      <div class="banner demo-banner">\u{1F9EA} ${g("Early catalog: apps are built-in modules. Third-party developer publishing and paid apps arrive with CORTEX ECOSYSTEM milestones.")}</div>
      <div class="store-list">
        ${Object.entries(Oa).map(([i,s])=>`
          <div class="store-item">
            <span class="store-icon">${Gt(i)}</span>
            <div class="store-meta"><b>${g(s.nameKey)}</b><p>${g(s.descKey)}</p>
              <span class="badge net">${g("FREE")}</span></div>
            ${e.includes(i)?`<div class="store-actions"><button class="cta small" data-open="${i}">${g("Open")}</button>
                 <button class="ghost small" data-un="${i}">${g("Remove")}</button></div>`:`<div class="store-actions"><button class="cta small" data-in="${i}">${g("Install")}</button></div>`}
          </div>`).join("")}
      </div>
    </div>`,n.querySelectorAll("[data-in]").forEach(i=>i.onclick=()=>{let s=i.dataset.in,r=D.get("installedApplets",[]);r.includes(s)||r.push(s),D.set("installedApplets",r);let o=D.get("favApps",["browser","world","files","creator","market","identity","store"]);o.includes(s)||o.push(s),D.set("favApps",o),t()}),n.querySelectorAll("[data-un]").forEach(i=>i.onclick=()=>{let s=i.dataset.un;D.set("installedApplets",(D.get("installedApplets",[])||[]).filter(r=>r!==s)),D.set("favApps",(D.get("favApps",[])||[]).filter(r=>r!==s)),t()}),n.querySelectorAll("[data-open]").forEach(i=>i.onclick=()=>Ot(i.dataset.open))};return t(),t}Wt();jt();function Ap(n,t={}){let e=async()=>{let s=n.querySelector("#dev-card");if(!s)return;let r=[[g("Screen"),`${screen.width} x ${screen.height} @${window.devicePixelRatio||1}x`],[g("Language"),navigator.language||""],[g("Network"),navigator.onLine?g("Online"):g("Offline")],[g("Platform"),navigator.userAgentData&&navigator.userAgentData.platform||navigator.platform||""]];try{if(navigator.storage&&navigator.storage.estimate){let o=await navigator.storage.estimate();r.push([g("Storage used"),`${(o.usage/1048576).toFixed(1)} MB / ${Math.round(o.quota/1048576)} MB`])}}catch{}try{if(navigator.getBattery){let o=await navigator.getBattery();r.push([g("Battery"),`${Math.round(o.level*100)}%${o.charging?" \u26A1":""}`])}}catch{}navigator.hardwareConcurrency&&r.push([g("CPU cores"),String(navigator.hardwareConcurrency)]),navigator.deviceMemory&&r.push([g("Memory"),navigator.deviceMemory+" GB"]),s.innerHTML=r.map(o=>`<div class="dev-row"><span>${o[0]}</span><b>${o[1]}</b></div>`).join("")},i=()=>{n.innerHTML=`
    <div class="pad about">
      <h1>\u25EE <b>CORTEX</b><span class="by-aethon">by AETHON</span></h1>
      <p class="tagline">${g("The Next Digital Civilization.")}</p>
      <p>${g("CORTEX is an integrated digital environment: one identity, one address space (cortex://), and six connected systems \u2014 CORTEX OS, WORLD, NETWORK, IDENTITY, CREATOR and MARKET.")}</p>
      <h2>${g("This device")}</h2>
      <div class="dev-card" id="dev-card"></div>
      <h2>${g("All apps")}</h2>
      <div class="app-grid small">
        ${Object.entries(Fa).filter(([s,r])=>s!=="home"&&!(r.applet&&!(D.get("installedApplets",[])||[]).includes(s))).map(([s,r])=>`
          <button class="app-icon" data-app="${s}">${Gt(s)}<span class="ai-name">${g(r.nameKey)}</span></button>`).join("")}
      </div>
      <h2>${g("Open to everyone")}</h2>
      <p>${g("Anyone will be able to create a world or a service under clear content and safety policies, with reporting and review. Freemium: the basic experience stays free; professional tools are paid later, never basic access.")}</p>
      <p class="muted small">A PRODUCT OF AETHON TECHNOLOGY GROUP</p>
    </div>`,n.querySelectorAll("[data-app]").forEach(s=>s.onclick=()=>Ot(s.dataset.app)),e()};return i(),i}hs();Wt();function Tp(){let n=document.getElementById("lang-modal");n.addEventListener("click",async t=>{if(t.target===n||t.target.closest(".lm-close")){n.hidden=!0;return}let e=t.target.closest("[data-lang]");e&&(n.hidden=!0,await Xa(e.dataset.lang)||ni({icon:"\u{1F310}",titleKey:"Language unavailable",bodyKey:"This language file could not be loaded. Staying on English."}))}),document.addEventListener("omni:lang",()=>{n.hidden||Cp(n)})}async function Cp(n){let e=["en","ar",...((await nu()).languages||[]).filter(s=>s!=="en"&&s!=="ar")],i=document.documentElement.lang||"en";n.innerHTML=`<div class="lm-card">
    <div class="lm-head"><span>${g("Language")}</span><button class="lm-close">\u2715</button></div>
    <div class="lm-note">${g("English and Arabic are hand-written. The other languages are machine translated and may contain errors.")}</div>
    <div class="lm-grid">${e.map(s=>`
      <button data-lang="${s}" class="lm-item ${s===i?"cur":""}">
        <span class="lm-native">${iu(s)}</span>
        <span class="lm-code">${s}${Ga.includes(s)?" \xB7 RTL":""}</span>
      </button>`).join("")}</div>
  </div>`}var Rp=new MutationObserver(()=>{let n=document.getElementById("lang-modal");n&&!n.hidden&&!n.querySelector(".lm-card")&&Cp(n)});document.addEventListener("DOMContentLoaded",()=>{let n=document.getElementById("lang-modal");n&&Rp.observe(n,{attributes:!0,attributeFilter:["hidden"]})});if(document.readyState!=="loading"){let n=document.getElementById("lang-modal");n&&Rp.observe(n,{attributes:!0,attributeFilter:["hidden"]})}hs();var Ur=null,Pp=0,Lp=!1,Ip=()=>document.documentElement.dir==="rtl";document.addEventListener("touchstart",n=>{let t=n.touches[0];if(!t||n.touches.length>1){Ur=null;return}let e=innerWidth;Lp=(Ip()?e-t.clientX<=22:t.clientX<=22)&&document.body.dataset.ui!=="desktop"&&!!document.querySelector(".window.sheet.focus .w-close")&&!document.getElementById("lockscreen"),Ur=Lp?t.clientX:null,Pp=t.clientY},{passive:!0});document.addEventListener("touchend",n=>{if(Ur==null)return;let t=n.changedTouches[0],e=(t.clientX-Ur)*(Ip()?-1:1),i=Math.abs(t.clientY-Pp);if(Ur=null,e>90&&i<70){let s=document.querySelector(".window.sheet.focus .w-close");s&&s.click()}},{passive:!0});Da();Wt();jt();var Vd=()=>window.__omni.APPS,ls=()=>Object.keys(Vd()).filter(n=>n!=="home"&&n!=="about"&&n!=="search"),Or=n=>g(Vd()[n].nameKey),Br=(n,t="dk-app")=>{let e=document.createElement("button");return e.className=t,e.title=Or(n),e.innerHTML=Gt(n,"dock")+`<span>${Or(n)}</span>`,e.onclick=()=>Ot(n),e},Fr=()=>ye().find(n=>n.el.classList.contains("focus"))||null;var Ei={},Mi=null,kp=null,$t=null,Np={active:()=>!!document.body.dataset.desk&&!!$t,host:()=>$t&&$t.host()||document.getElementById("screen"),onOpen:n=>$t&&$t.onOpen&&$t.onOpen(n),sync:()=>$t&&$t.sync&&$t.sync(),onMax:n=>$t&&$t.onMax&&$t.onMax(n),get noDrag(){return!!($t&&$t.noDrag)},scale:()=>$t&&$t.scale?$t.scale():1,onMoved:()=>$t&&$t.onMoved&&$t.onMoved()};Object.defineProperty(Np,"scale",{value:()=>$t&&$t.scale?$t.scale():null});function Dp(){let n=document.body.dataset.desk;Mi&&(Mi.remove(),Mi=null),$t=null,kp=null,!(!n||!Ei[n])&&(kp=n,ju(),Mi=document.createElement("div"),Mi.id="deskroot",Mi.className="desk-"+n,document.getElementById("root").appendChild(Mi),$t=Ei[n](Mi),$t.sync&&$t.sync())}function Up(){window.__omniDesk=Np,Dp(),document.addEventListener("omni:ui",()=>setTimeout(Dp,0)),document.getElementById("tb-home").addEventListener("click",n=>{if(!$t)return;n.stopImmediatePropagation(),n.preventDefault();let t=ye(),e=t.some(i=>!i.el.classList.contains("min"));t.forEach(i=>i.el.classList.toggle("min",e)),!e&&t[0]?$e(t[t.length-1].id):$t.sync&&$t.sync()},!0),window.addEventListener("keydown",n=>{$t&&$t.key&&$t.key(n)&&(n.preventDefault(),n.stopImmediatePropagation())},!0)}function Op(){return new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}function Wd(n){try{let t=JSON.parse(localStorage.getItem(n)||"null");return t&&t.v}catch{return null}}function Fp(){let n=Wd("omni.tvpray."+new Date().toISOString().slice(0,10));if(!n)return"\u2026";let t=new Date;for(let e of["Fajr","Dhuhr","Asr","Maghrib","Isha"]){let[i,s]=n[e].split(":"),r=new Date;if(r.setHours(+i,+s,0,0),r>t)return g(e)+" "+n[e]}return g("Fajr")+" "+n.Fajr}function fw(n,t){n.innerHTML="",ye().forEach(e=>{let i=document.createElement("button");i.className="dk-chip"+(e.el.classList.contains("focus")&&!e.el.classList.contains("min")?" on":"")+(e.el.classList.contains("min")?" min":""),i.innerHTML=Gt(e.appId,"mini")+`<span>${g(e.titleKey)}</span>`,i.onclick=()=>{e.el.classList.contains("focus")&&!e.el.classList.contains("min")?(e.el.classList.add("min"),$t.sync()):$e(e.id)},n.appendChild(i)})}Ei.orbit=n=>{n.innerHTML=`<div class="ob-shell"><div class="ob-layer"></div><div class="ob-tray"></div><div class="ob-ring" hidden></div><button class="ob-orb" aria-label="Apps"><i></i></button><div class="ob-mini g"></div><div class="ob-hint muted small">${g("Drag the background to pan. Ctrl + wheel zooms. Hold the orb and flick toward an app.")}</div></div>`;let t=n.querySelector(".ob-shell"),e=n.querySelector(".ob-layer"),i=n.querySelector(".ob-ring"),s=n.querySelector(".ob-orb"),r=n.querySelector(".ob-mini"),o=n.querySelector(".ob-tray"),a=0,l=0,c=1,d=null,u=()=>t.clientWidth,h=()=>t.clientHeight,p=A=>{e.style.transition=A?"transform .45s cubic-bezier(.2,.9,.25,1)":"none",e.style.transform=`translate(${a}px,${l}px) scale(${c})`,t.style.backgroundPosition=`${a}px ${l}px`,t.style.backgroundSize=`${40*c}px ${40*c}px`,v()},f=A=>({x:A.el.offsetLeft,y:A.el.offsetTop,w:A.el.offsetWidth,h:A.el.offsetHeight}),y=A=>{let _=f(A);a=u()/2-(_.x+_.w/2)*c,l=h()/2-(_.y+_.h/2)*c,p(!0)},m=A=>{let _=f(A);c=Math.min(1.5,Math.max(.35,Math.min(u()/(_.w+80),h()/(_.h+120)))),y(A)};function v(){let A=ye(),_=-a/c,x=-l/c,w=_+u()/c,L=x+h()/c,U=_,O=x,F=w,P=L;A.forEach(J=>{let Z=f(J);U=Math.min(U,Z.x),O=Math.min(O,Z.y),F=Math.max(F,Z.x+Z.w),P=Math.max(P,Z.y+Z.h)});let B=190,G=116,I=Math.min(B/(F-U),G/(P-O));r.innerHTML=A.map(J=>{let Z=f(J);return`<i style="left:${(Z.x-U)*I}px;top:${(Z.y-O)*I}px;width:${Z.w*I}px;height:${Z.h*I}px" class="${J.el.classList.contains("focus")?"f":""}"></i>`}).join("")+`<i class="vp" style="left:${(_-U)*I}px;top:${(x-O)*I}px;width:${(w-_)*I}px;height:${(L-x)*I}px"></i>`,r._m={x0:U,y0:O,k:I}}r.onpointerdown=A=>{let _=r._m;if(!_)return;let x=r.getBoundingClientRect(),w=O=>{let F=(O.clientX-x.left)/_.k+_.x0,P=(O.clientY-x.top)/_.k+_.y0;a=u()/2-F*c,l=h()/2-P*c,p(!1)};w(A);let L=O=>w(O),U=()=>{removeEventListener("pointermove",L),removeEventListener("pointerup",U)};addEventListener("pointermove",L),addEventListener("pointerup",U)},t.addEventListener("pointerdown",A=>{if(A.target!==t&&A.target!==e)return;let _=A.clientX-a,x=A.clientY-l;i.hidden=!0;let w=U=>{a=U.clientX-_,l=U.clientY-x,p(!1)},L=()=>{removeEventListener("pointermove",w),removeEventListener("pointerup",L)};addEventListener("pointermove",w),addEventListener("pointerup",L)}),t.addEventListener("wheel",A=>{if(!A.target.closest(".window .w-body")){if(A.preventDefault(),A.ctrlKey){let _=Math.min(1.6,Math.max(.3,c*(A.deltaY<0?1.1:.9))),x=(A.clientX-a)/c,w=(A.clientY-48-l)/c;c=_,a=A.clientX-x*c,l=A.clientY-48-w*c}else a-=A.deltaX,l-=A.deltaY;p(!1)}},{passive:!1});let b=ls().slice(0,14);(()=>{i.innerHTML="",b.forEach((A,_)=>{let x=(200+140*_/(b.length-1))*Math.PI/180,w=Math.min(220,120+b.length*8),L=Br(A,"ob-app");L.style.left=`calc(50% + ${(w*Math.cos(x)).toFixed(0)}px)`,L.style.bottom=`${(-w*Math.sin(x)+12).toFixed(0)}px`,L.style.transitionDelay=_*18+"ms",L.dataset.id=A,L.onclick=()=>{Ot(A),i.hidden=!0},i.appendChild(L)})})();let S=!1,C=!1;s.onpointerdown=A=>{C=!1,S=i.hidden,i.hidden=!1,requestAnimationFrame(()=>i.classList.add("on"));let _=A.clientX,x=A.clientY,w=U=>{if(Math.hypot(U.clientX-_,U.clientY-x)>10&&(C=!0),C){let O=document.elementFromPoint(U.clientX,U.clientY);i.querySelectorAll(".ob-app").forEach(F=>F.classList.toggle("hot",F===(O&&O.closest(".ob-app"))))}},L=U=>{if(removeEventListener("pointermove",w),removeEventListener("pointerup",L),C){let O=document.elementFromPoint(U.clientX,U.clientY),F=O&&O.closest(".ob-app");F&&Ot(F.dataset.id),i.hidden=!0,i.classList.remove("on")}else S||(i.hidden=!0,i.classList.remove("on"))};addEventListener("pointermove",w),addEventListener("pointerup",L)};let E={host:()=>e,noDrag:!1,scale:()=>c,onMoved:v,onOpen(A){let _=ye().length-1,x=(u()/2-a)/c,w=(h()/2-l)/c;A.el.style.left=x-380+_%4*46-60+"px",A.el.style.top=w-260+_%4*36-30+"px"},onMax(A){m(A)},sync(){fw(o);let A=Fr();if(A&&A!==d){d=A;let _=f(A),x=_.x*c+a,w=_.y*c+l;(x<0||w<0||x+_.w*c>u()||w+_.h*c>h())&&y(A)}v()},key(A){return A.ctrlKey&&A.key.toLowerCase()==="k"||A.key===" "&&A.altKey?(i.hidden=!i.hidden,i.classList.toggle("on",!i.hidden),!0):A.key==="Escape"&&!i.hidden?(i.hidden=!0,!0):!1}};return p(!1),E};Ei.lanes=n=>{let t=["WORK","WORLD","MEDIA"],e={browser:0,files:0,market:0,store:0,settings:0,world:1,creator:1,identity:1,tv:2,notes:2,clock:2,calc:2};n.innerHTML=`<div class="ln-shell"><div class="ln-bar g"><span>\u2318</span><input class="ln-q" placeholder="${g("Search apps, windows, worlds, or type a cortex:// address")}" autocomplete="off"><kbd>Ctrl+K</kbd></div><div class="ln-res g" hidden></div><div class="ln-lanes">${t.map((u,h)=>`<section class="ln-lane empty" data-l="${h}"><div class="ln-h"><b>${g(u)}</b><span class="ln-chips"></span><span class="ln-sug"></span></div><div class="ln-row"></div></section>`).join("")}</div></div>`;let i=[...n.querySelectorAll(".ln-lane")],s=n.querySelector(".ln-q"),r=n.querySelector(".ln-res"),o=u=>D.get("laneOf",{})[u]??e[u]??0,a=["browser world files","world creator identity","tv notes clock"];i.forEach((u,h)=>{let p=u.querySelector(".ln-sug");a[h].split(" ").filter(f=>Vd()[f]).forEach(f=>{let y=document.createElement("button");y.className="dk-chip",y.innerHTML=Gt(f,"mini")+`<span>${Or(f)}</span>`,y.onclick=()=>{let m=D.get("laneOf",{});m[f]=h,D.set("laneOf",m),Ot(f)},p.appendChild(y)})});let l=(u,h,p)=>{let f=u.el.parentElement,y=i.findIndex(m=>m.contains(u.el));if(p){let m=Math.min(i.length-1,Math.max(0,y+p));i[m].querySelector(".ln-row").appendChild(u.el);let v=D.get("laneOf",{});v[u.appId]=m,D.set("laneOf",v)}else{let m=h<0?u.el.previousElementSibling:u.el.nextElementSibling;m&&(h<0?f.insertBefore(u.el,m):f.insertBefore(m,u.el))}d.sync(),u.el.scrollIntoView({inline:"nearest",block:"nearest",behavior:"smooth"})},c=()=>{let u=s.value.trim().toLowerCase();if(!u){r.hidden=!0;return}let h=[];ye().filter(p=>g(p.titleKey).toLowerCase().includes(u)).forEach(p=>h.push({k:g("Switch to"),n:g(p.titleKey),f:()=>$e(p.id)})),ls().filter(p=>Or(p).toLowerCase().includes(u)).forEach(p=>h.push({k:g("Open"),n:Or(p),f:()=>Ot(p)})),rn(u).filter(p=>p.type!=="app").slice(0,6).forEach(p=>h.push({k:g("Go"),n:p.title,f:()=>p.address&&window.__omni.openAddress(p.address)})),u.startsWith("cortex://")&&h.unshift({k:g("Go"),n:u,f:()=>window.__omni.openAddress(u)}),r.hidden=!h.length,r.innerHTML=h.slice(0,9).map((p,f)=>`<button data-i="${f}"><em>${p.k}</em><span></span></button>`).join(""),r.querySelectorAll("button").forEach((p,f)=>{p.querySelector("span").textContent=h[f].n,p.onclick=()=>{h[f].f(),s.value="",r.hidden=!0}}),r._items=h};s.oninput=c,s.onkeydown=u=>{u.key==="Enter"&&r._items&&r._items[0]&&(r._items[0].f(),s.value="",r.hidden=!0),u.key==="Escape"&&(s.value="",r.hidden=!0,s.blur())};let d={host:()=>i[0].querySelector(".ln-row"),noDrag:!0,onOpen(u){let h=o(u.appId);i[h].querySelector(".ln-row").appendChild(u.el);let p=u.el.querySelector(".w-actions");p.insertAdjacentHTML("afterbegin",'<button class="ln-mv" data-m="l" title="\u2190">\u25C0</button><button class="ln-mv" data-m="r" title="\u2192">\u25B6</button><button class="ln-mv" data-m="u" title="\u2191">\u25B2</button><button class="ln-mv" data-m="d" title="\u2193">\u25BC</button>'),p.querySelectorAll(".ln-mv").forEach(f=>f.onclick=y=>{y.stopPropagation();let m=f.dataset.m;l(u,m==="l"?-1:m==="r"?1:0,m==="u"?-1:m==="d"?1:0)})},onMax(u){u.el.classList.toggle("wide"),u.el.scrollIntoView({inline:"nearest",behavior:"smooth"})},sync(){i.forEach(h=>{let p=[...h.querySelectorAll(".window")];h.classList.toggle("empty",p.filter(y=>!y.classList.contains("min")).length===0);let f=h.querySelector(".ln-chips");f.innerHTML="",p.filter(y=>y.classList.contains("min")).forEach(y=>{let m=ye().find(b=>b.el===y);if(!m)return;let v=document.createElement("button");v.className="dk-chip min",v.innerHTML=Gt(m.appId,"mini")+`<span>${g(m.titleKey)}</span>`,v.onclick=()=>$e(m.id),f.appendChild(v)}),h.classList.toggle("on",p.some(y=>y.classList.contains("focus")&&!y.classList.contains("min")))});let u=Fr();u&&!u.el.classList.contains("min")&&u.el.scrollIntoView({inline:"nearest",block:"nearest",behavior:"smooth"})},key(u){if(u.ctrlKey&&u.key.toLowerCase()==="k")return s.focus(),s.select(),!0;if(u.altKey&&u.shiftKey&&u.key.startsWith("Arrow")){let h=Fr();if(h){let p=u.key;return l(h,p==="ArrowLeft"?-1:p==="ArrowRight"?1:0,p==="ArrowUp"?-1:p==="ArrowDown"?1:0),!0}}return!1}};return d};Ei.deck=n=>{n.innerHTML=`<div class="dc-shell"><div class="dc-ribbon"><div class="g wd"><span>${g("Time")}</span><b class="dc-t"></b></div><div class="g wd"><span>${g("Next prayer")}</span><b class="dc-p"></b></div><div class="g wd"><span>${g("Weather")}</span><b class="dc-w"></b></div><div class="g wd dc-ctx"><span>${g("Front card")}</span><b class="dc-c"></b></div></div><div class="dc-main"></div><div class="dc-hand"></div></div>`;let t=n.querySelector(".dc-main"),e=n.querySelector(".dc-hand"),i=new Set,s=[],r=()=>{n.querySelector(".dc-t").textContent=Op(),n.querySelector(".dc-p").textContent=Fp();let c=Wd("omni.tvwx");n.querySelector(".dc-w").textContent=c?c.c+"\xB0C":"\u2026"};r();let o=setInterval(()=>{if(!n.isConnected)return clearInterval(o);r()},2e4),a=()=>{let c=t.querySelector(".dc-empty");return c||(c=document.createElement("div"),c.className="dc-empty g",c.innerHTML=`<h2>${g("Pick an app to deal your first card")}</h2><div class="dc-grid"></div>`,ls().forEach(d=>c.querySelector(".dc-grid").appendChild(Br(d))),t.appendChild(c)),c},l={host:()=>t,noDrag:!0,onOpen(c){let d=c.el.querySelector(".w-actions");d.insertAdjacentHTML("afterbegin",`<button class="dc-pin" title="${g("Pin side by side")}">\u21C5</button>`),d.querySelector(".dc-pin").onclick=u=>{u.stopPropagation(),l.onMax(c)}},onMax(c){i.has(c.id)?i.delete(c.id):i.add(c.id),l.sync()},sync(){let c=ye(),d=Fr(),u=d&&!d.el.classList.contains("min")?d:null;if(u){let m=s.indexOf(u.id);m>=0&&s.splice(m,1),s.push(u.id)}let h=new Set;c.forEach(m=>{!m.el.classList.contains("min")&&(i.has(m.id)||m===u)&&h.add(m.id)}),c.forEach(m=>{m.el.classList.toggle("deck-off",!h.has(m.id)),m.el.classList.toggle("deck-front",m===u)}),t.classList.toggle("has",h.size>0);let p=t.querySelector(".dc-empty");h.size?p&&(p.hidden=!0):a().hidden=!1;let f=c.filter(m=>!h.has(m.id)).sort((m,v)=>s.indexOf(v.id)-s.indexOf(m.id));e.innerHTML="";let y=f.length;f.forEach((m,v)=>{let b=document.createElement("button");b.className="g dc-card";let M=v-(y-1)/2;b.style.cssText=`left:calc(50% + ${M*112-80}px);transform:rotate(${M*5}deg) translateY(${Math.abs(M)*7}px);z-index:${10-Math.abs(Math.round(M))}`,b.innerHTML=`${Gt(m.appId,"mini")}<b>${g(m.titleKey)}</b><i></i><i></i><i style="width:60%"></i><u class="dc-x" title="${g("Close")}">\u2715</u>`;let S=0;b.onpointerdown=C=>{S=C.clientY},b.onpointerup=C=>{if(C.target.closest(".dc-x")){ei(m.id);return}S-C.clientY>50?(i.add(m.id),m.el.classList.remove("min"),$e(m.id)):$e(m.id)},e.appendChild(b)}),n.querySelector(".dc-c").textContent=u?g(u.titleKey)+(h.size>1?` + ${h.size-1}`:""):"\u2014"},key(c){if(c.altKey&&(c.key==="ArrowLeft"||c.key==="ArrowRight")){let d=ye();if(d.length<2)return!0;let u=Fr(),h=d.indexOf(u);return $e(d[(h+(c.key==="ArrowRight"?1:-1)+d.length)%d.length].id),!0}return!1}};return l};Ei.mosaic=n=>{n.innerHTML=`<div class="ms-shell"><nav class="ms-dock g"></nav><div class="ms-grid"></div><div class="ms-empty g"><h2>${g("Windows tile themselves")}</h2><p class="muted">${g("Open apps from the left dock. They share the screen automatically. Double-click a title to make it the main tile.")}</p></div></div>`;let t=n.querySelector(".ms-dock"),e=n.querySelector(".ms-grid"),i=n.querySelector(".ms-empty");return ls().forEach(s=>{let r=Br(s,"ms-ico");r.innerHTML=Gt(s,"dock"),t.appendChild(r)}),{host:()=>e,noDrag:!0,onMax(s){e.insertBefore(s.el,e.firstChild),this.sync()},sync(){let s=[...e.children].filter(a=>!a.classList.contains("min")),r=s.length;i.hidden=r>0,e.dataset.n=Math.min(r,6);let o=Math.ceil(Math.sqrt(r));e.style.gridTemplateColumns=r===3?"1.35fr 1fr":r>3?`repeat(${o}, 1fr)`:r===2?"1fr 1fr":"1fr",e.style.gridTemplateRows=r===3?"1fr 1fr":r>3?`repeat(${Math.ceil(r/o)}, 1fr)`:"1fr",s.forEach((a,l)=>{a.style.gridRow=r===3&&l===0?"1 / span 2":""}),t.querySelectorAll(".ms-ico").forEach((a,l)=>{let c=ls()[l];a.classList.toggle("run",ye().some(d=>d.appId===c))})}}};Ei.carousel=n=>{n.innerHTML=`<div class="cr-shell"><div class="cr-stage"></div><div class="cr-empty g"><h2>${g("Flip through your windows")}</h2><p class="muted">${g("Open an app from the bar below. Use Alt + Left and Right, or tap a side window, to flip.")}</p></div><div class="cr-bar g"></div></div>`;let t=n.querySelector(".cr-stage"),e=n.querySelector(".cr-bar"),i=n.querySelector(".cr-empty");return ls().forEach(s=>{let r=Br(s,"cr-app");r.innerHTML=Gt(s,"dock"),e.appendChild(r)}),t.addEventListener("click",s=>{let r=s.target.closest(".window");if(r&&!r.classList.contains("focus")){s.stopPropagation(),s.preventDefault();let o=ye().find(a=>a.el===r);o&&$e(o.id)}},!0),{host:()=>t,noDrag:!0,onMax(){},sync(){let s=ye().filter(o=>!o.el.classList.contains("min"));i.hidden=s.length>0;let r=Math.max(0,s.findIndex(o=>o.el.classList.contains("focus")));s.forEach((o,a)=>{let l=a-r,c=o.el;c.style.transform=`translateX(${l*62}%) translateZ(${-Math.abs(l)*120}px) rotateY(${-Math.sign(l)*30}deg)`,c.style.opacity=Math.abs(l)>2?0:1-Math.abs(l)*.25,c.style.zIndex=50-Math.abs(l),c.style.pointerEvents=Math.abs(l)>2?"none":"",c.classList.toggle("cr-side",l!==0)})},key(s){if(s.altKey&&(s.key==="ArrowLeft"||s.key==="ArrowRight")){let r=ye().filter(a=>!a.el.classList.contains("min"));if(r.length<2)return!0;let o=r.findIndex(a=>a.el.classList.contains("focus"));return $e(r[(o+(s.key==="ArrowRight"?1:-1)+r.length)%r.length].id),!0}return!1}}};Ei.panels=n=>{n.innerHTML=`<div class="pn-shell"><div class="pn-board"><div class="g pn-w"><span>${g("Time")}</span><b class="pn-t"></b></div><div class="g pn-w"><span>${g("Next prayer")}</span><b class="pn-p"></b></div><div class="g pn-w"><span>${g("Weather")}</span><b class="pn-wx"></b></div><div class="pn-apps"></div></div><div class="pn-stack"></div></div>`;let t=n.querySelector(".pn-stack"),e=n.querySelector(".pn-apps");ls().forEach(r=>e.appendChild(Br(r)));let i=()=>{n.querySelector(".pn-t").textContent=Op(),n.querySelector(".pn-p").textContent=Fp();let r=Wd("omni.tvwx");n.querySelector(".pn-wx").textContent=r?r.c+"\xB0C":"\u2026"};i();let s=setInterval(()=>{if(!n.isConnected)return clearInterval(s);i()},2e4);return{host:()=>t,noDrag:!0,onMax(r){r.el.classList.toggle("pn-full")},sync(){let r=ye().filter(l=>!l.el.classList.contains("min")),o=r.findIndex(l=>l.el.classList.contains("focus")),a=r.map((l,c)=>({w:l,i:c})).sort((l,c)=>(l.i===o)-(c.i===o));a.forEach(({w:l},c)=>{let d=a.length-1-c;l.el.style.setProperty("--back",d),l.el.style.zIndex=30+c,l.el.classList.toggle("pn-back",d>0)}),n.querySelector(".pn-board").classList.toggle("dim",r.length>0)},key(r){return!1}}};function Bp(){window.__omni=window.__omni||{},window.__omni.openAddress=pw,window.addEventListener("hashchange",Hp)}function zp(){Hp()}function Hp(){let n=location.hash;n.startsWith("#/app/")&&Ot(n.slice(6))}function pw(n){if(/^https?:\/\//.test(n)){Ot("browser",{params:{address:n}});return}let t=or(n);t&&(t.type==="home"?Qe(document.getElementById("screen")):t.type==="app"?Ot(t.app):Ot("browser",{params:{address:n}}))}Wt();function $p(n,t){let e=document.getElementById(n);return e||(e=document.createElement("div"),e.id=n,e.className=t,e.hidden=!0,document.getElementById("root").appendChild(e)),e}function Vp(){let n=$p("start-menu","glass"),t=$p("switcher","glass-wrap"),e=()=>{n.hidden=!0,t.hidden=!0};function i(){let{APPS:o}=window.__omni,a=Object.keys(o).filter(c=>c!=="home");n.innerHTML=`
      <input id="sm-q" placeholder="${g("Search apps, worlds, files, or type a cortex:// address")}" autocomplete="off">
      <div class="sm-grid" id="sm-grid">${a.map(c=>`<button class="app-icon" data-app="${c}">${Gt(c)}<span class="ai-name">${g(o[c].nameKey)}</span></button>`).join("")}</div>
      ${Re()?`<h3 class="os-sec">${g("Phone apps")}</h3><div class="sm-grid" id="sm-native">${On().map(Li).join("")}</div>`:""}
      <div class="sm-foot"><span class="muted small">${g("CORTEX is a web OS that runs in your browser, not a native operating system.")}</span>
        <span class="sm-actions"><button class="ghost small" id="sm-home">${g("Home screen")}</button><button class="ghost small" id="sm-reload">${g("Restart")}</button></span></div>`,ps(n,null),n.querySelectorAll("[data-app]").forEach(c=>c.onclick=()=>{e(),Ot(c.dataset.app)}),n.querySelectorAll(".app-icon.native").forEach(c=>c.addEventListener("click",()=>e())),n.querySelector("#sm-home").onclick=()=>{e(),vn(),document.getElementById("tb-home").click()},n.querySelector("#sm-reload").onclick=()=>location.reload();let l=n.querySelector("#sm-q");l.oninput=()=>{let c=l.value.trim(),d=n.querySelector("#sm-grid");if(!c){i(),n.querySelector("#sm-q").focus();return}let u=rn(c),h=n.querySelector("#sm-native");h&&(h.hidden=!0);let p=Jr(c);d.innerHTML=p.map(f=>`<button class="sr block" data-pkg2="${f.pkg}"><b></b><span class="sr-type">${g("Phone app")}</span></button>`).join("")+(u.length?u.slice(0,12).map((f,y)=>`<button class="sr block" data-i="${y}"><span>${f.icon}</span><b>${f.title}</b></button>`).join(""):p.length?"":`<p class="muted">${g("No results.")}</p>`),d.querySelectorAll("[data-pkg2]").forEach((f,y)=>{f.querySelector("b").textContent=p[y].label,f.onclick=()=>{e(),on(p[y].pkg)}}),d.className="sm-list",d.querySelectorAll("[data-i]").forEach(f=>f.onclick=()=>{let y=u[+f.dataset.i];e(),y.type==="app"?Ot(y.id):y.address&&window.__omni.openAddress(y.address)})},l.onkeydown=c=>{if(c.key!=="Enter")return;let d=l.value.trim();if(d.startsWith("cortex://")){e(),window.__omni.openAddress(d);return}let u=n.querySelector("[data-i]");u&&u.click()}}function s(){t.hidden=!0,n.hidden?(i(),n.hidden=!1):n.hidden=!0}document.addEventListener("omni:start",s);function r(){let o=ye();t.innerHTML=`<div class="sw-head"><b>${g("Open apps")}</b><button class="ghost small" id="sw-clear">${g("Close all")}</button></div>
      <div class="sw-cards">${o.length?o.map(a=>`<div class="sw-card glass" data-id="${a.id}">
        ${Gt(a.appId)}<b>${g(a.titleKey)}</b><button class="sw-x" data-x="${a.id}" aria-label="${g("Close")}">\u2715</button></div>`).join(""):`<p class="muted">${g("No apps are open.")}</p>`}</div>`,t.querySelectorAll(".sw-card").forEach(a=>a.onclick=l=>{l.target.closest("[data-x]")||(t.hidden=!0,$e(a.dataset.id))}),t.querySelectorAll("[data-x]").forEach(a=>a.onclick=()=>{ei(a.dataset.x),r()}),t.querySelector("#sw-clear").onclick=()=>{vn(),t.hidden=!0}}document.getElementById("tb-switch").onclick=()=>{n.hidden=!0,t.hidden?(r(),t.hidden=!1):t.hidden=!0},t.addEventListener("click",o=>{o.target===t&&(t.hidden=!0)}),window.addEventListener("keydown",o=>{if((o.ctrlKey||o.metaKey)&&o.key.toLowerCase()==="k"){o.preventDefault(),s();return}if(o.key==="Escape"){e();return}o.altKey&&o.key.toLowerCase()==="w"&&(o.preventDefault(),tr()),o.altKey&&o.key.toLowerCase()==="q"&&(o.preventDefault(),vu())}),document.addEventListener("pointerdown",o=>{!n.hidden&&!o.target.closest("#start-menu")&&!o.target.closest("#start-btn")&&(n.hidden=!0)},!0)}function Wp(){let n=navigator.userAgent||"",t=s=>window.matchMedia&&window.matchMedia(s).matches;if(!(/; wv\)/.test(n)||/Version\/[\d.]+ Chrome/.test(n)&&/Android/.test(n)&&/wv/.test(n)||t("(display-mode: standalone)")||t("(display-mode: fullscreen)")||new URL(location.href).searchParams.has("launcher")))return;document.body.classList.add("launcher");try{window.OmniNative&&window.OmniNative.setImmersive&&window.OmniNative.setImmersive(!0)}catch{}let i=()=>{try{history.pushState({omniGuard:1},"")}catch{}};try{history.replaceState({omniBase:1},"")}catch{}i(),i(),window.addEventListener("popstate",()=>{let s=document.getElementById("start-menu"),r=document.getElementById("switcher"),o=document.getElementById("lang-modal"),a=document.getElementById("notif-panel"),l=document.getElementById("shade");l&&l.classList.contains("open")?document.getElementById("sh-close").click():o&&!o.hidden?o.hidden=!0:a&&!a.hidden?a.hidden=!0:s&&!s.hidden?s.hidden=!0:r&&!r.hidden?r.hidden=!0:ye().length&&tr(),i()})}var Fa={home:{icon:"\u25EE",nameKey:"Home",render:Qe},browser:{icon:"\u{1F310}",nameKey:"Browser",render:dh},files:{icon:"\u{1F5C2}",nameKey:"Files",render:mh},search:{icon:"\u{1F50D}",nameKey:"Search",render:gh},world:{icon:"\u{1F30D}",nameKey:"World",render:ip},identity:{icon:"\u{1FAAA}",nameKey:"Identity",render:sp},creator:{icon:"\u{1F6E0}",nameKey:"Creator",render:ap},market:{icon:"\u{1F6D2}",nameKey:"Market",render:cp},tv:{icon:"\u{1F4FA}",nameKey:"TV",render:Sp},store:{icon:"\u{1F3EA}",nameKey:"Store",render:Ep},settings:{icon:"\u2699\uFE0F",nameKey:"Settings",render:xp},about:{icon:"\u2139\uFE0F",nameKey:"About CORTEX",render:Ap},...Object.fromEntries(Object.entries(Oa).map(([n,t])=>[n,{icon:t.icon,nameKey:t.nameKey,descKey:t.descKey,render:t.render,applet:!0}]))};window.__omni=window.__omni||{};window.__omni.APPS=Fa;window.__omni.t=g;window.__omni.wm={openApp:Ot};window.__omni.iconMenu=Ml;var mw={emerald:"#10b981",glass:"#5b8cff",neon:"#c04bff",frost:"#3b6bff",sunset:"#ff7a45",forest:"#2fd48a",ocean:"#2aa8ff",amoled:"#ffffff",sakura:"#ff6fa8",crimson:"#ff2d55",gold:"#ffcf4d",mint:"#2fe0b4",lavender:"#7a5ae0",graphite:"#8a93a8",cyber:"#fff200",desert:"#e0a85a",arctic:"#3a86c8"};function Ba(){let n=D.get("accent",null)||mw[D.get("theme","emerald")]||"#10b981";document.documentElement.style.setProperty("--accent",n)}function Gp(){document.body.dataset.theme=D.get("theme","emerald"),Ba()}function za(){let n=D.get("wallpaper","aurora");document.body.dataset.wallpaper=n;let t=document.getElementById("wp");t||(t=document.createElement("div"),t.id="wp",document.body.prepend(t));let e=_n(n);t.style.background=e,t.hidden=!e,document.body.classList.toggle("has-wp",!!e),document.body.dataset.icons=D.get("iconShape","auto")}async function gw(){await su(),await zu(),Ba(),za(),Gp(),Vr(),window.addEventListener("resize",Vr),document.addEventListener("omni:ui",a=>{let l=!!(a.detail&&a.detail.keep);Vr(),l||vn(),Qe(document.getElementById("screen"),l)}),Tp();let n=a=>{let l=()=>{try{a()}catch{}};requestAnimationFrame(()=>window.requestIdleCallback?requestIdleCallback(l,{timeout:1200}):setTimeout(l,60))};lu(),Up(),Vp(),Wp(),n(()=>{Mu(),zd(),nh()});let t=async()=>{await Nu(),document.dispatchEvent(new CustomEvent("omni:nativeapps"))};window.addEventListener("omni-apps-changed",t),window.addEventListener("omni-home",()=>{["lang-modal","notif-panel","start-menu","switcher"].forEach(a=>{let l=document.getElementById(a);l&&(l.hidden=!0)}),document.querySelector(".nt-sheet")?.remove(),vn(),Qe(document.getElementById("screen"))}),t(),Bp();let e=document.getElementById("root"),i=document.getElementById("screen");document.getElementById("tb-home").onclick=()=>{vn(),Qe(i)},document.getElementById("tb-full").onclick=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{})},document.getElementById("tb-apps").onclick=()=>document.dispatchEvent(new CustomEvent("omni:start")),document.getElementById("tb-lang").onclick=()=>document.getElementById("lang-modal").hidden=!1;let s=()=>{let a=new Date;document.getElementById("tb-clock").textContent=a.toLocaleTimeString([document.documentElement.lang||"en"].map(l=>l+"-u-nu-latn"),{hour:"2-digit",minute:"2-digit"})};s(),setInterval(s,2e4),(a=>a())(()=>{e.hidden=!1,Qe(i),zp();let a=D.get("startApp","home");a!=="home"&&Fa[a]&&!location.hash&&location.pathname==="/"&&Ot(a),n(bu),Dd()}),"serviceWorker"in navigator&&n(()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));let r=document.getElementById("tb-offline"),o=()=>{r&&(r.hidden=navigator.onLine)};window.addEventListener("online",o),window.addEventListener("offline",o),o(),window.addEventListener("beforeinstallprompt",a=>{a.preventDefault(),window.__omni.installPrompt=a,document.dispatchEvent(new CustomEvent("omni:installable"))}),window.addEventListener("appinstalled",()=>{window.__omni.installPrompt=null,D.set("pwaInstalled",!0),document.dispatchEvent(new CustomEvent("omni:installable"))})}document.addEventListener("omni:lang",()=>{let n=(e,i)=>{let s=document.getElementById(e);s&&(s.title=g(i))};n("tb-home","Home"),n("tb-notif","Notifications"),n("tb-lang","Language"),n("tb-full","Fullscreen"),n("tb-switch","Open apps"),n("tb-apps","All apps");let t=document.getElementById("tb-offline");t&&(t.textContent=g("OFFLINE")),Ba(),za(),vn(),Qe(document.getElementById("screen"))});document.addEventListener("omni:nativeapps",()=>{!document.querySelector(".window:not(.min)")&&document.querySelector(".home.os")&&Qe(document.getElementById("screen"))});document.addEventListener("omni:accent",Ba);document.addEventListener("omni:theme",Gp);document.addEventListener("omni:wallpaper",za);window.addEventListener("resize",()=>{String(D.get("wallpaper","")).startsWith("my:")&&za()});gw();})();
/*! Bundled license information:

three/build/three.module.js:
  (**
   * @license
   * Copyright 2010-2024 Three.js Authors
   * SPDX-License-Identifier: MIT
   *)
*/
