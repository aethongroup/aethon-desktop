var GET_PAGE = `<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Get the IDENT app</title>
<link rel="icon" href="/icon-192.png?v=3"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#06070d">
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;background:#06070d;color:#eef1fa;font:16px/1.6 system-ui,-apple-system,'Segoe UI',sans-serif;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)}
main{max-width:720px;margin:0 auto;padding:22px 16px 60px}header{text-align:center}img.l{width:84px;height:84px}h1{margin:12px 0 4px}p,li{color:#9aa4bd;font-size:14px}
.lrow{display:flex;justify-content:flex-end}select.lang{max-width:10rem;padding:8px 10px;border-radius:10px;background:#0f1526;color:#eef1fa;border:1px solid #1e2740}
.hero{margin:18px 0 6px;padding:20px 16px;border-radius:18px;background:linear-gradient(160deg,#101a36,#0f1526);border:1px solid #24406e;text-align:center}
a.b,button.b{display:inline-block;margin:10px 0 4px;padding:11px 18px;border:0;border-radius:99px;background:linear-gradient(110deg,#9cc4ff,#5b7cfa);color:#070a14;font:700 14px system-ui;text-decoration:none;cursor:pointer}
a.big{display:block;margin:6px auto 0;padding:16px 22px;font-size:17px;max-width:340px}
.hsub{font-size:13px;color:#8b96b3;margin-top:8px}
.grid{display:grid;gap:12px;margin-top:18px}.card{padding:16px;border-radius:16px;background:#0f1526;border:1px solid #1e2740}.card.you{border-color:#5b7cfa;box-shadow:0 0 0 1px #5b7cfa}
.card h2{margin:0 0 2px;font-size:17px}.tag{display:inline-block;font-size:11px;padding:2px 8px;border-radius:99px;background:#1b2440;color:#9cc4ff;margin-inline-start:6px;vertical-align:middle}
[hidden]{display:none!important}ol{padding-inline-start:20px;margin:6px 0}a.g{color:#9cc4ff}.note{margin-top:22px;font-size:13px}</style></head>
<body><main>
<div class="lrow"><select class="lang" id="lang" aria-label="Language"></select></div>
<header><img class="l" src="/icon-192.png" alt=""><h1 data-t>Get IDENT</h1><p data-t>One app everywhere. Free. Your workflows and account are the same on every device.</p></header>
<div class="hero"><a class="b big" id="hero" href="/dl" data-t>Download the app</a><div class="hsub" data-t>Latest version for your device, always.</div></div>
<div class="grid">
<section class="card" data-os="android"><h2>Android <span class="tag" data-t>real app</span></h2><p data-t>The latest version as a normal Android app file (APK).</p>
<a class="b" id="and-link" href="https://aethon-dl.aethongroup.workers.dev/latest/sentrix/android" data-t>Download for Android</a>
<p class="meta" id="and-meta" hidden></p>
<p class="meta" id="and-blocked" hidden data-t>Closed for now: the file the server serves is not the file the version feed describes, so the download is withheld until they match.</p>
<details id="and-help" style="margin:10px 0 4px"><summary data-t>If Android asks about unknown apps</summary><ol><li data-t>Android shows: your phone is not allowed to install unknown apps from this source. Tap Settings.</li><li data-t>On the Install unknown apps screen, tap the browser you are using.</li><li data-t>Turn on Allow from this source, then go back and tap Install.</li></ol></details>
<ol><li data-t>Open the downloaded file.</li><li data-t>If Android asks, allow installs from this browser (one time).</li><li data-t>Tap Install, then Open.</li></ol></section>
<section class="card" data-os="windows"><h2>Windows <span class="tag" data-t>real app</span></h2><p data-t>Full IDENT with its own engine inside. Works offline, data stays on your PC. Unsigned: if SmartScreen warns, click More info, then Run anyway.</p>
<a class="b" href="/dl/windows" data-t>Download for Windows</a>
<ol><li data-t>Run the installer.</li><li data-t>Follow the steps, then launch IDENT from the Finish screen.</li></ol>
<p data-t>Or install the web app instead: open IDENT in Chrome or Edge, then click the install icon in the address bar.</p><button class="b" id="inst" hidden data-t>Install IDENT</button></section>
<section class="card" id="mac" data-os="mac"><h2>Mac <span class="tag" data-t>real app</span></h2><p data-t>Full IDENT with its own engine inside (Apple silicon and Intel). It was built and opened on a CI macOS runner, and it has never been run on a real Mac. It is not signed or notarized, so macOS will warn you: right-click the app and choose Open the first time.</p>
<a class="b" href="/dl/mac-arm64">Download for Mac (Apple silicon)</a> <a class="b" href="/dl/mac-x64" style="background:#223052;color:#dbe4ff">Download for Mac (Intel)</a></section>
<section class="card" data-os="linux"><h2>Linux <span class="tag" data-t>real app</span></h2><p data-t>Full IDENT with its own engine inside (x64). Unpack and run the AppImage, or install the deb package.</p>
<a class="b" href="/dl/linux" data-t>Download for Linux</a> <a class="b" href="/dl/linux-deb" style="background:#223052;color:#dbe4ff" data-t>deb package</a></section>
<section class="card" data-os="ios"><h2>iPhone and iPad <span class="tag" data-t>add to Home Screen</span></h2><p data-t>There is no App Store app yet. In Safari, it installs like an app:</p>
<ol><li data-t>Open IDENT in Safari.</li><li data-t>Tap Share, then Add to Home Screen.</li><li data-t>Tap Add. Open it from your Home Screen.</li></ol></section>
</div>
<p class="note"><span data-t>The desktop apps are free and unsigned. There is no App Store app for iPhone yet, so use Add to Home Screen.</span> <a class="g" href="/" data-t>Open the web console</a> &middot; <a class="g" href="https://datum-legal.pages.dev/ident/privacy" target="_blank" rel="noopener" data-t>Privacy policy</a> &middot; <a class="g" href="https://datum-legal.pages.dev/ident/terms" target="_blank" rel="noopener" data-t>Terms of use</a></p>
<p class="note" id="swstate" translate="no" hidden></p></main><script>