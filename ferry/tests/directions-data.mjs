export const DIRS = [
  { n: 1, shape: 'ONE SHEET', colour: 'KEEP', css: `html.theme-dark,html[data-theme="dark"]{--bg-1:#150e2b;--bg-2:#1c1338;--bg-3:#150e2b;--ink:#f2ecff;--ink-dim:#b3a6d0;--ink-faint:#7d719b;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#e8b34a;--on-accent:#1a1206;--accent-hi:#e8b34a;--accent-line:#e8b34a;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #1c1338, transparent 62%), #150e2b}
html.theme-light,html[data-theme="light"]{--bg-1:#f6f1e6;--bg-2:#fbf7ef;--bg-3:#f6f1e6;--ink:#241f1a;--ink-dim:#5d554a;--ink-faint:#8b8175;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#8a6a12;--on-accent:#fffaf0;--accent-hi:#8a6a12;--accent-line:#8a6a12;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#f6f1e6}


html.theme-dark body,html[data-theme="dark"] body{background:#150e2b}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#8a6a12;--on-accent:#fffaf0;--accent-hi:#8a6a12;--accent-line:#8a6a12;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#f6f1e6}


/* one continuous sheet: nothing floats, every group is a band of the same surface */
.mx-body{gap:0}
.mx-glass{border:0;border-radius:0;background:none;box-shadow:none;backdrop-filter:none}
.mx-in{padding:26px 0 18px;border-bottom:1px solid var(--glass-line)}
.mx-rows{padding:0}
.mx-row{border-radius:0;padding:16px 0;border-bottom:1px solid var(--glass-line)}
.mx-row+.mx-row{border-top:0}
.mx-modes{grid-template-columns:repeat(3,1fr);gap:0;border:1px solid var(--glass-line);border-radius:0;padding:0}
.mx-mode{padding:12px 0;border-inline-end:1px solid var(--glass-line)}
.mx-mode:last-child{border-inline-end:0}
.mx-mode.is-on{background:var(--accent-soft)}
.mx-disc{width:24px;height:24px;border:0;background:none;box-shadow:none;color:var(--ink-faint)}
.mx-mode.is-on .mx-disc{background:none;box-shadow:none;color:var(--accent)}
.mx-label{font-size:11px;letter-spacing:.12em;text-transform:uppercase}
.mx-qr{border-radius:0;padding:10px;box-shadow:none;border:1px solid var(--glass-line)}
` },
  { n: 2, shape: 'ISLANDS', colour: 'DEEP TEAL', css: `html.theme-dark,html[data-theme="dark"]{--bg-1:#04211f;--bg-2:#062a27;--bg-3:#04211f;--ink:#e6fbf6;--ink-dim:#9dc4bd;--ink-faint:#6d918b;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#35d6b0;--on-accent:#04211f;--accent-hi:#35d6b0;--accent-line:#35d6b0;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #062a27, transparent 62%), #04211f}
html.theme-light,html[data-theme="light"]{--bg-1:#eef8f5;--bg-2:#f6fcf9;--bg-3:#eef8f5;--ink:#0c2a26;--ink-dim:#41625d;--ink-faint:#77938e;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#0a7a64;--on-accent:#ffffff;--accent-hi:#0a7a64;--accent-line:#0a7a64;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#eef8f5}


html.theme-dark body,html[data-theme="dark"] body{background:#04211f}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#0a7a64;--on-accent:#ffffff;--accent-hi:#0a7a64;--accent-line:#0a7a64;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#eef8f5}


/* separate islands: the page shows through between every block */
.mx-body{gap:18px;padding:6px 0}
.mx-glass{border-radius:22px;box-shadow:0 26px 50px rgba(0,0,0,.30);border:1px solid var(--glass-line)}
.mx-in{padding:22px}
.mx-qr{border-radius:14px;padding:10px}
.mx-modes{gap:18px;padding:0}
.mx-mode{padding:0}
.mx-disc{width:64px;height:64px;box-shadow:0 18px 34px rgba(0,0,0,.28)}
.mx-rows{padding:4px}
.mx-row{padding:14px;border-radius:16px;background:var(--glass)}
.mx-row+.mx-row{border-top:0;margin-top:4px}
` },
  { n: 3, shape: 'FULL BLEED', colour: 'WARM GRAPHITE', css: `html.theme-dark,html[data-theme="dark"]{--bg-1:#1a1715;--bg-2:#221e1b;--bg-3:#1a1715;--ink:#f6efe8;--ink-dim:#c0b3a7;--ink-faint:#8d8177;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#e08a3c;--on-accent:#1a1004;--accent-hi:#e08a3c;--accent-line:#e08a3c;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #221e1b, transparent 62%), #1a1715}
html.theme-light,html[data-theme="light"]{--bg-1:#f7f2ec;--bg-2:#fcf8f3;--bg-3:#f7f2ec;--ink:#241d18;--ink-dim:#5e534a;--ink-faint:#8c8076;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#b45c10;--on-accent:#ffffff;--accent-hi:#b45c10;--accent-line:#b45c10;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#f7f2ec}


html.theme-dark body,html[data-theme="dark"] body{background:#1a1715}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#b45c10;--on-accent:#ffffff;--accent-hi:#b45c10;--accent-line:#b45c10;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#f7f2ec}


/* full bleed rows with gutters: the rows run to the screen edge, the groups keep a gutter */
.mx{padding:12px 0 16px}
.mx-glass{border-radius:0;border:0;background:none;box-shadow:none;backdrop-filter:none}
.mx-in{margin:0 16px 20px;border-radius:14px;border:1px solid var(--glass-line);padding:18px}
.mx-modes{gap:0;border-bottom:1px solid var(--glass-line);padding:0 16px}
.mx-mode{padding:14px 0;position:relative}
.mx-mode.is-on:after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:2px;background:var(--accent)}
.mx-disc{width:26px;height:26px;border:0;background:none;box-shadow:none;color:var(--ink-faint)}
.mx-mode.is-on .mx-disc{background:none;box-shadow:none;color:var(--accent)}
.mx-rows{padding:0}
.mx-row{padding:16px;border-radius:0;background:var(--glass);border-bottom:1px solid var(--glass-line)}
.mx-row+.mx-row{border-top:0}
` },
  { n: 4, shape: 'PANEL', colour: 'MIDNIGHT GREEN', css: `html.theme-dark,html[data-theme="dark"]{--bg-1:#0a1f15;--bg-2:#0d271b;--bg-3:#0a1f15;--ink:#e9f7ee;--ink-dim:#a6c4b0;--ink-faint:#74957f;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#7bd88f;--on-accent:#06200f;--accent-hi:#7bd88f;--accent-line:#7bd88f;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #0d271b, transparent 62%), #0a1f15}
html.theme-light,html[data-theme="light"]{--bg-1:#f0f8f2;--bg-2:#f7fcf8;--bg-3:#f0f8f2;--ink:#0d2417;--ink-dim:#456252;--ink-faint:#7a9484;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#1f7a45;--on-accent:#ffffff;--accent-hi:#1f7a45;--accent-line:#1f7a45;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#f0f8f2}


html.theme-dark body,html[data-theme="dark"] body{background:#0a1f15}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#1f7a45;--on-accent:#ffffff;--accent-hi:#1f7a45;--accent-line:#1f7a45;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#f0f8f2}


/* one bordered panel, with an inset header strip that holds the mode selector */
.mx{padding:10px 12px 14px}
.mx-body{gap:0;border:1px solid var(--glass-line);border-radius:18px;overflow:hidden;background:var(--glass)}
.mx-modes{background:var(--glass-2);border-bottom:1px solid var(--glass-line);padding:10px 12px;gap:8px}
.mx-mode{flex-direction:row;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid transparent}
.mx-mode.is-on{border-color:var(--accent-line);background:var(--accent-soft)}
.mx-disc{width:22px;height:22px;border:0;background:none;box-shadow:none;color:var(--ink-dim)}
.mx-mode.is-on .mx-disc{background:none;box-shadow:none;color:var(--accent)}
.mx-label{font-size:11.5px}
.mx-glass{border:0;border-radius:0;box-shadow:none;background:none;backdrop-filter:none}
.mx-in{padding:20px;border-bottom:1px solid var(--glass-line)}
.mx-qr{border-radius:10px;padding:8px}
.mx-row{padding:14px 18px;border-radius:0;border-bottom:1px solid var(--glass-line)}
.mx-row+.mx-row{border-top:0}
` },
  { n: 5, shape: 'RAIL', colour: 'PLUM', css: `
.mx{display:flex;flex-direction:row;align-items:flex-start;gap:14px;padding:14px 12px;width:100%;box-sizing:border-box}
.mx-modes{grid-template-columns:1fr;width:60px;flex:0 0 60px;gap:10px;padding:0}
.mx-body{flex:1 1 auto;min-width:0;gap:12px}
.mx-glass{min-width:0}
.mx-row{min-width:0}
html.theme-dark,html[data-theme="dark"]{--bg-1:#1d1020;--bg-2:#26162a;--bg-3:#1d1020;--ink:#f9ecfb;--ink-dim:#cba8d2;--ink-faint:#9979a0;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#d98adf;--on-accent:#210b26;--accent-hi:#d98adf;--accent-line:#d98adf;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #26162a, transparent 62%), #1d1020}
html.theme-light,html[data-theme="light"]{--bg-1:#f9f0fa;--bg-2:#fdf8fd;--bg-3:#f9f0fa;--ink:#2a1230;--ink-dim:#5f4566;--ink-faint:#8f7596;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#8f2fa0;--on-accent:#ffffff;--accent-hi:#8f2fa0;--accent-line:#8f2fa0;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#f9f0fa}


html.theme-dark body,html[data-theme="dark"] body{background:#1d1020}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#8f2fa0;--on-accent:#ffffff;--accent-hi:#8f2fa0;--accent-line:#8f2fa0;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#f9f0fa}


/* a vertical rail down the leading edge holds the modes; each group is a labelled strip */
.mx{display:flex;flex-direction:row-reverse;align-items:flex-start;gap:14px;padding:14px 12px}
.mx-modes{grid-template-columns:1fr;width:64px;gap:10px;padding:0}
.mx-mode{gap:6px}
.mx-label{font-size:9.5px}
.mx-disc{width:44px;height:44px}
.mx-body{flex:1 1 auto;gap:12px}
.mx-glass{border-radius:14px;border:1px solid var(--glass-line);box-shadow:none;background:var(--glass)}
.mx-in{padding:16px}
.mx-qr{padding:8px;border-radius:8px}
.mx-row{padding:12px 14px}
` },
  { n: 6, shape: 'VALUE FIRST', colour: 'SLATE BLUE', css: `
.mx-row{grid-template-columns:var(--mx-num) minmax(0,1fr) var(--mx-num2)}
.mx-row .mx-name{grid-column:2;white-space:normal;overflow:visible;text-overflow:clip}
.mx-row .mx-num{grid-column:1}
.mx-row .mx-num+.mx-num{grid-column:3}
.mx-row.is-device{grid-template-columns:34px minmax(0,1fr) auto}
html.theme-dark,html[data-theme="dark"]{--bg-1:#0f1620;--bg-2:#141d29;--bg-3:#0f1620;--ink:#eaf1fb;--ink-dim:#a9bbd0;--ink-faint:#7688a0;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#6fa8ff;--on-accent:#08121f;--accent-hi:#6fa8ff;--accent-line:#6fa8ff;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #141d29, transparent 62%), #0f1620}
html.theme-light,html[data-theme="light"]{--bg-1:#eef3f9;--bg-2:#f6f9fc;--bg-3:#eef3f9;--ink:#0f1c2b;--ink-dim:#44576e;--ink-faint:#7b8ea4;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#2563c9;--on-accent:#ffffff;--accent-hi:#2563c9;--accent-line:#2563c9;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#eef3f9}


html.theme-dark body,html[data-theme="dark"] body{background:#0f1620}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#2563c9;--on-accent:#ffffff;--accent-hi:#2563c9;--accent-line:#2563c9;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#eef3f9}


/* value-first rows: the number leads, the name follows */
.mx-row{grid-template-columns:var(--mx-num) minmax(0,1fr) var(--mx-num2) 1fr}
.mx-row .mx-name{grid-column:2}
.mx-row .mx-num{grid-column:1;font-weight:700;color:var(--ink);font-size:13px}
.mx-row .mx-num+.mx-num{grid-column:3}
.mx-row.is-device{grid-template-columns:34px var(--mx-num) minmax(0,1fr) auto}
.mx-glass{border-radius:16px;box-shadow:0 18px 34px rgba(0,0,0,.24)}
.mx-modes{gap:8px;border:1px solid var(--glass-line);border-radius:14px;padding:6px}
.mx-mode.is-on{background:var(--accent);border-radius:10px}
.mx-mode.is-on .mx-label{color:var(--on-accent)}
.mx-disc{width:20px;height:20px;border:0;background:none;box-shadow:none;color:inherit}
.mx-mode.is-on .mx-disc{background:none;box-shadow:none;color:var(--on-accent)}
.mx-qr{border-radius:6px}
` },
  { n: 7, shape: 'ICON LED', colour: 'CHARCOAL COPPER', css: `html.theme-dark,html[data-theme="dark"]{--bg-1:#161618;--bg-2:#1d1d20;--bg-3:#161618;--ink:#f4f1ee;--ink-dim:#bcb4ad;--ink-faint:#8a827c;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#c97a4a;--on-accent:#150c06;--accent-hi:#c97a4a;--accent-line:#c97a4a;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #1d1d20, transparent 62%), #161618}
html.theme-light,html[data-theme="light"]{--bg-1:#f6f4f2;--bg-2:#fbf9f7;--bg-3:#f6f4f2;--ink:#1f1d1b;--ink-dim:#5a544f;--ink-faint:#89827c;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#a04f1c;--on-accent:#ffffff;--accent-hi:#a04f1c;--accent-line:#a04f1c;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#f6f4f2}


html.theme-dark body,html[data-theme="dark"] body{background:#161618}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#a04f1c;--on-accent:#ffffff;--accent-hi:#a04f1c;--accent-line:#a04f1c;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#f6f4f2}


/* every row starts with a shape, and the modes carry their labels inside the disc */
.mx-dev-chip{width:40px;height:40px;border-radius:12px}
.mx-row.is-device{grid-template-columns:40px minmax(0,1fr) auto auto}
.mx-name{font-size:14.5px}
.mx-modes{gap:12px}
.mx-mode{gap:0;position:relative}
.mx-disc{width:70px;height:70px;border-radius:20px}
.mx-label{font-size:10.5px;letter-spacing:.02em}
.mx-glass{border-radius:20px;border:1px solid var(--glass-line)}
.mx-qr{border-radius:12px;padding:10px;box-shadow:0 12px 26px rgba(0,0,0,.25)}
` },
  { n: 8, shape: 'TWO LINE', colour: 'OLIVE', css: `
.mx-row .mx-num{text-align:right}

.mx-name{white-space:normal;overflow:visible;text-overflow:clip;font-size:13px}
html.theme-dark,html[data-theme="dark"]{--bg-1:#191d12;--bg-2:#202517;--bg-3:#191d12;--ink:#f2f6e6;--ink-dim:#c0c9a6;--ink-faint:#8b9375;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#b9d24a;--on-accent:#141a04;--accent-hi:#b9d24a;--accent-line:#b9d24a;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #202517, transparent 62%), #191d12}
html.theme-light,html[data-theme="light"]{--bg-1:#f5f7ec;--bg-2:#fafcf3;--bg-3:#f5f7ec;--ink:#1d2312;--ink-dim:#525a3d;--ink-faint:#848c6c;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#5f7a10;--on-accent:#ffffff;--accent-hi:#5f7a10;--accent-line:#5f7a10;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#f5f7ec}


html.theme-dark body,html[data-theme="dark"] body{background:#191d12}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#5f7a10;--on-accent:#ffffff;--accent-hi:#5f7a10;--accent-line:#5f7a10;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#f5f7ec}


/* two-line rows: name on the first line, the numbers on the second, both from the start edge */
.mx-row{grid-template-columns:minmax(0,1fr);row-gap:2px;padding:12px 16px}
.mx-name{white-space:normal;overflow:visible;text-overflow:clip}
.mx-row .mx-name{grid-column:1;font-size:14px}
.mx-row .mx-num{grid-column:1;font-size:11.5px;color:var(--ink-dim)}
.mx-row .mx-sub{grid-column:1;font-size:11px}
.mx-row.is-device{grid-template-columns:34px minmax(0,1fr);grid-auto-rows:auto}
.mx-row.is-device .mx-name{grid-column:2}
.mx-row.is-device .mx-sub{grid-column:2}
.mx-glass{border-radius:12px;box-shadow:none;border:1px solid var(--glass-line)}
.mx-modes{gap:0;border-bottom:1px solid var(--glass-line)}
.mx-mode{padding:12px 0;border-bottom:2px solid transparent}
.mx-mode.is-on{border-bottom-color:var(--accent)}
.mx-disc{width:22px;height:22px;border:0;background:none;box-shadow:none;color:var(--ink-faint)}
.mx-mode.is-on .mx-disc{background:none;box-shadow:none;color:var(--accent)}
.mx-qr{border-radius:4px}
` },
  { n: 9, shape: 'LEDGER', colour: 'BURGUNDY', css: `
.mx-row{grid-template-columns:minmax(0,1fr) var(--mx-num) var(--mx-num2)}
.mx-name{white-space:normal;overflow:visible;text-overflow:clip}
html.theme-dark,html[data-theme="dark"]{--bg-1:#1e1013;--bg-2:#27141a;--bg-3:#1e1013;--ink:#fbecef;--ink-dim:#d3a9b3;--ink-faint:#a07c85;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#e2647a;--on-accent:#22090e;--accent-hi:#e2647a;--accent-line:#e2647a;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #27141a, transparent 62%), #1e1013}
html.theme-light,html[data-theme="light"]{--bg-1:#faf0f2;--bg-2:#fdf7f8;--bg-3:#faf0f2;--ink:#2b1017;--ink-dim:#64434b;--ink-faint:#95757d;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#a52a44;--on-accent:#ffffff;--accent-hi:#a52a44;--accent-line:#a52a44;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#faf0f2}


html.theme-dark body,html[data-theme="dark"] body{background:#1e1013}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#a52a44;--on-accent:#ffffff;--accent-hi:#a52a44;--accent-line:#a52a44;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#faf0f2}


/* a ledger: hairline columns, a header rule, numbers in their own column */
.mx-glass{border-radius:0;border:1px solid var(--glass-line);box-shadow:none;background:none}
.mx-rows{border-top:2px solid var(--ink-faint)}
.mx-row{grid-template-columns:minmax(0,1fr) var(--mx-num) var(--mx-num2) 1fr;border-bottom:1px solid var(--glass-line);padding:12px 14px}
.mx-row+.mx-row{border-top:0}
.mx-num{border-inline-start:1px solid var(--glass-line);padding-inline-start:10px}
.mx-modes{grid-template-columns:repeat(3,1fr);border:1px solid var(--ink-faint);border-radius:0;padding:0}
.mx-mode{padding:10px 0;border-inline-end:1px solid var(--ink-faint)}
.mx-mode:last-child{border-inline-end:0}
.mx-mode.is-on{background:none}
.mx-mode.is-on .mx-label{color:var(--accent);text-decoration:underline;text-underline-offset:4px}
.mx-disc{width:18px;height:18px;border:0;background:none;box-shadow:none;color:var(--ink-faint)}
.mx-mode.is-on .mx-disc{background:none;box-shadow:none;color:var(--accent)}
.mx-qr{border-radius:0;padding:0;box-shadow:none}
` },
  { n: 10, shape: 'TILES', colour: 'STEEL', css: `
.mx-body{grid-template-columns:minmax(0,1fr) minmax(0,1fr);width:100%;box-sizing:border-box}
.mx-rows{grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-width:0}
.mx-row{min-width:0}

.mx-row .mx-num{text-align:right}

.mx-name{white-space:normal;overflow:visible;text-overflow:clip;font-size:13px}
html.theme-dark,html[data-theme="dark"]{--bg-1:#13181c;--bg-2:#1a2025;--bg-3:#13181c;--ink:#eaf0f4;--ink-dim:#aebcc6;--ink-faint:#7b8993;
  --glass:rgba(255,255,255,.055);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);--glass-hi:rgba(255,255,255,.18);
  --field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
  --accent:#9fb4c7;--on-accent:#0d1316;--accent-hi:#9fb4c7;--accent-line:#9fb4c7;--accent-soft:rgba(255,255,255,.07)}
html.theme-dark body,html[data-theme="dark"] body{background:radial-gradient(900px 600px at 15% -8%, #1a2025, transparent 62%), #13181c}
html.theme-light,html[data-theme="light"]{--bg-1:#eff3f6;--bg-2:#f7fafb;--bg-3:#eff3f6;--ink:#131b21;--ink-dim:#4b5862;--ink-faint:#7e8b95;
  --glass:rgba(0,0,0,.035);--glass-2:rgba(255,255,255,.88);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.98);
  --field:rgba(255,255,255,.9);--track:rgba(0,0,0,.10);
  --accent:#456475;--on-accent:#ffffff;--accent-hi:#456475;--accent-line:#456475;--accent-soft:rgba(0,0,0,.05)}
html.theme-light body,html[data-theme="light"] body{background:#eff3f6}


html.theme-dark body,html[data-theme="dark"] body{background:#13181c}
html.theme-light .mx{--glass:rgba(0,0,0,.04);--glass-2:rgba(255,255,255,.85);--glass-line:rgba(0,0,0,.10);--glass-hi:rgba(255,255,255,.95);
  --accent:#456475;--on-accent:#ffffff;--accent-hi:#456475;--accent-line:#456475;--accent-soft:rgba(0,0,0,.05);--track:rgba(0,0,0,.10)}
html.theme-light body,html[data-theme="light"] body{background:#eff3f6}


/* everything is a tile in one grid: gutters between tiles, a 1px edge on each */
.mx-body{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:start}
.mx-in{grid-column:1 / -1;display:grid;grid-template-columns:auto 1fr;align-items:center;gap:14px;padding:16px}
.mx-in .mx-code,.mx-in .mx-cap{grid-column:2}
.mx-rows{grid-column:1 / -1;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:0}
.mx-row{grid-template-columns:minmax(0,1fr);row-gap:2px;padding:14px;border:1px solid var(--glass-line);border-radius:12px;background:var(--glass)}
.mx-row+.mx-row{border-top:1px solid var(--glass-line);margin:0}
.mx-row .mx-name,.mx-row .mx-num,.mx-row .mx-sub{grid-column:1}
.mx-name{white-space:normal;overflow:visible;text-overflow:clip;font-size:13px}
.mx-row.is-device{grid-template-columns:34px minmax(0,1fr)}
.mx-modes{grid-column:1 / -1;gap:10px}
.mx-disc{width:56px;height:56px;border-radius:14px}
.mx-qr{border-radius:10px;padding:8px}
/* the device row is one sentence, not a tile: full width, name over its own line of meta, chevron at the end */
.mx-rows{grid-template-columns:1fr 1fr}
.mx-row.is-device{grid-column:1 / -1;grid-template-columns:34px minmax(0,1fr) auto;grid-template-rows:auto auto;row-gap:3px;column-gap:12px;align-items:center}
.mx-row.is-device .mx-dev-chip{grid-column:1;grid-row:1 / span 2;align-self:center}
.mx-row.is-device .mx-name{grid-column:2;grid-row:1;white-space:normal;overflow:visible;text-overflow:clip;min-width:0}
.mx-row.is-device .mx-sub{grid-column:2;grid-row:2;white-space:normal;overflow:visible;text-overflow:clip;min-width:0;line-height:1.45}
.mx-row.is-device .mx-open{grid-column:3;grid-row:1 / span 2;align-self:center}

` },
];
