function connectPage(ok, token2, msg) {
  const title = ok ? "Sign in to IDENT" : "Link not valid";
  const text = ok ? "Tap the button to sign in on this device." : msg || "This link does not match the engine key. Ask for a fresh link.";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070b16;color:#e8ecf7;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
.card{max-width:340px;padding:28px;border-radius:16px;background:#0f1526;border:1px solid #1e2740;text-align:center}
h1{font-size:18px;margin:0 0 8px}p{color:#94a0bd;font-size:14px;line-height:1.6;margin:0 0 18px}
a{display:inline-block;padding:12px 18px;border-radius:10px;background:linear-gradient(90deg,#7c5cff,#00c9b7);color:#fff;text-decoration:none;font-weight:600}</style></head>
<body><div class="card"><h1>${title}</h1><p>${text}</p>${ok ? `<form method="POST" action="/c/${token2}"><button style="padding:12px 18px;border:0;border-radius:10px;background:linear-gradient(90deg,#7c5cff,#00c9b7);color:#fff;font-weight:600;font-size:15px">Sign in</button></form>` : `<a href="/">Open IDENT</a>`}</div></body></html>`;
}
__name(connectPage, "connectPage");
__name2(connectPage, "connectPage");
__name22(connectPage, "connectPage");
__name222(connectPage, "connectPage");
__name2222(connectPage, "connectPage");
__name22222(connectPage, "connectPage");
__name222222(connectPage, "connectPage");
__name2222222(connectPage, "connectPage");
__name22222222(connectPage, "connectPage");
__name222222222(connectPage, "connectPage");
__name2222222222(connectPage, "connectPage");
__name22222222222(connectPage, "connectPage");