#!/usr/bin/env python3
"""The page's own side of the four bridges ORION 0.5.0 adds.

    python3 gate/bridges.py <command>

Every call here is made in the app's live WebView over its DevTools socket, so it is the page
asking the phone, not the shell pretending to be the page. Commands:
    ask-cam       the page calls getUserMedia for the camera alone and records the answer in
                  window.__gumCam
    ask-mic       the page calls getUserMedia for the microphone alone and records the answer
                  in window.__gumMic
    read-av       print both answers, settled or not
    download-data the page downloads a blob, which it hands to the phone as bytes
    download-http the page downloads an http URL, which the phone hands to the download manager
    notify        the page raises a notification through ORION_HOST.notifyOs
    open-window   the page opens a link in its own window, which belongs to the browser
    fit           every control on the desktop, scrolled to, is on screen and uncovered,
                  and the version chip does not sit on top of one
"""
import json
import subprocess
import sys
import time
import urllib.request

import websocket

PKG = 'com.aethon.orion'

JS = {
    # One track per probe, split on 2026-12-09. Asking for both in one call meant a device with a
    # camera and no microphone failed the camera proof too, and the error it printed was about audio
    # while the check it was blocking was about layout: a check reporting the wrong thing about the
    # wrong thing. Each track is now asked on its own and answered on its own, so the gate proves what
    # the device can do and names what it lacks.
    'ask-cam': ("window.__gumCam={state:'pending'};"
                "navigator.mediaDevices.getUserMedia({video:true})"
                ".then(function(s){window.__gumCam={state:'ok',tracks:s.getTracks().length,"
                "kinds:s.getTracks().map(function(t){return t.kind})}})"
                ".catch(function(e){window.__gumCam={state:'error',name:e.name,msg:String(e.message||e)}});"
                "'asked for the camera'"),
    'ask-mic': ("window.__gumMic={state:'pending'};"
                "navigator.mediaDevices.getUserMedia({audio:true})"
                ".then(function(s){window.__gumMic={state:'ok',tracks:s.getTracks().length,"
                "kinds:s.getTracks().map(function(t){return t.kind})}})"
                ".catch(function(e){window.__gumMic={state:'error',name:e.name,msg:String(e.message||e)}});"
                "'asked for the microphone'"),
    'read-av': ("JSON.stringify({cam:window.__gumCam||{state:'none'},"
                "mic:window.__gumMic||{state:'none'}})"),
    'download-data': ("(function(){var b=new Blob(['ORION gate download\\n'],{type:'text/plain'});"
                      "var u=URL.createObjectURL(b);var a=document.createElement('a');"
                      "a.href=u;a.download='orion-gate-download.txt';document.body.appendChild(a);"
                      "a.click();a.remove();return 'clicked'})()"),
    'download-http': ("(function(){var a=document.createElement('a');"
                      "a.href='https://example.com/';a.download='orion-gate-http.html';"
                      "document.body.appendChild(a);a.click();a.remove();return 'clicked'})()"),
    'notify': "window.ORION_HOST.notifyOs('ORION gate','a notification the page raised');'sent'",
    # The phone layout has to FIT the phone, and the ORION shell agent set the rule on
    # 2026-12-08: the grid snaps its own height to whole rows, so no tile is ever cut at
    # the grid's edge; the chevron is visible whenever the grid can scroll; no label is
    # clipped at any scroll position; and at 412x700 passing means a visible chevron over
    # a scrollable grid, not a shorter row. Measured at the top of the grid and again at
    # the bottom, because a label clipped at either end is a clipped label.
    # The contrast check needs the pixels BEHIND a label, and a label's own glyphs sit on
    # them. So the gate takes one screenshot with the labels painted and one with their
    # colour set to transparent - same layout, no glyphs - and measures the text colour
    # against what the second one shows. Restore puts the original colours back.
    # The app's own applyTheme does exactly this: it toggles the `light` class on <html>.
    # The wallpaper is chosen by CSS from that class, so setting it is what switching the
    # theme does to the page. Nothing here touches the app's stored setting.
    'theme-light': "document.documentElement.classList.add('light');'light'",
    'theme-dark': "document.documentElement.classList.remove('light');'dark'",
    # Two ways to take a label off the screen, because a shadow is painted from the glyph
    # shape and stays behind after the glyph's colour goes. labels-off takes the glyph
    # away and keeps the shadow: those are the pixels that really sit behind the text once
    # the shell adds one. labels-flat takes the shadow away too, which is the stricter
    # reading - the wallpaper with nothing of the label on it. The gate measures both.
    'labels-off': ("(function(){window.__gbLabels=[];"
                   "var g=document.getElementById('homegrid');if(!g)return 'no #homegrid';"
                   "var sp=[].slice.call(g.querySelectorAll('span'));var n=0;"
                   "for(var i=0;i<sp.length;i++){var e=sp[i],r=e.getBoundingClientRect();"
                   "if(r.width<4||r.height<4)continue;"
                   "window.__gbLabels.push([e,e.style.color,e.style.textShadow]);"
                   "e.style.color='transparent';n++;}"
                   "return 'glyphs hidden, shadows kept '+n})()"),
    # The wall behind the labels animates, so five captures of it are five different backdrops and the row
    # keeps the worst of them: on 2026-12-14 three recording runs on the same guest, same build and same
    # viewport disagreed by up to 2.41 on one label in the dark theme and 1.21 in the light. The wall is a
    # canvas - run 49266711424 measured 0 CSS animations and 1 canvas - so this pins the canvas to the frame
    # it is showing: the pixels are read once and put back on every frame, which keeps the page's own
    # animation loop running instead of replacing it. The first attempt replaced requestAnimationFrame
    # outright, and the fit probe that ran next could not reach the page target at all, so the run measured
    # nothing after it. A freeze that breaks the instrument is worse than the noise it removes.
    'wall-still': ("(function(){var out=[];"
                   "var c=document.querySelector('canvas');"
                   "if(!c){out.push('no canvas on the page, so there is no canvas wall to pin');}"
                   "else{var ctx=null;try{ctx=c.getContext('2d');}catch(e){}"
                   "if(!ctx){out.push('the canvas is not a 2d context, so its pixels cannot be read back');}"
                   "else{var snap=null;"
                   "try{snap=ctx.getImageData(0,0,c.width,c.height);}catch(e){out.push('the canvas pixels could not be read: '+e.name);}"
                   "if(snap){window.__gbWallSnap=snap;window.__gbWallCtx=ctx;"
                   "var pin=function(){try{ctx.putImageData(snap,0,0);}catch(e){}requestAnimationFrame(pin);};"
                   "requestAnimationFrame(pin);"
                   "out.push('canvas pinned to one frame ('+c.width+'x'+c.height+')');}}}"
                   "var n=0;if(document.getAnimations){var as=document.getAnimations();"
                   "for(var i=0;i<as.length;i++){try{as[i].pause();n++;}catch(e){}}}"
                   "out.push('paused '+n+' animation(s)');"
                   "return out.join(', ')})()"),
    # A DETERMINISTIC backdrop for the contrast capture. Pinning the live canvas pins whatever frame it
    # happened to be showing, so each run is internally still and externally random: G and H on the same
    # guest and the same build disagreed by 2.85 on Notes while two labels over the static part of the wall
    # agreed to 0.01. This fills the canvas with one colour and keeps filling it, so the pixels behind each
    # label are the same in every run. Approved by main on 2026-12-14 as an instrument change: no user sees
    # it, the shipped shell is untouched, and the live wall is still what the visual frames show.
    'wall-solid': ("(function(){var out=[];"
                   "var c=document.querySelector('canvas');"
                   "if(!c){out.push('no canvas on the page, so there is no wall to make deterministic');}"
                   "else{var ctx=null;try{ctx=c.getContext('2d');}catch(e){}"
                   "if(!ctx){out.push('the canvas is not a 2d context, so it cannot be filled');}"
                   "else{var col='#808080';window.__gbWallCtx=ctx;window.__gbWallSolid=true;"
                   "var fill=function(){if(!window.__gbWallSolid){return;}try{ctx.save();ctx.setTransform(1,0,0,1,0,0);"
                   "ctx.fillStyle=col;ctx.fillRect(0,0,c.width,c.height);ctx.restore();}catch(e){}"
                   "requestAnimationFrame(fill);};"
                   "requestAnimationFrame(fill);"
                   "out.push('canvas filled with '+col+' every frame ('+c.width+'x'+c.height+')');}}"
                   "var n=0;if(document.getAnimations){var as=document.getAnimations();"
                   "for(var i=0;i<as.length;i++){try{as[i].pause();n++;}catch(e){}}}"
                   "out.push('paused '+n+' animation(s)');"
                   "return out.join(', ')})()"),
    # Stops the fill and hands the canvas back to the page's own loop, which repaints the real wall on its
    # next frame. Without this the fill from one theme's capture would still be painted when the next theme's
    # wallpaper check reads the screen.
    'wall-live': ("(function(){window.__gbWallSnap=null;window.__gbWallSolid=false;return 'wall released'})()"),
    # A PROPOSAL, NOT A LOOK CHANGE. The dock labels sit on translucent glass over the wallpaper, so their
    # readability depends on what is behind it; a soft scrim confined to the label band makes the contrast
    # independent of that while leaving the glass alone. It is injected here rather than in the page so the
    # pair can be measured before anything ships, and it is a class on the html element so a run either has it
    # or does not. Measured on a dark wallpaper it is invisible by design, which is why the pair is taken on
    # the light theme: there it is the difference between legible and not, and a frame that looks the same
    # with and without it there would mean the class did not apply.
    'scrim-on': ("(function(){var id='gb-scrim';var st=document.getElementById(id);"
                 "if(!st){st=document.createElement('style');st.id=id;"
                 "st.textContent='html.gb-scrim .tb-pin{position:relative}"
                 "html.gb-scrim .tb-pin>.tb-lab::after{content:\\'\\';position:absolute;left:50%;top:50%;"
                 "transform:translate(-50%,-50%);width:calc(100% + 14px);height:calc(100% + 8px);"
                 "border-radius:999px;background:radial-gradient(ellipse 60% 60% at 50% 50%,"
                 "rgba(6,8,12,.62) 0%,rgba(6,8,12,.52) 45%,rgba(6,8,12,0) 100%);z-index:-1;pointer-events:none}';"
                 "document.head.appendChild(st);}"
                 "document.documentElement.classList.add('gb-scrim');"
                 "var n=document.querySelectorAll('.tb-lab').length;"
                 "return 'scrim on over '+n+' label(s) in the dock'})()"),
    'scrim-off': ("(function(){document.documentElement.classList.remove('gb-scrim');"
                  "return 'scrim off'})()"),
    'labels-flat': ("(function(){var a=window.__gbLabels||[];"
                    "for(var i=0;i<a.length;i++){a[i][0].style.textShadow='none';}"
                    "return 'shadows off '+a.length})()"),
    # THE PAGE RE-INKS ITS OWN LABELS WHILE THE FRAMES ARE BEING TAKEN, WHICH IS WHY ONLY ONE OF FIVE EVER
    # CARRIED ONE. site.html recomputes every label's ink ~40 ms after any text or structure change anywhere in
    # the document (inkSoon -> inkLabels; the clock and the system monitor tick every second) and writes
    # color/textShadow/webkitTextStroke/paintOrder inline - or clears them outright when it cannot read a
    # wallpaper image. Measured on run 49362364792's own frames: bare-1 has 0 bright pixels in the label band and
    # bare-2..5 have 549, the same count as the lit frames, so `labels-off` was undone within one frame. Hiding a
    # label is only good until the page's next ink pass. `labels-hold` takes the page's own inkLabels out of the
    # loop for the length of the capture block, so what the page chose is what every frame carries;
    # `labels-release` puts it back. It changes no colour and no layout: the labels keep the ink the page chose
    # for this viewport and theme.
    # WHICH WALL THE INK WAS CHOSEN FOR, beside the ink it chose. inkLabels() picks white or dark for each
    # label from a tone map built from one wallpaper image, and on 2026-12-17 the five home-grid labels came
    # out white on a near-white wall at 800x360/light: the gate refused to measure them, which is right, but
    # the log could not say whether the map read a dark wall or the choice itself was wrong. window.__inkUrl
    # is the key that map was built for (image|theme|viewport), so this prints the wall it thought it was
    # over and the ink each label got, instead of leaving a reader to infer both from the picture.
    # HAS THE PAGE FINISHED CHOOSING ITS INK FOR THIS SCREEN? inkLabels picks white or dark per label from a
    # tone map built from the wallpaper, and it re-inks ~40 ms after any change. The map's key carries the theme
    # and the viewport, so a map built for another theme answers nothing here - and until it is rebuilt the
    # labels keep the ink of the screen before. On 2026-12-17 that race produced two different readings of the
    # same page: white on a near-white wall at about 5:1 in one run, black on it at about 18:1 in another, with
    # nothing in the app between them. So the gate asks this before it holds the ink, and waits while the
    # answer is pending rather than holding whatever happened to be on screen.
    'ink-settle': ("(function(){"
                   "var key=(document.documentElement.classList.contains('light')?'|l|':'|d|')"
                   "+innerWidth+'x'+innerHeight;"
                   "var have=window.__inkUrl||'';"
                   "var pend=!!document.querySelector('#homegrid[data-inkpending]');"
                   "if(!have||have.indexOf(key)<0||pend){"
                   "try{if(typeof window.inkLabels==='function')window.inkLabels()}catch(e){}"
                   "return 'pending: the map field (window.__inkUrl) is '+JSON.stringify(have)+' and this screen is '+key+(pend?' (the page says pending)':'')}"
                   "return 'settled: the ink map is '+have})()"),
    'ink-report': ("(function(){var mw=window.__inkW||0,mh=window.__inkH||0,map=window.__inkMap||null;"
                   "var vw=innerWidth,vh=innerHeight;"
                   "var out={inkKey:window.__inkUrl||'',"
                   "theme:(document.documentElement.classList.contains('light')?'light':'dark'),"
                   "map:[mw,mh],labels:[].slice.call(document.querySelectorAll('.hg span')).map(function(sp){"
                   "var b=sp.getBoundingClientRect();var cs=getComputedStyle(sp);"
                   "var r={t:(sp.textContent||'').trim(),color:cs.color,"
                   "stroke:cs.webkitTextStrokeColor||'',"
                   "box:[Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)]};"
                   # The map's own reading of this box, by the rule inkLabels uses, so the report can be read
                   # against the colour the label actually got: a white label over a box the map calls light
                   # is a wrong choice, and a white label over a box the map calls dark is a wrong map.
                   "if(map&&mw&&mh){var x0=Math.max(b.left,0),x1=Math.min(b.right,vw),"
                   "y0=Math.max(b.top,0),y1=Math.min(b.bottom,vh);var ls=[];"
                   "for(var y=y0;y<=y1;y+=2)for(var x=x0;x<=x1;x+=2){"
                   "var ix=Math.floor(x/vw*mw),iy=Math.floor(y/vh*mh);"
                   "if(ix<0||iy<0||ix>=mw||iy>=mh)continue;ls.push(map[iy*mw+ix])}"
                   "if(ls.length){ls.sort(function(a,c){return a-c});"
                   "var Lw=ls[ls.length-1],Ld=ls[0];"
                   "var cw=1.05/(Lw+0.05),cd=(Ld+0.05)/0.05;"
                   "r.map={n:ls.length,Lw:+Lw.toFixed(3),Ld:+Ld.toFixed(3),"
                   "cw:+cw.toFixed(2),cd:+cd.toFixed(2),pick:(cw>=cd?'white':'black')}}}"
                   "return r})};"
                   "return JSON.stringify(out)})()"),
    'labels-hold': ("(function(){"
                    "if(window.__gbInkHold)return 'already held';"
                    "var g=document.getElementById('homegrid');"
                    "if(g&&g.hasAttribute('data-inkpending'))"
                    "return 'pending: the page is still choosing its ink';"
                    "if(typeof window.inkLabels!=='function')"
                    "return 'not held: the page has no inkLabels to hold';"
                    "window.__gbInkSaved=window.inkLabels;window.inkLabels=function(){};"
                    "window.__gbInkHold=true;"
                    "return 'held: the page will not re-ink until the block ends'})()"),
    'labels-release': ("(function(){"
                       "if(!window.__gbInkHold)return 'not held, so nothing to release';"
                       "if(window.__gbInkSaved)window.inkLabels=window.__gbInkSaved;"
                       "window.__gbInkSaved=null;window.__gbInkHold=false;"
                       "return 'released: the page inks its labels again'})()"),
    'labels-on': ("(function(){var a=window.__gbLabels||[];"
                  "for(var i=0;i<a.length;i++){a[i][0].style.color=a[i][1];"
                  "a[i][0].style.textShadow=a[i][2];}"
                  "window.__gbLabels=[];return 'restored '+a.length})()"),
    # The shell agent asked for the four numbers it cannot see from Chrome (2026-12-08):
    # the WebView's visualViewport height, the device pixel ratio, #desktop's clientHeight
    # and the grid's own height. It measures 398 px for the grid at the same viewport and the
    # device reported 420 and 452, and it will not keep tuning against a number it cannot
    # reproduce. So the device prints all four, plus the grid's rows, row gap and padding, so
    # a difference can be attributed rather than guessed at.
    'heights': ("(function(){var g=document.getElementById('homegrid'),"
                "d=document.getElementById('desktop');"
                "var cs=g?getComputedStyle(g):null,vv=window.visualViewport;"
                "return JSON.stringify({vw:innerWidth,vh:innerHeight,"
                "vvW:vv?Math.round(vv.width*100)/100:null,"
                "vvH:vv?Math.round(vv.height*100)/100:null,"
                "vvScale:vv?vv.scale:null,vvTop:vv?vv.offsetTop:null,"
                "dpr:window.devicePixelRatio||1,"
                "desktopH:d?d.clientHeight:null,"
                "desktopCSH:d?getComputedStyle(d).height:null,"
                "gridClientH:g?g.clientHeight:null,"
                "gridScrollH:g?g.scrollHeight:null,"
                "gridCSH:cs?cs.height:null,"
                "gridRectH:g?Math.round(g.getBoundingClientRect().height*100)/100:null,"
                "gridTop:g?Math.round(g.getBoundingClientRect().top*100)/100:null,"
                "rows:cs?cs.gridTemplateRows:null,rowGap:cs?cs.rowGap:null,"
                "pad:cs?cs.padding:null,box:cs?cs.boxSizing:null,"
                "envBottom:(function(){var p=document.createElement('div');"
                "p.style.cssText='position:fixed;left:-9999px;top:0;width:1px;height:1px;'"
                "+'padding-bottom:env(safe-area-inset-bottom);padding-top:env(safe-area-inset-top);';"
                "document.body.appendChild(p);var c=getComputedStyle(p);"
                "var v={top:c.paddingTop,bottom:c.paddingBottom};p.remove();return v})(),"
                "hostInsets:(function(){try{return JSON.parse(window.ORION_HOST.insets())}"
                "catch(e){return null}})(),"
                "gridPresent:!!g,"
                "bootCls:(document.getElementById('boot')||{}).className||null,"
                "gridCSBottom:cs?cs.bottom:null,"
                "gridRectBottom:g?Math.round(g.getBoundingClientRect().bottom*100)/100:null,"
                "iw:innerWidth,"
                "dockH:(document.getElementById('mdock')||{}).clientHeight||null,"
                "stackH:(document.getElementById('mxw')||{}).clientHeight||null,"
                "deskKids:(function(){if(!d)return null;var o=[],i,e,r;"
                "for(i=0;i<d.children.length;i++){e=d.children[i];r=e.getBoundingClientRect();"
                "if(r.height<1)continue;"
                "o.push({id:e.id||null,cls:(e.className||'').toString().slice(0,28),"
                "top:Math.round(r.top*100)/100,h:Math.round(r.height*100)/100,"
                "cs:getComputedStyle(e).height});}return o})(),"
                "ua:(navigator.userAgent||'').slice(0,120)})})()"),
    # THE LAYOUT THE PAGE IS IN, small enough to ask between frames. A stable screen is not the
    # same as the same layout: settled_frames waits for two byte-identical screenshots, and a frame
    # taken while a transient system bar is up is perfectly stable and still the wrong layout for
    # the next one. The wrapper pads by the system's insets (MainActivity.applyInsets reads
    # getInsets, not getInsetsIgnoringVisibility, so a swipe-revealed bar counts), the page relayouts
    # inside 844x318, and the grid shrinks from a 210 px box to a 102 px one - measured 2026-12-29.
    # The fit reading carries this state; run.sh asks for it again before the frames and refuses the
    # row when the two differ.
    'layout-state': ("(function(){var de=document.documentElement;"
                     "var ins=null;try{ins=JSON.parse(window.ORION_HOST.insets())}catch(e){}"
                     "return JSON.stringify({vw:innerWidth,vh:innerHeight,"
                     "cssVw:de.clientWidth,cssVh:de.clientHeight,"
                     "dpr:(window.devicePixelRatio||1),"
                     "theme:(de.classList.contains('light')?'light':'dark'),"
                     "insets:ins})})()"),
    'fit': ("(async function(){var de=document.documentElement,vw=innerWidth,vh=innerHeight;"
            # Which page is being judged, said by the page itself. On 9 Dec the fit gate reported
            # 770 px of 462 at 1280x740 with the chevron hidden while the shell owner read 554 of 462
            # with the chevron shown on the same live alias - and nothing in either report named the
            # build each had loaded, so the argument could not be settled. Every failure now carries
            # the page's own build stamp next to the viewport.
            "var mb=document.querySelector('meta[name=\"build\"]');"
            "var _pageBuild=mb?(mb.getAttribute('content')||''):'';var _pageUrl=location.href;"
            "function frame(){return new Promise(function(r){requestAnimationFrame(function(){requestAnimationFrame(r)})})}"
            "function nm(e){return ((e.getAttribute('aria-label')||e.textContent||e.tagName)+'')"
            ".replace(/\\s+/g,' ').trim().slice(0,26);}"
            # The launcher grid is #homegrid, built by the page's own JS. There is no renamed
            # grid: "hgridphone" is a <style> block id, and getElementById on it returns a
            # stylesheet that measures 0x0, which looks like a working probe measuring
            # nothing. The id is recorded so the output names the element it measured.
            "var grid=document.getElementById('homegrid');"
            "var out={vw:vw,vh:vh,pageBuild:_pageBuild,pageUrl:_pageUrl,gridFound:!!grid,gridId:(grid?grid.id:''),dpr:(window.devicePixelRatio||1),lang:(document.documentElement.lang||''),ua:(navigator.userAgent||'').slice(0,160)};"
            # The page's own viewport, read from inside the app, beside the wrapper's: the two
            # harnesses disagreed at 1280x740 with the same UA and the same nominal size (554 px of
            # scroll against 770), so the variable is the CSS viewport the app hands the page and
            # not the UA. These are the numbers that settle it: innerWidth/innerHeight, the layout
            # viewport, the visual viewport with its scale, the pixel ratio, and the wrapper's own
            # inset reading as the page sees it.
            "out.cssVw=document.documentElement.clientWidth;out.cssVh=document.documentElement.clientHeight;"
            "out.visualViewport=(window.visualViewport?{w:Math.round(visualViewport.width),h:Math.round(visualViewport.height),scale:visualViewport.scale}:null);"
            "out.hostInsets=(function(){try{return JSON.parse(window.ORION_HOST.insets())}catch(e){return 'unreachable: '+e}})();"
            "if(!grid){out.note='no #homegrid on this screen';}"
            "else{grid.scrollTop=0;await frame();var clip=grid.getBoundingClientRect();"
            "var tiles=[].slice.call(grid.querySelectorAll('button,.lapp')).filter(function(e){"
            "var r=e.getBoundingClientRect();return r.width>=24&&r.height>=24;});"
            "var scrollable=grid.scrollHeight>grid.clientHeight+1;"
            "out.tiles=tiles.length;out.scrollable=scrollable;"
            # Which groups the grid holds, by name and by tile count. A count alone ("24 tiles in
            # 5 groups") says a group exists and not which one, and a layout diff that cannot name
            # the extra group cannot say whether it came from the page or from the probe.
            "var hs=grid.querySelectorAll('.hgcat');out.catHeadN=hs.length;"
            "out.catHeads=[].map.call(hs,function(e){return (e.getAttribute('data-g')||'?')+':'+"
            "((e.textContent||'').replace(/\\s+/g,' ').trim().slice(0,20))});"
            "var cg={};for(var ti=0;ti<tiles.length;ti++){var cc=tiles[ti].getAttribute('data-g')||'?';"
            "cg[cc]=(cg[cc]||0)+1;}out.catCounts=cg;"
            "out.gridTop=Math.round(clip.top);out.gridBottom=Math.round(clip.bottom);"
            "out.gridClientH=grid.clientHeight;out.gridScrollH=grid.scrollHeight;"
            "out.scrollTopAtTop=Math.round(grid.scrollTop);"
            "function inside(r){return r.top>=clip.top-1&&r.bottom<=clip.bottom+1;}"
            "function scan(tag){var part=[],clipd=[],cov=[],covlab=[],fold=[],foldTop=[],foldBottom=[];"
            "for(var i=0;i<tiles.length;i++){var e=tiles[i],r=e.getBoundingClientRect();"
            "if(!inside(r)){var lbl=nm(e)+' '+Math.round(r.top)+'..'+Math.round(r.bottom);fold.push(lbl);"
            # Which edge the tile ran past. A tile that straddles the box's bottom edge at scroll top,
            # or its top edge at the bottom scroll position, is the fold of a scroll container and is
            # expected. One that straddles the other edge is content where the scroll cannot reach it.
            # Both used to land in one list called fold, and nothing in the reading said which edge -
            # on 15 Dec a tile at -4..60 (4 px above the top edge, at the bottom scroll position) read
            # as an ordinary fold entry while the field named "partial" held zero, because partial
            # never meant a partly visible tile: it means an icon or label outside its own tile.
            "if(r.top<clip.top-1){foldTop.push(lbl);}else{foldBottom.push(lbl);}"
            "continue;}"
            "var bits=[].slice.call(e.querySelectorAll('img,svg'));"
            "for(var b=0;b<bits.length;b++){var br=bits[b].getBoundingClientRect();"
            "if(br.height<1)continue;"
            "if(br.top<r.top-1||br.bottom>r.bottom+1||br.left<r.left-1||br.right>r.right+1){"
            "part.push(nm(e)+' '+bits[b].tagName.toLowerCase()+' '+Math.round(br.top)+'..'+Math.round(br.bottom)+'x'+Math.round(br.left)+'..'+Math.round(br.right)+' outside its own tile '+Math.round(r.top)+'..'+Math.round(r.bottom)+'x'+Math.round(r.left)+'..'+Math.round(r.right));}}"
            "var sp=e.querySelector('span');"
            "if(sp){var sr0=sp.getBoundingClientRect();"
            # A COVERED LABEL IS NOT A COVERED TILE. The check below asks elementFromPoint at the TILE's
            # centre, so a card that sits over a label but not over the middle of its tile passes every
            # rule this judge has - and then a contrast row reading that label's box gets zero change
            # between the lit and the bare frame, which reads as "the label was not painted". Measured
            # 2026-12-29 at 844x390/dark: the shell placed "Terminal" at 226,114 inside a grid of 66..168
            # and no painted frame carried it; the tile-centre check cannot tell a cover from a draw that
            # did not happen, so the label's own box is asked separately.
            "if(sr0.height>=1){var lx=Math.round(sr0.left+sr0.width/2),ly=Math.round(sr0.top+sr0.height/2);"
            "var lh=document.elementFromPoint(lx,ly);"
            "if(!lh||!(lh===sp||sp.contains(lh)||lh===e||e.contains(lh))){"
            "var lcn=(lh&&(lh.className&&lh.className.baseVal!==undefined?lh.className.baseVal:lh.className))||'';"
            "covlab.push(nm(e)+' label under '+((lh&&(lh.id||lcn||lh.tagName))||'nothing')"
            "+' at '+lx+','+ly+' of box '+Math.round(sr0.left)+'..'+Math.round(sr0.right)+'x'+Math.round(sr0.top)+'..'+Math.round(sr0.bottom));}}"
            "var sr=sp.getBoundingClientRect();"
            "if(sr.height<1){clipd.push(nm(e)+' label has no height at all');}"
            "else if(sr.top<r.top-1||sr.bottom>r.bottom+1||sr.left<r.left-1||sr.right>r.right+1){"
            "clipd.push(nm(e)+' label '+Math.round(sr.top)+'..'+Math.round(sr.bottom)+'x'+Math.round(sr.left)+'..'+Math.round(sr.right)+' outside its own tile '+Math.round(r.top)+'..'+Math.round(r.bottom)+'x'+Math.round(r.left)+'..'+Math.round(r.right));}}"
            "var x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);"
            "var h=document.elementFromPoint(x,y);"
            "if(!h||!(h===e||e.contains(h))){"
            # An SVG element's className is an SVGAnimatedString, not a string, so the old expression
            # printed "[object SVGAnimatedString]" as the name of whatever covered a tile - measured on run
            # 50467331093 at 412x684, where two tiles were covered and the row could not say by what. A row
            # that names the wrong thing is worse than one that names nothing.
            "var cn=(h&&(h.className&&h.className.baseVal!==undefined?h.className.baseVal:h.className))||'';"
            "cov.push(nm(e)+' under '+((h&&(h.id||cn||h.tagName))||'nothing'));}}"
            "out[tag+'_partial']=part.slice(0,8);out[tag+'_partialN']=part.length;"
            "out[tag+'_iconOut']=part.slice(0,8);out[tag+'_iconOutN']=part.length;"
            "out[tag+'_labelsClipped']=clipd.slice(0,8);out[tag+'_labelsClippedN']=clipd.length;"
            "out[tag+'_covered']=cov.slice(0,8);out[tag+'_coveredN']=cov.length;"
            "out[tag+'_labelCovered']=covlab.slice(0,8);out[tag+'_labelCoveredN']=covlab.length;"
            "out[tag+'_fold']=fold.slice(0,8);out[tag+'_foldN']=fold.length;"
            "out[tag+'_foldTop']=foldTop.slice(0,8);out[tag+'_foldTopN']=foldTop.length;"
            "out[tag+'_foldBottom']=foldBottom.slice(0,8);out[tag+'_foldBottomN']=foldBottom.length;"
            "out[tag+'_judged']=tiles.length-fold.length;}"
            "scan('top');"
            "out.firstRowWhole=tiles.length?inside(tiles[0].getBoundingClientRect()):null;"
            "var bottomOk=null;"
            "if(scrollable){"
            # A REACHABILITY VERDICT NEEDS A RECT READ AFTER THE SCROLL LANDED. On 15 Dec this probe
            # scrolled the grid to its end, read scrollTop 142, and then judged the last tile from a
            # rect at 354..418 - its position before the scroll - and answered false. In a WebView the
            # scroll offset can be applied on the compositor a frame or two after the property is set,
            # so one frame() is not evidence that the content moved. The probe now records the rects on
            # both sides of the scroll, waits up to ten frames for the tiles to move by the scroll
            # amount, and when they never do it records lastTileReachable as null with the reason,
            # which fit.py refuses to judge instead of turning into a false.
            "var firstBefore=(tiles.length?tiles[0].getBoundingClientRect().top:null);"
            "if(tiles.length){var lrB=tiles[tiles.length-1].getBoundingClientRect();"
            "out.lastTileBefore=nm(tiles[tiles.length-1])+' '+Math.round(lrB.top)+'..'+Math.round(lrB.bottom);}"
            "grid.scrollTop=grid.scrollHeight;"
            "await frame();"
            "out.gridScrollTopAfter=Math.round(grid.scrollTop);"
            "out.gridScrollHAfter=grid.scrollHeight;"
            "var moved=null,tries=0;"
            "while(tries<10){if(tiles.length&&firstBefore!==null){var ft=tiles[0].getBoundingClientRect().top;"
            "moved=firstBefore-ft;"
            "if(Math.abs(moved-out.gridScrollTopAfter)<=2){break;}}"
            "tries++;await frame();}"
            "out.scrollMovedPx=(moved===null?null:Math.round(moved));"
            "out.scrollConfirmed=(moved!==null&&Math.abs(moved-out.gridScrollTopAfter)<=2);"
            "clip=grid.getBoundingClientRect();"
            "out.gridBottomAfter=Math.round(clip.bottom);"
            "scan('bottom');"
            # REACHABILITY IS ABOUT THE GRID, NOT ABOUT ONE ELEMENT. The first version judged "the last tile"
            # - the last in DOM order - and on 2026-12-15 that element was REDLINE, which the grid's CSS
            # order puts at the TOP of the scrolled view: the reading said the last tile could not be
            # brought into view while the only thing wrong with it was that it was not last. DOM order is
            # not visual order here, so the verdict is now: the scroll landed, and no tile is left below
            # the box when the grid is scrolled to its end. The last tile in DOM order is still recorded,
            # named as what it is, as evidence.
            "var last=tiles[tiles.length-1];"
            "if(last){var lr=last.getBoundingClientRect();"
            "out.lastTile=nm(last);"
            "out.lastTileRectAfter=[Math.round(lr.top),Math.round(lr.bottom)];"
            "out.lastTileAfter=nm(last)+' '+Math.round(lr.top)+'..'+Math.round(lr.bottom);"
            "out.lastTileNote='the last tile in DOM order, which is not the last in visual order: the grid orders its groups in CSS, so no verdict is read from this element';"
            "if(!out.scrollConfirmed){out.lastTileReachable=null;"
            "out.lastTileWhy='the grid was scrolled to its end and read scrollTop '+out.gridScrollTopAfter+' px, but the tiles moved '+(moved===null?'not at all':Math.round(moved)+' px')+', so every tile rect is the one from before the scroll and whether the last row can be brought into view was not measured';}"
            "else{bottomOk=(out.bottom_foldBottomN===0);out.lastTileReachable=bottomOk;"
            "if(!bottomOk){out.lastTileWhy='with the grid scrolled to its end, '+out.bottom_foldBottomN+' tile(s) still sit below the box: '+out.bottom_foldBottom.join('; ');}}}"
            "grid.scrollTop=0;}else{out.bottom_partial=[];out.bottom_partialN=0;"
            "out.bottom_labelsClipped=[];out.bottom_labelsClippedN=0;"
            "out.bottom_covered=[];out.bottom_coveredN=0;out.bottom_fold=[];out.bottom_foldN=0;"
            "out.bottom_judged=0;bottomOk=true;}"
            "out.lastTileReachable=bottomOk;"
            "function readChev(){var e2=document.getElementById('gmore');"
            "if(!e2)return {state:'absent'};"
            "var c2=getComputedStyle(e2),r2=e2.getBoundingClientRect();"
            "var vis=parseFloat(c2.opacity)>0.5&&c2.visibility!=='hidden'&&c2.display!=='none'&&r2.height>2;"
            "return {state:vis?'visible':'hidden',opacity:c2.opacity,visibility:c2.visibility,display:c2.display,rect:[Math.round(r2.top),Math.round(r2.bottom)],inScreen:r2.top>=-1&&r2.bottom<=vh+1};}"
            "out.chevronFirst=readChev();"
            "await new Promise(function(r){setTimeout(r,500)});"
            "out.chevronSettled=readChev();"
            "out.chevronWaitMs=500;"
            "out.chevron=out.chevronSettled.state==='absent'?'no #gmore on the screen':out.chevronSettled.state;"
            "out.chevronRect=out.chevronSettled.rect;"
            "out.chevronInScreen=out.chevronSettled.inScreen;"
            "var cards=[];var ids=['mxw','mxnote'];"
            "for(var c=0;c<ids.length;c++){var el=document.getElementById(ids[c]);"
            "if(el){var cr=el.getBoundingClientRect();cards.push(ids[c]+' '+Math.round(cr.top)+'..'+Math.round(cr.bottom));}}"
            "out.cards=cards;"
            "var dock=document.getElementById('mdock');"
            "out.dock=[];out.dockPins=[];out.dockOverflow=null;out.dockRow=null;"
            "if(dock){"
            # The row is .tb-pins and nothing else. This used to fall back to the dock when
            # .tb-pins was missing, which compared the pins' right edge with the dock's and
            # reported a gap that was not there. A missing row is a fact to report, not a
            # different element to measure.
            "var pinsRow=dock.querySelector('.tb-pins');"
            "if(!pinsRow){out.dockRow={missing:'.tb-pins'};}"
            "else{"
            "var dr0=pinsRow.getBoundingClientRect();"
            "out.dockClip=[Math.round(dr0.top),Math.round(dr0.bottom),Math.round(dr0.left),Math.round(dr0.right)];"
            "out.dockOverflow={sw:pinsRow.scrollWidth,cw:pinsRow.clientWidth,sh:pinsRow.scrollHeight,ch:pinsRow.clientHeight};"
            # The row scrolls by design when there are more pins than fit, so the question is
            # not whether it overflows: it is whether a pin can be reached. Scroll to the end
            # first, then judge what is on screen and what a tap would land on there.
            "pinsRow.scrollLeft=pinsRow.scrollWidth;"
            "var dr=pinsRow.getBoundingClientRect();"
            "var pins=[].slice.call(pinsRow.querySelectorAll('button,a,[role=button]'));"
            "for(var p=0;p<pins.length;p++){var pe=pins[p];var pr=pe.getBoundingClientRect();"
            "var pl=((pe.getAttribute('aria-label')||pe.textContent||'')+'').replace(/\\s+/g,' ').trim().slice(0,24);"
            "if(!pl)continue;out.dock.push(pl);"
            "var vis=(pr.left>=dr.left-1&&pr.right<=dr.right+1&&pr.top>=dr.top-1&&pr.bottom<=dr.bottom+1);"
            "var cx=(pr.left+pr.right)/2,cy=(pr.top+pr.bottom)/2;var hit=null;"
            "if(cx>=0&&cy>=0&&cx<window.innerWidth&&cy<window.innerHeight){"
            "var at=document.elementFromPoint(cx,cy);hit=!!(at&&(at===pe||pe.contains(at)));}"
            "out.dockPins.push({t:pl,visible:vis,hit:hit,cx:Math.round(cx),cy:Math.round(cy)});}"
            "var cs=getComputedStyle(pinsRow);"
            # ORION could not reproduce a 223 px dock row from the same v338 tree in Chrome, so the
            # row's identity and the properties that could make it narrow travel with the reading:
            # which element it is, and what the browser says its display, wrapping, overflow and gap are.
            "out.dockRow={selector:'.tb-pins',id:(pinsRow.id||''),cls:(pinsRow.className||''),scrollLeft:pinsRow.scrollLeft,scrollWidth:pinsRow.scrollWidth,clientWidth:pinsRow.clientWidth,display:cs.display,flexWrap:cs.flexWrap,overflowX:cs.overflowX,gap:cs.gap,padding:cs.padding};"
            "}}}"
            "out.theme=document.documentElement.classList.contains('light')?'light':'dark';"
            # The dock skin, by name. A launcher height, a fold count and a reachability boundary
            # are all decided by the look the shell is wearing as well as by the renderer and the
            # pinned set: on 15 Dec two honest measurements of this page disagreed by 12 px on
            # renderer text metrics and by 31 px on the pinned set, and neither reading said which
            # look it had. Recorded so a reading can be compared with another one.
            "out.look=document.documentElement.getAttribute('data-look')||((typeof S!=='undefined'&&S.settings&&S.settings.look)||'');"
            "out.wallpaper=null;out.labels=[];"
            "if(out.gridFound){"
            "var wall=null;var cands=[].slice.call(document.querySelectorAll('#desktop,#desktop *'));"
            "for(var w2=0;w2<cands.length;w2++){var ce=cands[w2];var cw2=getComputedStyle(ce);"
            "var bi=cw2.backgroundImage||'';"
            "if(bi.indexOf('url(')>=0){var rr2=ce.getBoundingClientRect();"
            "if(rr2.width*vh>vw*vh*0.5||rr2.height*vh>vh*vh*0.5){wall={url:bi,cls:(ce.className||'')+'',id:ce.id||'',rect:[Math.round(rr2.top),Math.round(rr2.bottom)]};break;}}}"
            "out.wallpaper=wall;"
            "for(var t2=0;t2<tiles.length;t2++){var te=tiles[t2];var tr=te.getBoundingClientRect();"
            "if(tr.bottom>clip.bottom+1||tr.top<clip.top-1)continue;"
            "var sp2=te.querySelector('span');if(!sp2)continue;"
            "var sr2=sp2.getBoundingClientRect();"
            "if(sr2.height<4||sr2.width<4)continue;"
            "var col=getComputedStyle(sp2).color;"
            "var cs2=getComputedStyle(sp2);"
            "out.labels.push({t:(sp2.textContent||'').trim().slice(0,24),"
            "x:Math.round(sr2.left),y:Math.round(sr2.top),w:Math.round(sr2.width),h:Math.round(sr2.height),c:col,"
            "sh:cs2.textShadow||'none',bg:cs2.backgroundColor||'',bgi:cs2.backgroundImage||'none'});}"
            "}"
            "var chip=null,all=[].slice.call(document.querySelectorAll('*'));"
            "for(var k=0;k<all.length;k++){var t=(all[k].textContent||'').replace(/\\s+/g,' ').trim();"
            "if(/^ORION v?[0-9]+[.][0-9]+[.][0-9]+/.test(t)&&all[k].children.length<=3&&t.length<48){chip=all[k];break;}}"
            "out.chipPresent=false;var chipNote='absent: no version element in the DOM';"
            "if(chip){out.chipPresent=true;var cb=chip.getBoundingClientRect(),hits=[];"
            "var ctrls=[].slice.call(document.querySelectorAll('button,a,[role=button]'));"
            "for(var j=0;j<ctrls.length;j++){var q=ctrls[j].getBoundingClientRect();"
            "if(cb.left<q.right&&cb.right>q.left&&cb.top<q.bottom&&cb.bottom>q.top)hits.push(nm(ctrls[j]));}"
            "chipNote=hits.length?('overlaps '+hits.slice(0,4).join(', ')):'clear';}"
            # The wallpaper can be a motion layer, not a file: since orion-web-v363 the default wall is
            # one of ten canvas designs, so #wall carries no background-image at all and the old
            # wallpaper rule (a URL that names the theme) could never pass again. The layer is read
            # instead: where it is, whether it covers the screen, and the mean luma of its own pixels.
            # A canvas is the one thing whose theme cannot be faked by a class name, so the judge
            # compares what it actually painted against the theme the page says it is in.
            "out.motion=(function(){var cv=document.querySelector('#wall canvas.wm-canvas')||document.querySelector('canvas.wm-canvas');"
            "if(!cv)return null;var c3=getComputedStyle(cv),r3=cv.getBoundingClientRect();"
            "var vis=parseFloat(c3.opacity)>0.5&&c3.display!=='none'&&c3.visibility!=='hidden'&&r3.width>vw*0.5&&r3.height>vh*0.5;"
            "var lum=null,why='',n=0;"
            "try{var ctx=cv.getContext('2d');var xs=[0.1,0.5,0.9],ys=[0.1,0.5,0.9],tot=0;"
            "for(var xi=0;xi<3;xi++)for(var yi=0;yi<3;yi++){var dd=ctx.getImageData(Math.floor(xs[xi]*(cv.width-1)),Math.floor(ys[yi]*(cv.height-1)),1,1).data;"
            "tot+=0.2126*dd[0]+0.7152*dd[1]+0.0722*dd[2];n++;}lum=Math.round(tot/n);}catch(e){why=''+e}"
            "return {present:true,visible:vis,rect:[Math.round(r3.left),Math.round(r3.top),Math.round(r3.width),Math.round(r3.height)],"
            "bitmap:[cv.width,cv.height],luma:lum,samples:n,why:why};})();"
            "out.chip=chipNote;"
            # #homegrid is the DESKTOP ICON GRID - the pinned set, four tiles on a phone and five at
            # desktop width, because pins() drops System Monitor below 430 px. The launcher, the full app
            # list, is a different element (#shelf .lgrid2 .lapp) that only exists while the shelf is
            # open, so it is counted LAST, after every other reading, and the shelf is closed again.
            # Without this the probe called the desktop icon grid "the launcher" and judged a correct
            # desktop by a launcher's floor: 5 tiles against a floor of 8, on a page with 39 apps.
            "try{if(typeof openShelf==='function'){openShelf();await frame();await frame();"
            "out.launcherTiles=document.querySelectorAll('#shelf .lgrid2 .lapp').length;"
            "if(typeof closeShelf==='function')closeShelf();}else{out.launcherTiles=-1;}}"
            "catch(e){out.launcherTiles=-1;out.launcherWhy=''+e;}"
            "return JSON.stringify(out);})()"),
    # A cheap count, for watching the launcher appear without scrolling anything: the fit
    # probe scrolls the grid to its bottom and back, which is not what a timing sample wants.
    # The count alone cannot tell a late paint from a reflow, so the reading carries the grid's
    # own box and the row structure: a tile that lands inside a grid already laid out for it
    # leaves scrollHeight and the row count alone, a reflow moves them.
    'gridtiles': ("(function(){var g=document.getElementById('homegrid');"
                   "if(!g)return JSON.stringify({found:false,t:0,id:''});"
                   "var ts=[].slice.call(g.querySelectorAll('button,.lapp'));"
                   "var tops={},rows=0,lastTop=null;"
                   "for(var i=0;i<ts.length;i++){var y=Math.round(ts[i].getBoundingClientRect().top);"
                   "if(!(y in tops)){tops[y]=1;rows++;}lastTop=y;}"
                   "return JSON.stringify({found:true,id:g.id,t:ts.length,rows:rows,"
                   "sh:g.scrollHeight,ch:g.clientHeight,cw:g.clientWidth,lastTop:lastTop,"
                   "lastRow:ts.length?ts.filter(function(e){return Math.round(e.getBoundingClientRect().top)===lastTop}).length:0});})()"),
    'hide-chevron': ("(function(){var s=document.getElementById('gate-hide-chevron');"
                      "if(!s){s=document.createElement('style');s.id='gate-hide-chevron';"
                      "s.textContent='#gmore{opacity:0 !important;visibility:hidden !important}';"
                      "document.head.appendChild(s);}'hidden';})()"),
    'show-chevron': ("(function(){var s=document.getElementById('gate-hide-chevron');"
                      "if(s)s.remove();return 'shown';})()"),
    # The chevron control needs a grid that really scrolls, and it used to borrow the build's own overflow:
    # at 1280x740 this build puts five tiles in a grid that fits, so on 12 December the control reported
    # GATE BROKEN and exited 1 on every run - a red nobody could act on, which is the same failure as a green
    # nobody should trust. A planted control has to plant its premise too, so this clones the grid's own tiles
    # until the box overflows and reports what it did. It adds nothing to the page the product ships: the
    # clones are marked, removed again by clear-overflow, and the app is restarted before anything below runs.
    'force-overflow': ("(function(){var g=document.getElementById('homegrid');"
                       "if(!g)return JSON.stringify({err:'no homegrid'});"
                       "var t=[].slice.call(g.querySelectorAll('button,.lapp'));"
                       "if(!t.length)return JSON.stringify({err:'no tiles'});"
                       "var made=0,rounds=0;"
                       "while(g.scrollHeight<=g.clientHeight+1&&rounds<200){"
                       "for(var i=0;i<t.length&&g.scrollHeight<=g.clientHeight+1;i++){"
                       "var c=t[i].cloneNode(true);c.setAttribute('data-gate-clone','1');"
                       "g.appendChild(c);made++;}rounds++;}"
                       "return JSON.stringify({made:made,sh:g.scrollHeight,ch:g.clientHeight,scrolls:g.scrollHeight>g.clientHeight+1});})()"),
    'clear-overflow': ("(function(){var n=0;"
                       "[].slice.call(document.querySelectorAll('[data-gate-clone]')).forEach(function(e){e.remove();n++;});"
                       "return 'removed '+n;})()"),
    # A launcher a person has filled. buildHomeGrid() draws pins() and nothing else, so the default five
    # apps fit at every size this gate tests and the chevron rule has no scrolling grid to judge. On 12
    # December the shell lane found the chevron's real defect by pinning the whole catalogue, which this
    # gate could not have done: it measured a launcher with five apps on it. These plant the premise in the
    # app's own settings and save it through the page's own save(), so a restart builds the grid from
    # stored pins exactly the way a person's filled launcher would be built.
    # WHERE THE PAGE PUTS ITS OWN VERSION LINE, in device pixels. The accessibility dump reports the line's
    # text but not its position on this image (bounds [0,0][0,0]), so the manual-update row could not aim a tap
    # at it and reported NOT MEASURED on 48945800452 and again on 2026-12-14. The page is the authority on its
    # own layout: this asks it, and converts CSS pixels to the device pixels `input tap` takes.
    # WHERE THE PAGE PUTS ITS OWN VERSION LINE, and where the screen does. A page rect is in the page's own
    # pixels and the page does not start at the top of the screen: MainActivity pads the root by the platform
    # insets and the WebView shrinks inside it, so a tap aimed from the rect alone lands above the control -
    # FERRY lost two verdicts to a 2-pixel miss on a 48-pixel origin. ORION_HOST.insets() is the wrapper's own
    # measurement in px (MainActivity.java:355 in the file after this change, 352 before it), so it is added after the density factor, not before it.
    # `hit` is the page naming what is at that point, because a near miss and a wrong control look identical
    # afterwards.
    'version-line-rect': (r'''(function(){try{
var dpr=window.devicePixelRatio||1;
/* THE LINE IS NATIVE. MainActivity builds a TextView over the WebView (MainActivity.java:622-623 after this change,
   583-600 before it), so the page
   can never report where it is: a DOM probe answers "no ORION version line on the page" for a line that is
   plainly on screen. The wrapper is the authority on its own view, so ask it first. */
try{
  var raw=window.ORION_HOST.versionLineRect();
  var d=JSON.parse(raw);
  if(d&&d.w>1&&d.h>1){
    return JSON.stringify({cx:Math.round(d.x+d.w/2),cy:Math.round(d.y+d.h/2),dpr:dpr,
      origin:[0,0],originSource:'wrapper-view',hit:'native version line',
      text:'native view '+d.w+'x'+d.h+' at '+d.x+','+d.y,
      css:[d.x,d.y,d.w,d.h]});
  }
  if(d)return JSON.stringify({err:'the wrapper reports its version line at '+d.x+','+d.y+' with size '+d.w+'x'+d.h+', so it is not on screen to tap',wrapper:d});
}catch(e){}
/* A product whose line is drawn by the page still answers through this fallback. */
var re=/ORION\s+\d+\.\d+/;
var cands=[];
function walk(root){
  var all=root.querySelectorAll('*');
  for(var i=0;i<all.length;i++){
    var e=all[i];
    if(e.shadowRoot){try{walk(e.shadowRoot)}catch(x){}}
    var tx=(e.textContent||'').trim();
    if(!re.test(tx))continue;
    var deeper=false;
    for(var j=0;j<e.children.length;j++){
      var c=e.children[j];
      if(re.test((c.textContent||'').trim())){deeper=true;break}
    }
    if(deeper)continue;
    cands.push(e);
  }
}
walk(document);
if(!cands.length)return JSON.stringify({err:'no ORION version line in the page DOM and the wrapper reported none (ORION draws it as a native view, so this is expected on a wrapper without versionLineRect())',candidates:0});
var best=null,bestA=1e18;
for(var k=0;k<cands.length;k++){
  var r0=cands[k].getBoundingClientRect();
  if(r0.width<2||r0.height<2)continue;
  var a0=r0.width*r0.height;
  if(a0<bestA){bestA=a0;best=cands[k]}
}
if(!best)return JSON.stringify({err:'the page carries '+cands.length+' element(s) with the version text and none is laid out with a size',candidates:cands.length});
var q=best.getBoundingClientRect();
var vv=window.visualViewport||{offsetLeft:0,offsetTop:0};
var ox=0,oy=0,src='none';
try{var ins=JSON.parse(window.ORION_HOST.insets());
if(ins&&typeof ins.left==='number'&&typeof ins.top==='number'){ox=ins.left;oy=ins.top;src='host-insets'}}catch(e){}
var cx=Math.round((q.left+q.width/2+(vv.offsetLeft||0))*dpr+ox);
var cy=Math.round((q.top+q.height/2+(vv.offsetTop||0))*dpr+oy);
var hitEl=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);
return JSON.stringify({cx:cx,cy:cy,dpr:dpr,origin:[ox,oy],originSource:src,
hit:hitEl?((hitEl.id||hitEl.className||hitEl.tagName||'')+' '+(hitEl.textContent||'').trim().slice(0,30)):'nothing at that point',
text:(best.textContent||'').trim().slice(0,40),
css:[Math.round(q.left),Math.round(q.top),Math.round(q.width),Math.round(q.height)]})
}catch(e){return JSON.stringify({err:''+e})}})()'''),
    'pin-all': ("(function(){try{var ids=(typeof appIds==='function')?appIds():Object.keys(APPDEF);"
                "if(!ids||!ids.length)return JSON.stringify({err:'the page offers no app ids'});"
                "if(!S.settings)S.settings={};if(!S.settings.mx)S.settings.mx={};"
                "S.settings.mx.pins=ids.slice();"
                "try{save(true)}catch(e){}"
                "try{buildHomeGrid()}catch(e){}"
                "var g=document.getElementById('homegrid');"
                "var n=g?g.querySelectorAll('button,.lapp').length:0;"
                "return JSON.stringify({pinned:ids.length,tiles:n,sh:g?g.scrollHeight:0,"
                "ch:g?g.clientHeight:0,scrolls:g?g.scrollHeight>g.clientHeight+1:false});"
                "}catch(e){return JSON.stringify({err:''+e})}})()"),
    # AND THE DOCK IS REDRAWN. Run 50544672133 failed its own control case with "the dock holds all 4 pins
    # (344 of 344 px) and still draws a +18 chip": the store had gone back to the defaults, but this bridge
    # only rebuilt the home grid, so the chip the overflow case had drawn stayed on a dock that no longer
    # overflowed. The app does not have that bug - its own unpin path calls renderDock() (site.html:7916) -
    # so the probe was the thing leaving a stale chip, and it now redraws the dock the way the app does.
    'restore-pins': ("(function(){try{if(S.settings&&S.settings.mx){delete S.settings.mx.pins;"
                     "try{save(true)}catch(e){}try{buildHomeGrid()}catch(e){}"
                     "try{renderDock()}catch(e){}}"
                     "var n=(typeof pins==='function')?pins().length:null;"
                     "return JSON.stringify({restored:true,pins:n});}catch(e){return JSON.stringify({err:''+e})}})()"),
    # What a person's pins look like in the two places they can survive a kill: the shell's own store, and
    # the dock that draws them. The grid cannot answer this. Since 2026-12-19 the launcher's tiles are the
    # app list (index.html: HOME_APPS, eight of them) and the dock is the shortcuts, so a restarted app that
    # carries eight tiles is the app list doing its job, not lost pins - run 50532587544 read "8 of 24 tiles"
    # and called it lost pins for that reason. The store is read raw (S.settings.mx.pins, not pins(), which
    # falls back to DEFPINS) so a store that lost its pins cannot hide behind that fallback, and the dock is
    # read as the ids it drew plus the +N chip that carries the rest.
    # The dock's own "there are more" control: the +N chip the shell draws when the pins do not fit. Since the
    # grid became the app list on 2026-12-19, the dock is the only row that grows with pins, so this chip - not
    # the grid's chevron - is what a person uses to reach the rest. It is read with its own visibility and hit
    # test, and with the arithmetic a person would check: the number on it has to be the pins that are not on
    # the dock.
    'dock-more': ("(function(){try{"
                   "var d=document.getElementById('mdock');"
                   "if(!d)return JSON.stringify({err:'there is no dock on this screen'});"
                   "var ob=d.querySelector('.mdk.more');"
                   "var vis=d.querySelectorAll('[data-a],[data-pin],.tb-pin');"
                   "var ids=[];[].forEach.call(vis,function(b){var id=b.getAttribute('data-a')||b.getAttribute('data-pin');if(id&&ids.indexOf(id)<0)ids.push(id)});"
                   "var row=d.querySelector('.tb-pins');"
                   "var r=ob?ob.getBoundingClientRect():null;"
                   "var cx=r?Math.round(r.left+r.width/2):null,cy=r?Math.round(r.top+r.height/2):null;"
                   "var hit=null;if(ob&&cx!==null){var el=document.elementFromPoint(cx,cy);hit=!!(el&&(el===ob||ob.contains(el)));}"
                   "var st=ob?getComputedStyle(ob):null;"
                   "return JSON.stringify({present:!!ob,text:ob?String(ob.textContent||'').trim():null,"
                   "visible:ob?!!(r&&r.width>0&&r.height>0&&st.display!=='none'&&st.visibility!=='hidden'):false,"
                   "hit:hit,cx:cx,cy:cy,dock:ids.length,"
                   "overflow:row?{sw:row.scrollWidth,cw:row.clientWidth}:null,"
                   "pins:(typeof pins==='function')?pins().length:null,"
                   "launcherTiles:(typeof APPDEF!=='undefined')?Object.keys(APPDEF).length:null});"
                   "}catch(e){return JSON.stringify({err:''+e})}})()"),
    'pins-state': ("(function(){try{"
                   "var raw=(S&&S.settings&&S.settings.mx&&Array.isArray(S.settings.mx.pins))?S.settings.mx.pins.slice():null;"
                   "var d=document.getElementById('mdock');"
                   "var dock=[];if(d){[].forEach.call(d.querySelectorAll('[data-a],[data-pin],.tb-pin'),function(b){var id=b.getAttribute('data-a')||b.getAttribute('data-pin');if(id&&dock.indexOf(id)<0)dock.push(id)});}"
                   "var more=d?d.querySelector('.mdk.more'):null;"
                   "var chip=more?String(more.textContent||'').replace(/\\s+/g,''):null;"
                   "return JSON.stringify({store:raw,dock:dock,chip:chip,"
                   "defpins:(typeof DEFPINS!=='undefined'?DEFPINS.slice():null),"
                   "hasStore:!!(S&&S.settings&&S.settings.mx&&Object.prototype.hasOwnProperty.call(S.settings.mx,'pins'))});"
                   "}catch(e){return JSON.stringify({err:''+e})}})()"),
    # The Performance panel's own state, read from the page rather than from a line a probe invents. The shell
    # keeps PERF{data,loaded,why,waiting,since} and fills it through hostCall('perfJson'), retrying on its own
    # clock; that state is what a person sees in the panel, so it is the row's subject. The "[perf] host=" line
    # in logcat comes from the wrapper's own gate probe (MainActivity.java:660), which is a different subject:
    # judging it judges the wrapper's interface lifecycle and calls the answer the page's.
    'perf-panel': ("(function(){try{"
                   "if(typeof perfLoad==='function'){try{perfLoad(0)}catch(e){}}"
                   "var P=(typeof PERF!=='undefined')?PERF:null;"
                   "if(!P)return JSON.stringify({err:'the page keeps no PERF state'});"
                   "var d=P.data||null;"
                   "return JSON.stringify({loaded:!!P.loaded,waiting:!!P.waiting,why:P.why||'',"
                   "data:d?{cpu:d.cpu||null,policies:(d.cpufreq&&d.cpufreq.policies)?d.cpufreq.policies.length:0,"
                   "turbo:(d.cpufreq&&typeof d.cpufreq.turbo!=='undefined')?d.cpufreq.turbo:null,"
                   "thermal:(d.thermal||[]).length}:null});"
                   "}catch(e){return JSON.stringify({err:''+e})}})()"),
    'open-window': "window.open('https://example.com/','_blank');'opened'",
}


def adb(*args):
    return subprocess.run(['adb', *args], capture_output=True, text=True).stdout


def pid(quiet=False):
    """The app's pid, waiting for it to appear and saying how long that took.

    The wait is not the same as an answer: a start that needs two seconds is fine, and a process
    that never appears is a different finding. So the wait is bounded, its length is printed, and
    the number of process rows read is printed too - a ps that returned nothing at all and a ps
    that returned rows with no match are not the same failure, and the old code could not tell
    them apart.
    """
    t0 = time.time()
    rows = 0
    for _ in range(40):
        # pidof first: it answers with the pid and nothing to parse. ps -A is the fallback, because a
        # pidof that is missing or refuses on this image must not read as "the app is not running".
        direct = (adb('shell', 'pidof', PKG) or '').split()
        if direct and direct[0].isdigit():
            waited = time.time() - t0
            if not quiet:
                print('the app process was running after %.1f s (pidof %s)' % (waited, direct[0]))
            return direct[0]
        out = adb('shell', 'ps', '-A')
        lines = [ln for ln in out.splitlines() if ln.strip()]
        rows = max(rows, len(lines))
        for ln in lines:
            parts = ln.split()
            if len(parts) >= 9 and parts[-1] == PKG:
                waited = time.time() - t0
                if not quiet:
                    print('the app process was running after %.1f s (pid %s from ps -A)' % (waited, parts[1]))
                return parts[1]
        time.sleep(3)
    waited = time.time() - t0
    print('the app process did not appear in %.0f s of polling ps -A (%d rows read at most)' % (waited, rows))
    # What the phone says happened, printed before the verdict: an exit-info kind names a crash or
    # an ANR, and the crash buffer carries the exception. "Not running" on its own is not evidence.
    exit_info = adb('shell', 'dumpsys', 'activity', 'exit-info', PKG)
    print('--- dumpsys activity exit-info %s' % PKG)
    for ln in (exit_info or '').strip().splitlines()[:40]:
        print('  %s' % ln.rstrip())
    crash = adb('shell', 'logcat', '-d', '-b', 'crash')
    print('--- logcat -b crash')
    for ln in (crash or '').strip().splitlines()[-60:]:
        print('  %s' % ln.rstrip())
    kind = ''
    for ln in (exit_info or '').splitlines():
        u = ln.upper()
        if 'REASON' in u or 'CRASH' in u or 'ANR' in u:
            if 'CRASH' in u and 'CRASH' not in kind:
                kind = 'CRASH'
            elif 'ANR' in u and not kind:
                kind = 'ANR'
    print('the app is not running: %s' % (kind or 'exit-info named no crash and no ANR'))
    return ''


def pages(pid_):
    """Every page target the app exposes, the bundle's own page first.

    A WebView can hold more than one page target, and the app does: on run 47958697507 it
    logged two layouts, 412x732 and 0x0, and this used to return whichever came first, so a
    blank instance could answer for the launcher. Order by url so the bundle's own page is
    tried first, and never assume the first target is the right one.
    """
    for attempt in range(6):
        try:
            subprocess.run(['adb', 'forward', 'tcp:9222',
                            'localabstract:webview_devtools_remote_' + pid_],
                           check=True, capture_output=True)
            tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=10))
            found = [t for t in tabs if t.get('type') == 'page']
            if found:
                found.sort(key=lambda t: 0 if '/www/index.html' in (t.get('url') or '') else 1)
                return found
        except Exception as exc:
            print('retry %d %s' % (attempt, str(exc)[:60]))
        time.sleep(4)
    return []


def page(pid_):
    found = pages(pid_)
    return found[0] if found else None


def evaluate(target, expr):
    """Run one expression on one page target and return its value as a string."""
    ws = websocket.create_connection(target['webSocketDebuggerUrl'],
                                     suppress_origin=True, timeout=90)
    ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                        'params': {'expression': expr, 'awaitPromise': True,
                                   'returnByValue': True, 'userGesture': True}}))
    while True:
        reply = json.loads(ws.recv())
        if reply.get('id') == 1:
            break
    result = reply.get('result', {}).get('result', {})
    value = result.get('value')
    if value is None and 'description' in result:
        raise RuntimeError('the page raised %s' % result['description'])
    return str(value)


def layers_report(ws):
    """What the compositor says it is compositing, read from the page's own socket.

    THE COUNT HAS TO COME FROM THE GLASS. On 2026-12-29 a headless Chrome said the shell composites
    the whole desktop in one 844x390 content layer, and that is a fact about a browser whose page is
    not the app's - a different window, a different renderer (software, no GPU), and a grid box 210 px
    tall where the app's was 102. The same question asked inside the WebView is answered by the same
    devtools domain, so the gate asks it there: LayerTree.enable, then the tree the compositor
    publishes, with each layer's own stated reasons.

    A tree that never arrives is a FAIL, not a zero. Zero layers is indistinguishable from "the
    domain never answered" and would read as "the page composites nothing", so an empty answer comes
    back as a sentence saying it was not measured. The nudge is one style write that touches
    compositing and is undone in the same expression, for an image that publishes no tree until
    something changes.
    """
    seq = [900]

    def nxt():
        seq[0] += 1
        return seq[0]

    def wait_for(reply_id, budget=6.0, seen=None):
        end = time.time() + budget
        while time.time() < end:
            try:
                msg = json.loads(ws.recv())
            except Exception as exc:
                return None, 'the page socket stopped answering: %s' % exc
            if msg.get('method') == 'LayerTree.layerTreeDidChange' and seen is not None:
                for L in (msg.get('params') or {}).get('layers') or []:
                    seen[L['layerId']] = L
            if seen is not None and seen:
                # A tree has arrived: that is the answer this call was waiting for, whether or not the
                # reply it asked for has been read yet.
                return msg, ''
            if reply_id is not None and msg.get('id') == reply_id:
                return msg, ''
        return None, 'no reply within %.0fs' % budget

    tree = {}
    ws.send(json.dumps({'id': nxt(), 'method': 'LayerTree.enable'}))
    _, why = wait_for(None, 3.0, tree)
    # A TREE ARRIVES IN PIECES. layerTreeDidChange carries the layers that changed, not the whole tree:
    # the first event at this viewport held 4 records and the tree behind it held 26, and reading one
    # event as the tree is how a report says "one content layer" about a screen composited in 26. So the
    # events are unioned over a settle window that extends while the count is still growing, and the
    # count reported is what the union holds.
    if tree:
        settle_until = time.time() + 1.5
        before = len(tree)
        while time.time() < settle_until:
            try:
                msg = json.loads(ws.recv())
            except Exception:
                break
            if msg.get('method') == 'LayerTree.layerTreeDidChange':
                for L in (msg.get('params') or {}).get('layers') or []:
                    tree[L['layerId']] = L
                if len(tree) != before:
                    before = len(tree)
                    settle_until = time.time() + 1.5
    if not tree:
        ws.send(json.dumps({'id': nxt(), 'method': 'Runtime.evaluate', 'params': {
            'expression': "(function(){var d=document.documentElement;"
                          "d.style.transform='translateZ(0)';d.style.transform='';return 'nudged'})()",
            'returnByValue': True}}))
        _, why2 = wait_for(None, 6.0, tree)
        if not tree:
            return {'layers': None,
                    'sentence': 'the compositor published no layer tree (%s), so how many layers this '
                                'screen is drawn in was not measured' % (why2 or why or 'no reason given')}
    reasons = {}
    for lid in list(tree):
        ws.send(json.dumps({'id': nxt(), 'method': 'LayerTree.compositingReasons',
                            'params': {'layerId': lid}}))
        # seen=None: this call is waiting for ITS reply, so an arriving tree event must not cut it short
        reply, _ = wait_for(seq[0], 3.0, None)
        rs = ((reply or {}).get('result') or {}).get('reasons') or []
        reasons[lid] = rs
    # WHICH LAYERS BELONG TO A TILE, asked of the DOM by the layer's own backend node id, so the count
    # is "layers on grid tiles" rather than "layers whose size looks like a tile". A layer with no node
    # (the root, or a layer the compositor made for the window) is counted separately and named as such.
    tiles = 0
    named = []
    for lid, L in tree.items():
        nid = L.get('backendNodeId')
        if not nid:
            continue
        ws.send(json.dumps({'id': nxt(), 'method': 'DOM.describeNode',
                            'params': {'backendNodeId': nid}}))
        reply, _ = wait_for(seq[0], 3.0, None)
        node = ((reply or {}).get('result') or {}).get('node') or {}
        attrs = node.get('attributes') or []
        cls = ''
        for i in range(0, len(attrs) - 1, 2):
            if attrs[i] == 'class':
                cls = attrs[i + 1]
        tag = (node.get('nodeName') or '?').lower()
        if 'lapp' in cls or (tag == 'button' and 'hg' in cls):
            tiles += 1
        elif cls or tag not in ('?', '#document'):
            named.append('%s.%s' % (tag, cls.split()[0]) if cls else tag)
    drawing = [L for L in tree.values() if L.get('drawsContent')]
    counts = {}
    for rs in reasons.values():
        for r in rs:
            counts[r] = counts.get(r, 0) + 1
    return {'layers': len(tree), 'drawing': len(drawing), 'on_tiles': tiles,
            'named': sorted(set(named))[:10],
            'sizes': ['%sx%s' % (L.get('width'), L.get('height')) for L in drawing],
            'reasons': counts,
            'sentence': 'the compositor published %d layer(s), %d of them drawing content, %d on a grid '
                        'tile (%s)%s'
                        % (len(tree), len(drawing), tiles,
                           ', '.join(sorted({'%sx%s' % (L.get('width'), L.get('height'))
                                             for L in drawing})) or 'none',
                           '' if not counts else '; stated reasons: ' +
                           ', '.join('%s x%d' % (k, v) for k, v in sorted(counts.items())))}


LAYOUT_FIELDS = ('vw', 'vh', 'cssVw', 'cssVh', 'dpr', 'theme')


def layout_state(d):
    """The layout inputs a reading was taken under, as a flat comparable token.

    Accepts either a fit reading (which carries hostInsets) or the answer of the layout-state
    bridge (which carries insets). Everything that moves the grid is in here: the viewport in
    CSS pixels, the pixel ratio, the theme, and the wrapper's four insets. It is deliberately
    small: the question is "is this the same layout", not "what does the screen look like".
    """
    d = d or {}
    ins = d.get('insets') if isinstance(d.get('insets'), dict) else None
    if ins is None:
        ins = d.get('hostInsets') if isinstance(d.get('hostInsets'), dict) else {}
    if not isinstance(ins, dict):
        ins = {}
    tok = {}
    for k in LAYOUT_FIELDS:
        v = d.get(k)
        tok[k] = None if v is None else (round(v, 2) if isinstance(v, float) else v)
    tok['insets'] = {k: ins.get(k) for k in ('top', 'bottom', 'left', 'right')}
    return tok


def layout_diff(reading, current):
    """(True, '') when the two states are the same layout, else (False, a sentence naming both).

    An unknown field on either side is not a match: a state that cannot be read cannot stand for
    the one the reading was taken under, and guessing that it did is how a box from one layout gets
    judged against pixels from another.
    """
    a, b = layout_state(reading), layout_state(current)
    diffs = []
    for k in LAYOUT_FIELDS + ('insets',):
        if a.get(k) != b.get(k):
            diffs.append('%s %s vs %s' % (k, json.dumps(a.get(k), sort_keys=True),
                                          json.dumps(b.get(k), sort_keys=True)))
    if not diffs:
        return True, ''
    return False, ('the layout the reading was taken under is not the layout on screen now (%s)'
                   % '; '.join(diffs))


def main():
    # THE TWO LAYOUT VERBS RUN OFF THE DEVICE: they read files, so a gate row can be tested without
    # an emulator, and the comparison itself has one implementation rather than one per caller.
    if sys.argv[1:2] == ['layout-token']:
        if len(sys.argv) != 3:
            print('usage: bridges.py layout-token <reading.json>')
            return 2
        print(json.dumps(layout_state(json.load(open(sys.argv[2]))), sort_keys=True))
        return 0
    if sys.argv[1:2] == ['layout-diff']:
        if len(sys.argv) != 4:
            print('usage: bridges.py layout-diff <reading.json> <state.json>')
            return 2
        try:
            reading = json.load(open(sys.argv[2]))
            current = json.load(open(sys.argv[3]))
        except Exception as exc:
            print('DIFFERENT: one of the two states could not be read (%s), so whether the frames '
                  'were taken in the layout the reading describes was not established' % exc)
            return 0
        same, why = layout_diff(reading, current)
        print(('same: %s' % json.dumps(layout_state(reading), sort_keys=True)) if same
              else ('DIFFERENT: %s' % why))
        return 0
    if sys.argv[1:2] == ['shot']:
        if len(sys.argv) != 3:
            print('usage: bridges.py shot <file.png>')
            return 2
    elif len(sys.argv) != 2 or (sys.argv[1] not in JS and sys.argv[1] != 'layers'):
        print('usage: bridges.py shot <file.png> | bridges.py %s' % '|'.join(sorted(JS)))
        return 2
    pid_ = pid()
    if not pid_:
        print('FAIL: the app process is not running, so the page has nothing to ask from; '
              'the exit-info and crash lines above say whether it crashed, hung, or never started')
        return 1
    target = page(pid_)
    if target is None:
        print('FAIL: the page\'s DevTools socket did not answer, so the page was never asked')
        return 1
    ws = websocket.create_connection(target['webSocketDebuggerUrl'],
                                     suppress_origin=True, timeout=90)
    if sys.argv[1] == 'shot':
        # Page.captureScreenshot from the page's own socket: the WebView surface, 1:1
        # with the CSS pixels the fit probe reports, so no status-bar offset can creep in.
        import base64
        ws.send(json.dumps({'id': 1, 'method': 'Page.captureScreenshot',
                            'params': {'format': 'png'}}))
        while True:
            reply = json.loads(ws.recv())
            if reply.get('id') == 1:
                break
        data = (reply.get('result') or {}).get('data')
        if not data:
            print('FAIL: the page did not return a screenshot, so nothing was captured')
            return 1
        with open(sys.argv[2], 'wb') as f:
            f.write(base64.b64decode(data))
        print('wrote %s' % sys.argv[2])
        return 0
    if sys.argv[1] == 'layers':
        rep = layers_report(ws)
        print(json.dumps(rep))
        print(rep.get('sentence') or 'the compositor gave no sentence')
        return 0 if rep.get('layers') is not None else 3
    if sys.argv[1] == 'fit':
        # Ask every target and judge the first that actually holds the launcher. A target
        # that reports no #homegrid is not evidence about the page until the others have
        # been asked, so the ones that answered without one are named on stderr and the
        # last reading is still printed if none of them had it.
        last = None
        for target in pages(pid_):
            try:
                value = evaluate(target, JS['fit'])
            except Exception as exc:
                print('  target %s raised %s' % ((target.get('url') or '?')[-60:], exc),
                      file=sys.stderr)
                continue
            last = value
            if '"gridFound":true' in value:
                print(value)
                return 0
            print('  target %s has no launcher grid' % ((target.get('url') or '?')[-60:]),
                  file=sys.stderr)
        if last is None:
            print('FAIL: no page target answered the fit probe, so nothing was measured')
            return 1
        print(last)
        return 0
    ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate',
                        'params': {'expression': JS[sys.argv[1]], 'awaitPromise': True,
                                   'returnByValue': True, 'userGesture': True}}))
    while True:
        reply = json.loads(ws.recv())
        if reply.get('id') == 1:
            break
    result = reply.get('result', {}).get('result', {})
    value = result.get('value')
    if value is None and 'description' in result:
        print('FAIL: the page raised %s' % result['description'])
        return 1
    print(str(value))
    return 0


if __name__ == '__main__':
    sys.exit(main())
