UI check (scroll, clipping, composer, permissions tab) at 6 viewports incl. landscape.
Serve www/ on 8898 (python3 -m http.server 8898 -d www), then: cd qa && W=576 H=1280 node cdp.js http://127.0.0.1:8898/ ./audit.js
Needs google-chrome and Node 22. Exit code 1 on any problem.
