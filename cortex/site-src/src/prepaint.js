(function(){var d=document;
/* Language and direction before the first paint, in the shape PRISM now uses: the URL's ?lang=, then the
   stored choice, then the device - matched the way src/i18n.js matches (exact tag, then base tag). Without
   this the shell's <html lang="en"> paints left-to-right and only flips when app.js loads, so every Arabic
   load showed a flash of the wrong layout with the Arabic already in the body. This decides nothing and
   stores nothing: setLang still owns the real choice, and a language it cannot load still fails loudly. */
try{var M=__LANGS__,RT={"ar":1,"he":1,"fa":1,"ur":1,"ps":1,"ku":1,"sd":1,"yi":1,"ug":1};
var hit=function(s){if(!s)return null;s=String(s).toLowerCase().trim();if(!s)return null;if(M[s])return M[s];var b=s.split("-")[0];return M[b]||null};
var q=null;try{q=new URLSearchParams(location.search).get("lang")}catch(e){}
var pick=hit(q);
if(!pick){try{pick=hit(localStorage.getItem("omni.lang"))}catch(e){}}
if(!pick){var tg=[];try{tg=(navigator.languages&&navigator.languages.length)?navigator.languages:[navigator.language||""]}catch(e){}
for(var i=0;i<tg.length&&!pick;i++)pick=hit(tg[i])}
if(!pick)pick="en";
d.documentElement.lang=pick;d.documentElement.dir=RT[pick]?"rtl":"ltr"}catch(e){}
function go(){try{var b=d.body,g=function(k){try{var v=localStorage.getItem('omni.'+k);return v==null?null:JSON.parse(v)}catch(e){return null}};
var A=__ACCENTS__;
var th=g('theme')||'emerald',ac=g('accent')||A[th]||'#10b981';
b.className+=' nt boot';b.dataset.theme=th;d.documentElement.style.setProperty('--accent',ac);b.dataset.icons=g('iconShape')||'auto';
/* The wallpaper is NOT painted here, and body[data-wallpaper] is NOT set here either. Painting it in the pre-paint step put a second full-screen
   picture on the way to the app - a coloured screen before the opening screen. Only the flat theme
   background is painted now, and app.js applies the wallpaper once the app is up, so the launch is
   one continuous background and then the app. */
var r=window.requestAnimationFrame||function(f){setTimeout(f,32)};r(function(){r(function(){b.classList.remove('nt')})})}catch(e){}}
if(d.body)go();else{var mo=new MutationObserver(function(){if(d.body){mo.disconnect();go()}});mo.observe(d.documentElement,{childList:true})}})();
