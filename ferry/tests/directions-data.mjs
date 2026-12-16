export const DIRS = [
  { n: 1, name: 'SQUARE', css: `
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:0;background:linear-gradient(158deg,var(--glass-2),var(--glass) 62%,var(--glass-2));border:1px solid var(--glass-line);box-shadow:0 18px 40px rgba(0,0,0,.26), inset 0 1px 0 var(--glass-hi);backdrop-filter:blur(20px) saturate(140%)}
.mx-in{padding:16px}
.mx-qr{border-radius:0;padding:8px;background:#fff;box-shadow:none;border:1px solid var(--ink-faint)}
.mx-disc{width:66px;height:66px;border-radius:0;background:linear-gradient(158deg,var(--glass-2),var(--glass));border:1px solid var(--glass-line);box-shadow:none}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:none}
.mx-dev-chip{width:34px;height:34px;border-radius:0;background:linear-gradient(158deg,var(--glass-2),var(--glass));border:1px solid var(--glass-line);box-shadow:none}
.mx-row{border-radius:0}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-row+.mx-row{border-top:1px solid var(--glass-line)}
.mx-open{color:var(--ink-faint)}
` },
  { n: 2, name: 'HAIRLINE', css: `
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:2px;background:transparent;border:1px solid var(--accent-line);box-shadow:none;backdrop-filter:none}
.mx-in{padding:16px}
.mx-qr{border-radius:0;padding:8px;background:#fff;box-shadow:none;border:1px solid var(--accent-line)}
.mx-disc{width:66px;height:66px;border-radius:50%;background:transparent;border:1px solid var(--accent-line);box-shadow:none}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:0 0 0 4px var(--accent-soft)}
.mx-dev-chip{width:34px;height:34px;border-radius:50%;background:transparent;border:1px solid var(--accent-line);box-shadow:none}
.mx-row{border-radius:0}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-glass{padding:14px}
.mx-row+.mx-row{border-top:1px solid var(--glass-line)}
` },
  { n: 3, name: 'SOFT', css: `
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:30px;background:linear-gradient(170deg,var(--glass-2),var(--glass));border:0;box-shadow:0 30px 70px rgba(0,0,0,.20), inset 0 1px 0 var(--glass-hi);backdrop-filter:blur(26px) saturate(160%)}
.mx-in{padding:16px}
.mx-qr{border-radius:22px;padding:8px;background:#fff;box-shadow:0 16px 40px rgba(0,0,0,.16);border:0}
.mx-disc{width:66px;height:66px;border-radius:50%;background:var(--glass-2);border:0;box-shadow:0 14px 30px rgba(0,0,0,.14)}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:0 18px 40px var(--accent-soft)}
.mx-dev-chip{width:34px;height:34px;border-radius:50%;background:var(--glass-2);border:0;box-shadow:none}
.mx-row{border-radius:0}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-row+.mx-row{border-top:0;box-shadow:inset 0 1px 0 var(--glass-line)}
` },
  { n: 4, name: 'PILL', css: `
.mx-glass{border-radius:34px!important}
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:999px;background:linear-gradient(158deg,var(--glass-2),var(--glass));border:1px solid var(--glass-line);box-shadow:0 16px 34px rgba(0,0,0,.22);backdrop-filter:blur(18px)}
.mx-in{padding:16px}
.mx-qr{border-radius:999px;padding:8px;background:#fff;box-shadow:none;border:0}
.mx-disc{width:66px;height:66px;border-radius:50%;background:var(--glass-2);border:1px solid var(--glass-line);box-shadow:none}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:0 12px 26px var(--accent-soft)}
.mx-dev-chip{width:34px;height:34px;border-radius:999px;background:var(--glass-2);border:1px solid var(--glass-line);box-shadow:none}
.mx-row{border-radius:999px}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-glass{padding:14px 18px}
.mx-row+.mx-row{border-top:0;margin-top:6px;background:var(--glass);border-radius:999px;padding:6px 14px}
` },
  { n: 5, name: 'BLOCK EDGE', css: `
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:6px;background:var(--bg-2);border:2px solid var(--ink);box-shadow:5px 5px 0 var(--accent-line);backdrop-filter:none}
.mx-in{padding:16px}
.mx-qr{border-radius:0;padding:8px;background:#fff;box-shadow:none;border:2px solid var(--ink)}
.mx-disc{width:66px;height:66px;border-radius:6px;background:var(--bg-2);border:2px solid var(--ink);box-shadow:3px 3px 0 var(--accent-line)}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:3px 3px 0 var(--ink)}
.mx-dev-chip{width:34px;height:34px;border-radius:4px;background:var(--bg-2);border:2px solid var(--ink);box-shadow:none}
.mx-row{border-radius:4px}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-row+.mx-row{border-top:0;margin-top:8px;border:2px solid var(--glass-line);padding:10px 12px}
` },
  { n: 6, name: 'INSET', css: `
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:18px;background:var(--glass);border:1px solid var(--glass-line);box-shadow:inset 0 2px 10px rgba(0,0,0,.35), inset 0 -1px 0 var(--glass-hi);backdrop-filter:blur(10px)}
.mx-in{padding:16px}
.mx-qr{border-radius:12px;padding:8px;background:#fff;box-shadow:inset 0 2px 6px rgba(0,0,0,.25);border:0}
.mx-disc{width:66px;height:66px;border-radius:50%;background:var(--glass);border:1px solid var(--glass-line);box-shadow:inset 0 2px 6px rgba(0,0,0,.35)}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:inset 0 2px 10px rgba(0,0,0,.25)}
.mx-dev-chip{width:34px;height:34px;border-radius:50%;background:var(--glass);border:1px solid var(--glass-line);box-shadow:none}
.mx-row{border-radius:12px}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-glass{padding:14px}
.mx-row+.mx-row{border-top:1px solid var(--glass-line)}
` },
  { n: 7, name: 'RULES', css: `
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:0;background:none;border:0;box-shadow:none;backdrop-filter:none}
.mx-in{padding:16px}
.mx-qr{border-radius:0;padding:8px;background:#fff;box-shadow:none;border:0}
.mx-disc{width:66px;height:66px;border-radius:0;background:none;border:0;box-shadow:none}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:none}
.mx-dev-chip{width:34px;height:34px;border-radius:0;background:none;border:0;box-shadow:none}
.mx-row{border-radius:0}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-glass{border-top:1px solid var(--ink-faint)!important;border-bottom:1px solid var(--ink-faint)!important;padding:14px 0}
.mx-row+.mx-row{border-top:1px solid var(--glass-line)}
` },
  { n: 8, name: 'THICK GLASS', css: `
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:26px;background:linear-gradient(160deg,var(--glass-2),var(--glass) 55%,var(--glass-2));border:1px solid var(--glass-hi);box-shadow:0 26px 54px rgba(0,0,0,.34), inset 0 1px 0 var(--glass-hi);backdrop-filter:blur(34px) saturate(180%)}
.mx-in{padding:16px}
.mx-qr{border-radius:18px;padding:8px;background:#fff;box-shadow:0 12px 28px rgba(0,0,0,.3);border:0}
.mx-disc{width:66px;height:66px;border-radius:50%;background:linear-gradient(160deg,var(--glass-hi),var(--glass));border:1px solid var(--glass-hi);box-shadow:inset 0 1px 0 var(--glass-hi)}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:0 20px 44px var(--accent-soft), inset 0 1px 0 rgba(255,255,255,.45)}
.mx-dev-chip{width:34px;height:34px;border-radius:50%;background:linear-gradient(160deg,var(--glass-hi),var(--glass));border:1px solid var(--glass-hi);box-shadow:none}
.mx-row{border-radius:0}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-row+.mx-row{border-top:1px solid var(--glass-hi)}
` },
  { n: 9, name: 'BARE', css: `
/* bare: no containers at all, so the current mode is said with colour, not with a block */
.mx-mode.is-on .mx-disc{background:none!important;box-shadow:none!important;border:0!important;color:var(--accent)!important}
.mx-mode.is-on .mx-label{color:var(--accent)}
.mx-disc{border:0!important;background:none!important;box-shadow:none!important;color:var(--ink-dim)}
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:0;background:none;border:0;box-shadow:none;backdrop-filter:none}
.mx-in{padding:16px}
.mx-qr{border-radius:0;padding:8px;background:#fff;box-shadow:none;border:1px solid var(--ink-faint)}
.mx-disc{width:66px;height:66px;border-radius:0;background:none;border:0;box-shadow:none}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:none}
.mx-dev-chip{width:34px;height:34px;border-radius:0;background:none;border:0;box-shadow:none}
.mx-row{border-radius:0}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-glass{padding:10px 0}
.mx-in{padding:10px 0}
.mx-row+.mx-row{border-top:1px solid var(--glass-line)}
` },
  { n: 10, name: 'CUT CORNER', css: `
/* shared: only shapes, edges and surfaces change - the arrangement, the palette and the type stay */
.mx-glass{border-radius:0;background:linear-gradient(158deg,var(--glass-2),var(--glass));border:1px solid var(--glass-line);box-shadow:0 16px 34px rgba(0,0,0,.24);backdrop-filter:blur(16px)}
.mx-in{padding:16px}
.mx-qr{border-radius:0;padding:8px;background:#fff;box-shadow:none;border:1px solid var(--glass-line)}
.mx-disc{width:66px;height:66px;border-radius:0;background:var(--glass-2);border:1px solid var(--glass-line);box-shadow:none}
.mx-mode.is-on .mx-disc{background:linear-gradient(150deg,var(--accent-hi),var(--accent) 58%);border-color:transparent;box-shadow:none}
.mx-dev-chip{width:34px;height:34px;border-radius:0;background:var(--glass-2);border:1px solid var(--glass-line);box-shadow:none}
.mx-row{border-radius:0}
.mx-num,.mx-name{font-variant-numeric:tabular-nums}

.mx-glass,.mx-in,.mx-qr{clip-path:polygon(0 14px,14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%)}
.mx-row+.mx-row{border-top:1px solid var(--glass-line)}
` },
];
