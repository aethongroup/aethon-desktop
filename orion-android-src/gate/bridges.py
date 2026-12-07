#!/usr/bin/env python3
"""The page's own side of the four bridges ORION 0.5.0 adds.

    python3 gate/bridges.py <command>

Every call here is made in the app's live WebView over its DevTools socket, so it is the page
asking the phone, not the shell pretending to be the page. Commands:
    ask-av        the page calls getUserMedia and records what came back in window.__gum
    read-av       print window.__gum, the settled answer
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
    'ask-av': ("window.__gum={state:'pending'};"
               "navigator.mediaDevices.getUserMedia({audio:true,video:true})"
               ".then(function(s){window.__gum={state:'ok',tracks:s.getTracks().length,"
               "kinds:s.getTracks().map(function(t){return t.kind})}})"
               ".catch(function(e){window.__gum={state:'error',name:e.name,msg:String(e.message||e)}});"
               "'asked'"),
    'read-av': "JSON.stringify(window.__gum||{state:'none'})",
    'download-data': ("(function(){var b=new Blob(['ORION gate download\\n'],{type:'text/plain'});"
                      "var u=URL.createObjectURL(b);var a=document.createElement('a');"
                      "a.href=u;a.download='orion-gate-download.txt';document.body.appendChild(a);"
                      "a.click();a.remove();return 'clicked'})()"),
    'download-http': ("(function(){var a=document.createElement('a');"
                      "a.href='https://example.com/';a.download='orion-gate-http.html';"
                      "document.body.appendChild(a);a.click();a.remove();return 'clicked'})()"),
    'notify': "window.ORION_HOST.notifyOs('ORION gate','a notification the page raised');'sent'",
    # The phone layout has to FIT the phone, not just be narrow: a launcher tile the
    # cards cover is an app the user cannot open, and a gate that only measured width
    # passed four of them (2026-12-08). The controls asked about are the desktop's own
    # (#desktop), never the mobile dock's, so the page's other layer cannot answer for
    # it. Measured twice: at rest, where a control under a card is a failure whoever is
    # looking, and again after scrolling it into view, where a control that still cannot
    # be seen is unreachable. A probe that finds nothing is a failure, not a pass.
    'fit': ("(function(){var de=document.documentElement,vw=innerWidth,vh=innerHeight;"
            "var sh=Math.max(de.scrollHeight,document.body?document.body.scrollHeight:0);"
            "function nm(e){return ((e.getAttribute('aria-label')||e.textContent||e.tagName)+'')"
            ".replace(/\\s+/g,' ').trim().slice(0,26);}"
            "var els=[].slice.call(document.querySelectorAll('#desktop button,#desktop a,#desktop [role=button]')).filter(function(e){"
            "if(e.closest('#mdock'))return false;"
            "if(!e.getClientRects().length)return false;var r=e.getBoundingClientRect();"
            "return r.width>=24&&r.height>=24;});"
            "var covered=[],off=[],reach=[],restTop=[],moved=0,i,e,r,x,y,h;"
            "for(i=0;i<els.length;i++){e=els[i];r=e.getBoundingClientRect();restTop.push(r.top);"
            "if(r.bottom>vh+1||r.top<-1){off.push(nm(e)+' '+Math.round(r.top)+'..'+Math.round(r.bottom)+' of '+vh);continue;}"
            "x=Math.round(r.left+r.width/2);y=Math.round(r.top+r.height/2);h=document.elementFromPoint(x,y);"
            "if(!h){covered.push(nm(e)+' has nothing painted at its centre');continue;}"
            "if(!(h===e||e.contains(h)))covered.push(nm(e)+' is covered by '+(h.id||h.className||h.tagName));}"
            "for(i=0;i<els.length;i++){e=els[i];try{e.scrollIntoView({block:'center',inline:'nearest'});}catch(err){}"
            "r=e.getBoundingClientRect();if(Math.abs(r.top-restTop[i])>2)moved++;"
            "if(r.bottom>vh+1||r.top<-1){reach.push(nm(e)+' cannot be brought on screen');continue;}"
            "x=Math.round(r.left+r.width/2);y=Math.round(r.top+r.height/2);h=document.elementFromPoint(x,y);"
            "if(!h||!(h===e||e.contains(h)))reach.push(nm(e)+' stays covered by '+((h&&(h.id||h.className||h.tagName))||'nothing'));}"
            "window.scrollTo(0,0);"
            "var chip=null,all=[].slice.call(document.querySelectorAll('*'));"
            "for(var k=0;k<all.length;k++){var t=(all[k].textContent||'').replace(/\\s+/g,' ').trim();"
            "if(/^ORION v?[0-9]+[.][0-9]+[.][0-9]+/.test(t)&&all[k].children.length<=3&&t.length<48){chip=all[k];break;}}"
            "var chipNote='no version chip found';"
            "if(chip){var c=chip.getBoundingClientRect(),hits=[];"
            "for(var j=0;j<els.length;j++){var q=els[j].getBoundingClientRect();"
            "if(c.left<q.right&&c.right>q.left&&c.top<q.bottom&&c.bottom>q.top)hits.push(nm(els[j]));}"
            "chipNote=hits.length?('overlaps '+hits.slice(0,4).join(', ')):'clear';}"
            "return JSON.stringify({vw:vw,vh:vh,sh:sh,moved:moved,controls:els.length,"
            "coveredN:covered.length,covered:covered.slice(0,10),offN:off.length,off:off.slice(0,10),"
            "reachN:reach.length,reach:reach.slice(0,10),chip:chipNote});})()"),
    'open-window': "window.open('https://example.com/','_blank');'opened'",
}


def adb(*args):
    return subprocess.run(['adb', *args], capture_output=True, text=True).stdout


def pid():
    for _ in range(40):
        for ln in adb('shell', 'ps', '-A').splitlines():
            parts = ln.split()
            if len(parts) >= 9 and parts[-1] == PKG:
                return parts[1]
        time.sleep(3)
    return ''


def page(pid_):
    for attempt in range(6):
        try:
            subprocess.run(['adb', 'forward', 'tcp:9222',
                            'localabstract:webview_devtools_remote_' + pid_],
                           check=True, capture_output=True)
            tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=10))
            pages = [t for t in tabs if t.get('type') == 'page']
            if pages:
                return pages[0]
        except Exception as exc:
            print('retry %d %s' % (attempt, str(exc)[:60]))
        time.sleep(4)
    return None


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in JS:
        print('usage: bridges.py %s' % '|'.join(sorted(JS)))
        return 2
    pid_ = pid()
    if not pid_:
        print('FAIL: the app process is not running, so the page has nothing to ask from')
        return 1
    target = page(pid_)
    if target is None:
        print('FAIL: the page\'s DevTools socket did not answer, so the page was never asked')
        return 1
    ws = websocket.create_connection(target['webSocketDebuggerUrl'],
                                     suppress_origin=True, timeout=90)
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
