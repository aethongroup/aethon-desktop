/* Round three: ten TREATMENTS of the same screen.
 *
 * "عايز اتجاهات مختلفة بس نفس الشاشة" - different directions, the same screen. So every entry here
 * leaves the layout alone: same elements, same order, same positions, same sizes, his own palette.
 * What changes is the visual language - type, depth, material, shape, light, and the way the QR and
 * the code are drawn - because a difference made of colour alone he has already called sameness.
 *
 * 1 is his current look and carries no CSS at all.
 */

export const DIRS3 = [
  { n: 1, name: 'AS SHIPPED', note: 'his screen, untouched', css: `` },

  { n: 2, name: 'TYPE: SERIF PRINT', note: 'a serif face and a print scale: the code is set as a headline, the labels as running text',
    css: `
.mx{--font:Georgia,"Times New Roman","Noto Serif",serif}
.mx,.mx *{font-family:Georgia,"Times New Roman","Noto Serif",serif}
.mx-code{font-family:"Times New Roman",Georgia,serif;font-size:34px;font-weight:400;letter-spacing:.04em}
.mx-cap{font-style:italic;font-size:13px}
.mx-hint{font-style:italic;font-size:13.5px;line-height:1.65}
.mx-radar-text{font-style:italic;font-size:13px}
.mx-steptitle{letter-spacing:.04em;text-transform:none;font-style:italic;font-size:13px}
.mx-glass{border-radius:5px;box-shadow:none;border:1px solid var(--glass-line)}
.mx-backbtn{border-radius:4px;font-style:italic}
` },

  { n: 3, name: 'FLAT PRINTED', note: 'no light and no depth: flat fills, hairline rules, sharp corners, ink on paper',
    css: `
.mx-glass{background:var(--bg-2);box-shadow:none;border:1px solid var(--glass-line);border-radius:4px;-webkit-backdrop-filter:none;backdrop-filter:none}
.mx-disc{border-radius:4px;box-shadow:none;background:var(--bg-2);border:1px solid var(--glass-line)}
.mx-mode.is-on .mx-disc,.mx-disc.mx-choice-disc{box-shadow:none}
.mx-qr{box-shadow:none;border-radius:0;padding:10px;border:1px solid var(--glass-line)}
.mx-row{border-radius:0}
.mx-code{letter-spacing:.2em;font-weight:500}
.mx-name{font-weight:600}
.mx-radar-ring{border-radius:2px}
.mx-radar-sweep{background:none}
.mx-radar-dot{border-radius:1px;width:10px;height:10px;margin:-5px 0 0 -5px}
.mx-radar-text{letter-spacing:.18em;text-transform:uppercase;font-size:10.5px}
.mx-cap{letter-spacing:.16em;text-transform:uppercase;font-size:10px}
.mx-steptitle{letter-spacing:.2em}
.mx-hint{letter-spacing:.02em}
.mx-backbtn{border-radius:2px}
` },

  { n: 4, name: 'HARD SHADOW', note: 'a solid offset shadow and a thick edge: everything sits on the page instead of floating',
    css: `
.mx-glass{box-shadow:9px 9px 0 rgba(0,0,0,.62);border:2px solid var(--glass-line);border-radius:16px;background:var(--bg-2);-webkit-backdrop-filter:none;backdrop-filter:none}
.mx-disc{box-shadow:3px 3px 0 rgba(0,0,0,.55);border:2px solid var(--glass-line);border-radius:12px}
.mx-qr{box-shadow:5px 5px 0 rgba(0,0,0,.55);border-radius:8px;border:2px solid rgba(255,255,255,.9)}
.mx-row{border-radius:0}
.mx-code{font-weight:700}
.mx-backbtn{box-shadow:3px 3px 0 rgba(0,0,0,.55);border-radius:8px}
` },

  { n: 5, name: 'ENGRAVED METAL', note: 'the QR is cut into the plate rather than printed on it: inverted, inset, with a rim',
    css: `
.mx-glass{background:linear-gradient(160deg,rgba(255,255,255,.10),rgba(255,255,255,.02) 45%,rgba(0,0,0,.20));box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(0,0,0,.5),0 10px 24px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.18);border-radius:10px}
.mx-qr{background:#0c1013;padding:10px;border-radius:6px;box-shadow:inset 0 2px 6px rgba(0,0,0,.9),0 1px 0 rgba(255,255,255,.25)}
.mx-qr svg{filter:invert(1) contrast(1.05)}
.mx-disc{background:linear-gradient(160deg,rgba(255,255,255,.16),rgba(0,0,0,.28));box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -2px 4px rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.16)}
.mx-code{text-shadow:0 1px 0 rgba(0,0,0,.9),0 -1px 0 rgba(255,255,255,.18);letter-spacing:.24em;font-size:22px}
.mx-name{text-shadow:0 1px 0 rgba(0,0,0,.7)}
` },

  { n: 6, name: 'PAPER', note: 'matte stock: no glass, no blur, a perforated stamp around the QR and a ruled row',
    css: `
.mx-glass{background:var(--bg-2);box-shadow:none;border:1px solid var(--glass-line);border-radius:3px;-webkit-backdrop-filter:none;backdrop-filter:none}
.mx-qr{background:#fff;padding:9px;border-radius:2px;box-shadow:none;outline:1px dashed rgba(0,0,0,.45);outline-offset:-6px}
.mx-disc{border-radius:50%;background:var(--bg-2);box-shadow:none;border:1px solid var(--glass-line)}
.mx-row{border-radius:0}
.mx-name{font-weight:500}
.mx-code{font-size:20px;letter-spacing:.3em;font-weight:500}
.mx-row + .mx-row{border-top:1px dotted var(--glass-line)}
.mx-radar-sweep{background:none}
.mx-radar-ring{border-style:dashed}
` },

  { n: 7, name: 'CAPSULE', note: 'everything round: pills for rows and controls, a capsule around the code, a round tile for the QR',
    css: `
.mx-glass{border-radius:24px}
.mx-in{border-radius:44px;padding-top:20px;padding-bottom:22px}
.mx-row{border-radius:999px;padding-left:18px;padding-right:18px;margin:6px 8px}
.mx-row + .mx-row{border-top:0}
.mx-radar-ring{border-radius:50%}
.mx-qr{border-radius:26px;padding:12px}
.mx-code{border:1px solid var(--glass-line);border-radius:999px;padding:3px 16px;font-size:19px}
.mx-backbtn{border-radius:999px}
.mx-disc{border-radius:50%}
.mx-scan-mark{border-radius:50%}
` },

  { n: 8, name: 'RIM LIGHT', note: 'no fill, only edges: a lit top rule on every surface and a glow that comes off the code',
    css: `
.mx-glass{background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.10);box-shadow:inset 0 1px 0 rgba(255,255,255,.55);-webkit-backdrop-filter:none;backdrop-filter:none;border-radius:16px}
.mx-disc{background:rgba(255,255,255,.03);box-shadow:inset 0 1px 0 rgba(255,255,255,.6);border:1px solid rgba(255,255,255,.10)}
.mx-in{box-shadow:inset 0 1px 0 rgba(255,255,255,.7),0 0 90px var(--accent-soft),0 0 26px var(--accent-soft)}
.mx-glass{border-color:rgba(255,255,255,.14)}
.mx-qr{box-shadow:0 0 26px var(--accent-soft),inset 0 0 0 1px rgba(255,255,255,.4);border-radius:8px}
.mx-code{text-shadow:0 0 22px var(--accent-soft);letter-spacing:.22em}
.mx-radar-ring{box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.mx-row{border-radius:0}
` },

  { n: 9, name: 'MONO TICKER', note: 'one monospace face, tabular everywhere, the code set as a ticker with a live dot',
    css: `
.mx,.mx *{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace}
.mx-glass{border-radius:6px;border:1px solid var(--glass-line)}
.mx-code{font-size:20px;letter-spacing:.34em;font-weight:500}
.mx-code::after{content:" •";color:var(--accent);letter-spacing:0}
.mx-cap{letter-spacing:.14em;text-transform:uppercase;font-size:10.5px}
.mx-name{font-size:13.5px;letter-spacing:.02em}
.mx-num{font-size:12px;letter-spacing:.04em}
.mx-label{letter-spacing:.1em;font-size:11px}
.mx-row + .mx-row{border-top:1px dashed var(--glass-line)}
.mx-disc{border-radius:10px}
.mx-radar-text{letter-spacing:.16em;text-transform:uppercase;font-size:10.5px}
` },

  { n: 10, name: 'NO LIGHT', note: 'no shadow, no gradient, no highlight anywhere: flat surfaces held apart by a border alone',
    css: `
.mx-glass{background:var(--bg-3);box-shadow:none;border:2px solid var(--glass-line);border-radius:2px;-webkit-backdrop-filter:none;backdrop-filter:none}
.mx-disc{background:var(--bg-3);box-shadow:none;border:1px solid var(--glass-line)}
.mx-mode.is-on .mx-disc{box-shadow:none}
.mx-qr{box-shadow:none;border-radius:6px}
.mx-row{border-radius:0}
.mx-code{text-shadow:none;font-weight:600}
.mx-radar-sweep{background:none}
.mx-radar-ring{border:1px solid var(--glass-line)}
.mx-backbtn{box-shadow:none}
` }
];
