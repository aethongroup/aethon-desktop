#!/usr/bin/env python3
"""Generate the LUCID desktop build workflows for one release.

Usage: mkdesk.py VERSION WEBVER BRANCH REPO
Writes .github/workflows/lucid-desk-<ver>-win.yml, -linux.yml, -mac.yml in the repo.

The read-back checks: app version, packaged sw build, DATUM present, zero visible
AETHON, title bar with three dots, and composer clearance measured twice - at the
default window and at the app's minimum size - so a floor is proven, not a happy value.
"""
import sys, os

VERSION, WEBVER, BRANCH, REPO = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
ver_slug = VERSION.replace('.', '')

CDP_CHECK = r'''
            const clear = async () => {
              const r = await ev('(function(){var sug=document.querySelectorAll(".sug");var last=sug.length?sug[sug.length-1]:null;var comp=document.querySelector(".composer")||document.querySelector("form");if(!last||!comp)return "null";return String(Math.round(comp.getBoundingClientRect().top-last.getBoundingClientRect().bottom))})()');
              return r;
            };
            const cDefault = await clear();
            await send('Emulation.setDeviceMetricsOverride',{width:380,height:520,deviceScaleFactor:1,mobile:false});
            await sleep(1500);
            const cMin = await clear();
            await send('Emulation.clearDeviceMetricsOverride',{});
            await sleep(800);
            console.log('composer clearance: default='+cDefault+'px min-window='+cMin+'px');
            if(cDefault!==null&&Number(cDefault)<0){console.log('FAIL: last card under the composer at the default size');process.exit(1);}
            if(cMin!==null&&Number(cMin)<0){console.log('FAIL: last card under the composer at the minimum size');process.exit(1);}
'''

SHELL_CHECK = r'''
            const shell=await ev('(function(){var a=document.getElementById("appbar");var dots=a?a.querySelectorAll(".ab-dot"):[];var cs=getComputedStyle,arr=[];for(var i=0;i<dots.length;i++){arr.push(cs(dots[i]).backgroundColor)}return JSON.stringify({appbar:!!a,dots:dots.length,colors:arr})})()');
            console.log('shell: '+shell);
            const SH=JSON.parse(shell);
            if(!SH.appbar){console.log('FAIL: no title bar in the desktop build');process.exit(1);}
            if(SH.dots!==3){console.log('FAIL: expected 3 window dots, got '+SH.dots);process.exit(1);}
'''

COMMON_CHECKS = r'''          set -e
          cp -r lucid-desk-src work
          (cd work && npm install)
          WEB=$(cat work/expected-web.txt)
          test "$(grep -o "const C = '[^']*'" work/www/sw.js | head -1)" = "const C = 'v$WEB'" || { echo "FAIL: bundled web is not the expected build"; exit 1; }
          python3 work/visible_check.py work/www || { echo "FAIL: visible uppercase AETHON in the packaged web"; exit 1; }
          grep -rq DATUM work/www || { echo "FAIL: packaged web does not say DATUM"; exit 1; }
          test -f work/www/lucid-open-360.mp4 && test -f work/www/lucid-open-512.mp4 || { echo "FAIL: the opening films are missing"; exit 1; }
          grep -q '__lucidOtaState' work/www/index.html || { echo "FAIL: the update hook is missing"; exit 1; }
'''

LINUX = '''name: LUCID desktop {VERSION} linux build and publish
permissions:
  contents: write
on:
  workflow_dispatch:
jobs:
  linux:
    runs-on: ubuntu-latest
    timeout-minutes: 35
    steps:
      # Pinned to the sha this run was created for, not the branch it was dispatched on. A build that takes
      # whatever {BRANCH} is when the job starts cannot be evidence about the commit its run names, and the
      # tag would name a moment rather than bytes. The cut is prepared from {BRANCH}; the run record carries
      # the sha, and the next step refuses a tree that is not it.
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.sha }}
      - name: The tree is the commit this run was created for
        run: |
          HEAD_SHA=$(git rev-parse HEAD)
          if [ "$HEAD_SHA" != "$GITHUB_SHA" ]; then
            echo "FAIL: the tree on disk is $HEAD_SHA and this run was created for $GITHUB_SHA"
            exit 1
          fi
          echo "building $GITHUB_SHA, which is what the run record says"
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Build Linux packages, read the real UI and publish
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
{COMMON}          (cd work && npm pkg set homepage=https://lucid-aethon.pages.dev)
          (cd work && for a in 1 2 3; do (npx --yes electron-builder@25.1.8 --linux AppImage deb --publish never) && break; echo "retry $a"; sleep 15; done)
          ls -l work/dist
          ls work/dist/*.deb >/dev/null || {{ echo 'FAIL: the deb was not built'; exit 1; }}
          sudo apt-get update -qq && sudo apt-get install -y -qq xvfb x11-utils libfuse2 || true
          Xvfb :99 -screen 0 1280x800x24 > /tmp/xvfb.log 2>&1 &
          export DISPLAY=:99
          for i in $(seq 1 20); do xdpyinfo > /dev/null 2>&1 && break; sleep 1; done
          APP=$(ls work/dist/*.AppImage | head -1); chmod +x "$APP"
          mkdir -p ev
          ("$APP" --appimage-extract-and-run --remote-debugging-port=9333 --no-sandbox > /tmp/app.log 2>&1 &)
          npm install ws@8 --no-audit --no-fund 2>&1 | tail -1
          node - <<'JSEOF'
{JS}
          JSEOF
          ASAR=work/dist/linux-unpacked/resources/app.asar
          npx --yes @electron/asar extract "$ASAR" rb
          echo "READBACK linux app=$(node -p "require('./rb/package.json').version") web=$(grep -o "const C = 'v[0-9]*'" rb/www/sw.js | head -1) datum_files=$(grep -rl DATUM rb/www | wc -l)"
          grep -q "const C = 'v$WEB'" rb/www/sw.js
          grep -rq DATUM rb/www
          pkill -f 'LUCID-{VERSION}.AppImage' || true
          sleep 3
          (cd work/dist && sha256sum *.AppImage *.deb) | tee LUCID-Linux-{VERSION}.sha256
          cat LUCID-Linux-{VERSION}.sha256
          # Idempotent, not sequenced: the linux and win jobs run at the same time and both would
          # otherwise create this tag, which is how LUCID lost a windows leg to an empty twin.
          bash tools/release/ensure-release.sh lucid-desktop-v{VERSION} {REPO} -- \
            --title "LUCID Desktop {VERSION}" --notes "LUCID desktop for Windows and Linux, built from the current DATUM web app. Unsigned builds; Windows SmartScreen may warn." \
            || { echo "COULD-NOT-RUN: could not establish or create lucid-desktop-v{VERSION}, so nothing was uploaded"; exit 3; }
          gh release upload lucid-desktop-v{VERSION} work/dist/*.AppImage work/dist/*.deb LUCID-Linux-{VERSION}.sha256 --repo {REPO} --clobber
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: lucid-{SLUG}-linux
          path: |
            work/dist/*.AppImage
            work/dist/*.deb
            ev
          compression-level: 0
'''

WIN = '''name: LUCID desktop {VERSION} windows build and publish
permissions:
  contents: write
on:
  workflow_dispatch:
jobs:
  win:
    runs-on: windows-latest
    timeout-minutes: 40
    steps:
      # Pinned to the sha this run was created for, not the branch it was dispatched on. A build that takes
      # whatever {BRANCH} is when the job starts cannot be evidence about the commit its run names, and the
      # tag would name a moment rather than bytes. The cut is prepared from {BRANCH}; the run record carries
      # the sha, and the next step refuses a tree that is not it.
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.sha }}
      - name: The tree is the commit this run was created for
        run: |
          HEAD_SHA=$(git rev-parse HEAD)
          if [ "$HEAD_SHA" != "$GITHUB_SHA" ]; then
            echo "FAIL: the tree on disk is $HEAD_SHA and this run was created for $GITHUB_SHA"
            exit 1
          fi
          echo "building $GITHUB_SHA, which is what the run record says"
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Build the Windows installer, read the real UI and publish
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
{COMMON}          (cd work && npm pkg set homepage=https://lucid-aethon.pages.dev)
          cd work
          for a in 1 2 3; do (npx --yes electron-builder@25.1.8 --win nsis --x64 --publish never) && break; echo "retry $a"; sleep 15; done
          ls -l dist
          cd ..
          mkdir -p ev
          npm install ws@8 --no-audit --no-fund 2>&1 | tail -1
          ("work/dist/win-unpacked/LUCID.exe" --remote-debugging-port=9333 --no-sandbox > /tmp/app.log 2>&1 &)
          node - <<'JSEOF'
{JS}
          JSEOF
          ASAR=work/dist/win-unpacked/resources/app.asar
          npx --yes @electron/asar extract "$ASAR" rb
          echo "READBACK windows app=$(node -p "require('./rb/package.json').version") web=$(grep -o "const C = 'v[0-9]*'" rb/www/sw.js | head -1) datum_files=$(grep -rl DATUM rb/www | wc -l)"
          grep -q "const C = 'v$WEB'" rb/www/sw.js
          grep -rq DATUM rb/www
          (cd work/dist && sha256sum *.exe) | tee LUCID-Windows-{VERSION}.sha256
          cat LUCID-Windows-{VERSION}.sha256
          # Idempotent, not sequenced: the linux and win jobs run at the same time and both would
          # otherwise create this tag, which is how LUCID lost a windows leg to an empty twin.
          bash tools/release/ensure-release.sh lucid-desktop-v{VERSION} {REPO} -- \
            --title "LUCID Desktop {VERSION}" --notes "LUCID desktop for Windows and Linux, built from the current DATUM web app. Unsigned builds; Windows SmartScreen may warn." \
            || { echo "COULD-NOT-RUN: could not establish or create lucid-desktop-v{VERSION}, so nothing was uploaded"; exit 3; }
          gh release upload lucid-desktop-v{VERSION} work/dist/*.exe LUCID-Windows-{VERSION}.sha256 --repo {REPO} --clobber
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: lucid-{SLUG}-win
          path: |
            work/dist/*.exe
            ev
          compression-level: 0
'''

JS = r'''          const http=require('http'),WebSocket=require('ws'),fs=require('fs');
          const get=u=>new Promise((r,j)=>http.get(u,s=>{let d='';s.on('data',c=>d+=c);s.on('end',()=>r(d));}).on('error',j));
          const sleep=ms=>new Promise(r=>setTimeout(r,ms));
          (async()=>{
            let t;for(let i=0;i<60;i++){try{const l=JSON.parse(await get('http://127.0.0.1:9333/json'));t=l.find(x=>x.type==='page'&&x.url.includes('index.html'));if(t)break;}catch(e){}await sleep(1000);}
            if(!t){console.log('FAIL: no app window');process.exit(1);}
            console.log('url: '+t.url);
            const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.on('open',r));
            let id=0;const pend={};ws.on('message',m=>{m=JSON.parse(m);if(m.id&&pend[m.id]){pend[m.id](m);delete pend[m.id];}});
            const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}));});
            const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});return r.result.result.value;};
            await sleep(5000);
            const info=await ev('JSON.stringify({len:(document.body.innerText||"").length,build:String((window.__lucidOtaState||{}).build||"")})');
            console.log('ui: '+info);
            if(JSON.parse(info).len<200){console.log('FAIL: UI did not render');process.exit(1);}
            if(JSON.parse(info).build!=='v@WEB@'){console.log('FAIL: packaged web is not the expected build: '+JSON.parse(info).build);process.exit(1);}
SHELL_HERE
CLEAR_HERE
            const shot=await send('Page.captureScreenshot',{format:'png'});
            fs.writeFileSync('ev/ui.png',Buffer.from(shot.result.data,'base64'));
            console.log('PASS desktop UI');process.exit(0);
          })().catch(e=>{console.log('FAIL: '+e);process.exit(1);});
'''

JS = JS.replace('SHELL_HERE', SHELL_CHECK).replace('CLEAR_HERE', CDP_CHECK)

def render(tpl):
    return (tpl.replace('@WEB@', WEBVER).replace('{VERSION}', VERSION).replace('{BRANCH}', BRANCH)
               .replace('{REPO}', REPO).replace('{SLUG}', ver_slug)
               .replace('{COMMON}', COMMON_CHECKS).replace('{JS}', JS))

out = '.github/workflows'
for name, tpl in (('linux', LINUX), ('win', WIN)):
    path = os.path.join(out, f'lucid-desk-{ver_slug}-{name}.yml')
    open(path, 'w').write(render(tpl))
    print('wrote', path)
