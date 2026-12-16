/* Round two: ten DIRECTIONS of the same screen.
 *
 * Same content in all ten - the three modes, the QR with its code and caption, the device row,
 * the file row - and no palette of its own, so the app's own shipped colours are what every frame
 * is painted with. The only thing that differs between entries is how the screen is put together.
 */

export const DIRS2 = [
  {
    n: 1,
    shape: 'AS SHIPPED',
    note: 'the screen he picked, unchanged',
    css: ``
  },

  {
    n: 2,
    shape: 'MODES AT THE FOOT',
    note: 'the three modes are a bar at the bottom of the screen, the way in sits above them',
    css: `
.mx{display:flex;flex-direction:column;gap:12px}
.mx-modes{order:2;margin-top:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:0;padding:10px 0 0;border-top:1px solid var(--glass-line)}
.mx-body{order:1;justify-content:center}
.mx-mode{flex-direction:row;justify-content:center;gap:8px;padding:6px 0}
.mx-disc{width:40px;height:40px}
.mx-label{font-size:12.5px}
`
  },

  {
    n: 3,
    shape: 'SIDE RAIL',
    note: 'the modes are a column on the leading edge; the cards take the rest of the width',
    css: `
.mx{display:grid;grid-template-columns:minmax(0,1fr) 64px;grid-template-rows:auto;gap:12px;align-items:start;width:100%;box-sizing:border-box}
.mx-modes{grid-column:2;grid-row:1;display:flex;flex-direction:column;justify-content:flex-start;gap:16px;padding:6px 0 0;min-width:0}
.mx-body{grid-column:1;grid-row:1;min-width:0;justify-content:flex-start}
.mx-disc{width:56px;height:56px}
.mx-label{font-size:11px}
.mx-code{font-size:19px}
`
  },

  {
    n: 4,
    shape: 'INLINE TABS',
    note: 'the modes are text tabs with an underline; the code sits beside the QR instead of under it',
    css: `
.mx-modes{display:flex;gap:0;padding:0;border-bottom:1px solid var(--glass-line)}
.mx-mode{flex:1 1 0;flex-direction:row;justify-content:center;padding:11px 0}
.mx-disc{display:none}
.mx-label{font-size:13.5px}
.mx-mode.is-on{box-shadow:inset 0 -2px 0 var(--accent)}
.mx-body{justify-content:flex-start}
.mx-in{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:"qr code" "qr cap";align-items:center;justify-items:start;gap:6px 18px;padding:22px 18px}
.mx-qr{grid-area:qr}
.mx-code{grid-area:code;font-size:22px;letter-spacing:.1em;white-space:nowrap;align-self:end}
.mx-cap{grid-area:cap;text-align:start;max-width:22ch;align-self:start}
`
  },

  {
    n: 5,
    shape: 'CODE OVER QR',
    note: 'the QR is the ground of the card and the code is the largest thing on the screen; the modes float over the card',
    css: `
.mx{position:relative;gap:12px}
.mx-modes{position:relative;display:flex;justify-content:center;gap:22px;padding:0}
.mx-mode{flex-direction:column}
.mx-disc{width:44px;height:44px}
.mx-body{justify-content:flex-start;padding-top:0}
.mx-in{position:relative;overflow:hidden;min-height:300px;justify-content:center;gap:10px}
.mx-qr{position:absolute;inset:0;display:grid;place-items:center;padding:0;background:none;box-shadow:none;opacity:.13}
.mx-qr svg{width:330px;height:330px}
.mx-in::before{content:"";position:absolute;inset:0;z-index:1;background:radial-gradient(62% 42% at 50% 50%, rgba(6,10,14,.72), rgba(6,10,14,.28) 62%, transparent 82%)}
html.theme-light .mx-in::before{background:radial-gradient(62% 42% at 50% 50%, rgba(255,255,255,.90), rgba(255,255,255,.55) 62%, transparent 84%)}
.mx-code{position:relative;z-index:2;font-size:40px;letter-spacing:.18em}
.mx-cap{position:relative;z-index:2;color:var(--ink);opacity:.9}
`
  },

  {
    n: 6,
    shape: 'CODE FIRST',
    note: 'the code is the headline at the top of the card and the QR is a small stamp under it',
    css: `
.mx-in{display:grid;grid-template-columns:1fr;justify-items:center;gap:12px;padding:20px}
.mx-code{grid-row:1;font-size:42px;letter-spacing:.2em}
.mx-qr{grid-row:2}
.mx-qr svg{width:104px;height:104px}
.mx-cap{grid-row:3}
`
  },

  {
    n: 7,
    shape: 'CONNECTED FIRST',
    note: 'the device you are sending to comes before the way in: device card, then QR card, then the file',
    css: `
.mx-body > *:nth-child(1){order:2}
.mx-body > *:nth-child(2){order:1}
.mx-body > *:nth-child(3){order:3}
.mx-body{justify-content:flex-start}
.mx-row.is-device{padding:18px 16px}
.mx-dev-chip{width:46px;height:46px;border-radius:13px}
.mx-name{font-size:15.5px}
.mx-in{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:"qr code" "qr cap";align-items:center;justify-items:start;gap:2px 14px;padding:14px 16px}
.mx-qr{grid-area:qr}
.mx-qr svg{width:92px;height:92px}
.mx-code{grid-area:code;font-size:22px;letter-spacing:.1em;white-space:nowrap;align-self:end}
.mx-cap{grid-area:cap;text-align:start;align-self:start;max-width:24ch}
`
  },

  {
    n: 8,
    shape: 'RECEIPT',
    note: 'no cards at all: hairline rules, the QR small at the start with the code and caption beside it, the modes a one line switch',
    css: `
.mx{gap:10px}
.mx-modes{display:flex;justify-content:flex-start;gap:20px;padding:0 0 9px;border-bottom:1px solid var(--glass-line)}
.mx-mode{flex-direction:row;gap:7px}
.mx-disc{width:28px;height:28px;border:0;background:none;box-shadow:none}
.mx-mode.is-on .mx-disc{background:none;box-shadow:none;color:var(--accent)}
.mx-label{font-size:12.5px}
.mx-body{justify-content:flex-start;gap:0}
.mx-glass{border:0;background:none;box-shadow:none;border-radius:0;backdrop-filter:none;-webkit-backdrop-filter:none}
.mx-in{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:"qr code" "qr cap";align-items:center;justify-items:start;gap:2px 14px;padding:14px 0}
.mx-qr{grid-area:qr;padding:5px;border-radius:7px;box-shadow:none}
.mx-qr svg{width:86px;height:86px}
.mx-code{grid-area:code;font-size:24px;letter-spacing:.1em}
.mx-cap{grid-area:cap;text-align:start;max-width:24ch;font-size:11.5px}
.mx-rows{padding:0}
.mx-row{padding:11px 0;min-height:0}
.mx-row + .mx-row{border-top:1px solid var(--glass-line)}
`
  },

  {
    n: 9,
    shape: 'ONE SHEET',
    note: 'one bordered sheet, the modes inside its head as an inline row, and the QR beside the code with everything divided by hairlines',
    css: `
.mx{flex:0 0 auto;border:1px solid var(--glass-line);border-radius:20px;padding:0;gap:0;overflow:hidden;background:linear-gradient(158deg,var(--glass-2),var(--glass) 62%,var(--glass-2));box-shadow:0 18px 40px rgba(0,0,0,.20)}
.mx-modes{display:flex;gap:0;padding:0;border-bottom:1px solid var(--glass-line)}
.mx-mode{flex:1 1 0;flex-direction:row;justify-content:center;gap:8px;padding:12px 0}
.mx-disc{width:30px;height:30px;border:0;background:none;box-shadow:none}
.mx-mode.is-on .mx-disc{background:var(--accent);color:var(--on-accent);box-shadow:none}
.mx-label{font-size:12.5px}
.mx-body{justify-content:flex-start;gap:0}
.mx-glass{border:0;background:none;box-shadow:none;border-radius:0;backdrop-filter:none;-webkit-backdrop-filter:none}
.mx-in{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:"qr code" "qr cap";align-items:center;justify-items:start;gap:4px 16px;padding:16px}
.mx-qr{grid-area:qr}
.mx-qr svg{width:120px;height:120px}
.mx-code{grid-area:code;font-size:27px;letter-spacing:.12em}
.mx-cap{grid-area:cap;text-align:start}
.mx-rows{padding:0;border-top:1px solid var(--glass-line)}
.mx-row{padding:12px 16px}
.mx-row + .mx-row{border-top:1px solid var(--glass-line)}
`
  },

  {
    n: 10,
    shape: 'FULL BLEED',
    note: 'the way in runs edge to edge, the modes are a floating pill on it, and the device and the file are one card',
    css: `
.mx{padding-top:0;gap:10px;position:relative}
.mx-modes{position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:5;display:flex;gap:2px;padding:4px;border-radius:999px;border:1px solid var(--glass-line);background:var(--glass-2);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);box-shadow:0 10px 24px rgba(0,0,0,.24);width:auto}
.mx-mode{flex-direction:row;gap:6px;padding:5px 11px;border-radius:999px}
.mx-disc{width:22px;height:22px;border:0;background:none;box-shadow:none}
.mx-mode.is-on{background:var(--accent)}
.mx-mode.is-on .mx-label{color:var(--on-accent);font-weight:700}
.mx-mode.is-on .mx-disc{background:none;color:var(--on-accent);box-shadow:none}
.mx-in{margin:0 calc(-1 * var(--pad,16px));border-radius:0;border-left:0;border-right:0;padding-top:58px}
.mx-body{gap:0;justify-content:flex-start}
.mx-body > *:nth-child(2){border-radius:0;border-left:0;border-right:0}
.mx-body > *:nth-child(3){border-radius:0 0 var(--r-lg) var(--r-lg);border-left:0;border-right:0;border-top:0}
`
  }
];
