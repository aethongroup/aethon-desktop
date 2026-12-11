'use strict';
// The desktop shell's window bar, for every product.
//
// The window is frameless on Windows and Linux, so the page needs a way to close, minimize
// and maximize itself. This draws a transparent drag strip across the top with the three
// dots at the left, and does not move the page: EON's bar pushed the whole page down 34 px,
// which is fine for a page you own and wrong for a shell whose layout you do not. On macOS
// the system traffic lights are the controls and only the drag strip is added.
const { ipcRenderer } = require('electron');

const mac = process.platform === 'darwin';

window.aethonDesktop = {
  info: () => ipcRenderer.invoke('app:info'),
  openExternal: (u) => ipcRenderer.invoke('app:open', u)
};

window.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('datum-winbar')) return;
  const st = document.createElement('style');
  st.textContent = `
/* The bar's own row is left-to-right whatever the page's language is. macOS draws its lights at the left
   in every language and Windows draws its buttons at the right in every language; neither moves them when
   the interface switches to Arabic. Without this the row followed the document, so in RTL the dots were
   laid out from the right edge - measured at 1183-1265 on a 1280 window - and the window's controls moved
   to the other side of the screen because the language changed. */
#datum-winbar{position:fixed;top:0;left:0;right:0;height:30px;z-index:2147483600;display:flex;
  align-items:center;-webkit-app-region:drag;user-select:none;background:transparent;direction:ltr}
#datum-winbar .datum-dots{display:flex;direction:ltr;gap:8px;padding:0 6px 0 12px;-webkit-app-region:no-drag}
#datum-winbar .datum-dot{width:12px;height:12px;min-width:12px;border:0;border-radius:50%;padding:0;
  cursor:pointer;-webkit-app-region:no-drag}
#datum-winbar .datum-dot-close{background:#ff5f57}
#datum-winbar .datum-dot-min{background:#febc2e}
#datum-winbar .datum-dot-max{background:#28c840}
#datum-winbar .datum-dot:hover{filter:brightness(1.15)}
#datum-winbar .datum-dot:focus-visible{outline:2px solid #5fe3f7;outline-offset:2px}`;
  document.head.appendChild(st);
  const bar = document.createElement('div');
  bar.id = 'datum-winbar';
  if (!mac) {
    bar.innerHTML = '<div class="datum-dots">'
      + '<button class="datum-dot datum-dot-close" id="datum-close" title="Close" aria-label="Close"></button>'
      + '<button class="datum-dot datum-dot-min" id="datum-min" title="Minimize" aria-label="Minimize"></button>'
      + '<button class="datum-dot datum-dot-max" id="datum-max" title="Maximize" aria-label="Maximize"></button>'
      + '</div>';
  }
  document.body.appendChild(bar);
  const bind = (id, cmd) => {
    const el = document.getElementById(id);
    if (el) el.onclick = () => ipcRenderer.send('win:cmd', cmd);
  };
  bind('datum-min', 'min');
  bind('datum-max', 'max');
  bind('datum-close', 'close');
  bar.ondblclick = (e) => { if (e.target === bar) ipcRenderer.send('win:cmd', 'max'); };
});
