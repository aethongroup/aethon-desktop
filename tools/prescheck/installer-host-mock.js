/* A stand-in for the WebView2 host, for measuring the setup kit's page outside WebView2.
   The page is ui/index.html from setup-kit-v12.tgz (sha256 e3441d1f351a35e707042621fc2c36cd15e14b0268c9eacf2af389fb10a36299).
   It asks the host for two messages and nothing else: init (style + brand) makes the engine paint the
   installing/done screens, wizard makes wizard.js append the language and folder pages. Every box the
   checker measures comes from the kit's own style.css, template.html and style.json; this file adds no
   geometry of its own. Replace __STYLE__ with the style id you are measuring (minimal-light, dark-glass, ...).

   prescheck record --page http://127.0.0.1:8731/index.html \
     --pre "$(sed "s/__STYLE__/'minimal-light'/" installer-host-mock.js)" \
     --size 640x440 --name installer/minimal-light --out specs/installer-minimal-light.json
   (serve the unpacked kit's ui/ on 127.0.0.1:8731; a URL page needs a server because the engine fetches
   styles/<id>/style.json and styles/<id>/template.html, and a file:// page cannot fetch its own files.) */
window.aethonHost=(function(){var h=[];window.__mockPost=function(m){h.forEach(function(f){try{f(m)}catch(e){}});};
  return {send:function(m){window.__mockLog=window.__mockLog||[];window.__mockLog.push(m);},on:function(f){h.push(f);}};})();
setTimeout(function(){window.__mockPost({type:'init',style:__STYLE__,
  brand:{product:'DATUM',tagline:'Desktop suite',publisher:'DATUM',descriptor:''}});},60);
setTimeout(function(){window.__mockPost({type:'wizard',
  brand:{product:'DATUM',tagline:'Desktop suite',publisher:'DATUM'},dir:'C:\\\\Program Files\\\\DATUM',auto:false});},400);
